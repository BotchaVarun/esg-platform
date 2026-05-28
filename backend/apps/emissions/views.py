from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from decimal import Decimal

from .models import NormalizedRecord, EmissionRecord
from .serializers import NormalizedRecordSerializer, EmissionRecordSerializer
from apps.reviews.models import ReviewAction
from apps.ingestion.services import UnitNormalizer, CarbonCalculator, PipelineEngine
from apps.ingestion.models import ValidationError

class NormalizedRecordViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NormalizedRecordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return NormalizedRecord.objects.all()

class EmissionRecordViewSet(viewsets.ModelViewSet):
    serializer_class = EmissionRecordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = EmissionRecord.objects.all().order_by('-created_at')
        
        # Support basic filters
        status_param = self.request.query_params.get('status')
        if status_param:
            queryset = queryset.filter(status=status_param)
            
        scope_param = self.request.query_params.get('scope')
        if scope_param:
            queryset = queryset.filter(normalized_record__scope=scope_param)
            
        search_param = self.request.query_params.get('search')
        if search_param:
            queryset = queryset.filter(
                normalized_record__activity_type__icontains=search_param
            )
            
        return queryset

    @action(detail=True, methods=['post'], url_path='approve')
    def approve_record(self, request, pk=None):
        """Approve an individual emission record."""
        record = self.get_object()
        
        if record.status in ['APPROVED', 'LOCKED_FOR_AUDIT']:
            return Response(
                {'error': f"Record is already in state {record.status}."}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            old_status = record.status
            record.status = 'APPROVED'
            record.save()

            # Record review action
            ReviewAction.objects.create(
                organization=request.user.organization,
                emission_record=record,
                action_type='APPROVE',
                notes=request.data.get('notes', 'Approved by analyst.'),
                performed_by=request.user,
                original_values={'status': old_status},
                updated_values={'status': 'APPROVED'}
            )

        serializer = self.get_serializer(record)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='reject')
    def reject_record(self, request, pk=None):
        """Reject an individual emission record (marks it validation failed)."""
        record = self.get_object()
        
        if record.status in ['APPROVED', 'LOCKED_FOR_AUDIT']:
            return Response(
                {'error': f"Record is already in state {record.status}."}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            old_status = record.status
            record.status = 'FAILED'
            record.save()

            # Record review action
            ReviewAction.objects.create(
                organization=request.user.organization,
                emission_record=record,
                action_type='REJECT',
                notes=request.data.get('notes', 'Rejected by analyst.'),
                performed_by=request.user,
                original_values={'status': old_status},
                updated_values={'status': 'FAILED'}
            )

        serializer = self.get_serializer(record)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='edit')
    def edit_record(self, request, pk=None):
        """
        Manually edit/correct an emission record. Re-runs normalization and calculations.
        """
        record = self.get_object()
        
        if record.status == 'LOCKED_FOR_AUDIT':
            return Response(
                {'error': "Record is locked for audit and cannot be updated."}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        qty = request.data.get('quantity')
        unit = request.data.get('unit')
        date_str = request.data.get('date')
        notes = request.data.get('notes', '')

        if qty is None or not unit or not date_str:
            return Response(
                {'error': "Missing fields: 'quantity', 'unit', and 'date' are required."}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            qty_val = Decimal(str(qty))
            if qty_val < 0:
                raise ValueError("Quantity cannot be negative")
            data_date = PipelineEngine.parse_date(date_str)
            if not data_date:
                raise ValueError("Invalid date format")
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        norm = record.normalized_record

        with transaction.atomic():
            # Capture original state for ReviewAction details
            original_snapshot = {
                'quantity': float(norm.original_quantity),
                'unit': norm.original_unit,
                'date': str(norm.data_date),
                'co2e_kg': float(record.co2e_kg),
                'status': record.status
            }

            # 1. Update normalization record original values
            norm.original_quantity = qty_val
            norm.original_unit = unit
            norm.data_date = data_date

            # 2. Re-normalize units
            norm_qty, norm_unit = UnitNormalizer.normalize(qty_val, unit)
            norm.normalized_quantity = Decimal(str(norm_qty))
            norm.normalized_unit = norm_unit
            
            # Map custom properties from updated input
            source_metadata = norm.source_metadata
            source_metadata['quantity'] = float(qty_val)
            source_metadata['unit'] = unit
            source_metadata['transaction_date'] = str(data_date)
            norm.source_metadata = source_metadata
            norm.save()

            # 3. Re-calculate carbon emissions
            co2e, factors = CarbonCalculator.calculate(
                norm.scope, norm.activity_type, norm_qty, norm_unit, metadata=source_metadata
            )
            record.co2e_kg = Decimal(str(co2e))
            record.calculation_factors = factors
            
            # 4. Refresh status: if suspicious warnings exist, it keeps suspicious status, else validated
            # Clear historical warnings to re-evaluate
            ValidationError.objects.filter(emission_record=record, severity='WARNING').delete()
            
            # Recheck warning conditions (e.g. check duplicate and check utility spikes)
            warnings_exist = False
            
            # Duplication warning check
            duplicate_exists = NormalizedRecord.objects.filter(
                organization=record.organization,
                data_date=data_date,
                original_quantity=qty_val,
                activity_type=norm.activity_type
            ).exclude(id=norm.id).exists()

            if duplicate_exists:
                warnings_exist = True
                ValidationError.objects.create(
                    organization=record.organization,
                    emission_record=record,
                    field='duplicate',
                    error_code='DUPLICATE_RECORD',
                    message='A matching record with identical date and quantity already exists.',
                    severity='WARNING'
                )

            # Spike warning check
            if norm.activity_type == 'electricity':
                meter_id = source_metadata.get('meter_id')
                avg_consumption = NormalizedRecord.objects.filter(
                    organization=record.organization,
                    source_metadata__meter_id=meter_id
                ).exclude(id=norm.id).aggregate(models.Avg('normalized_quantity'))['normalized_quantity__avg']
                
                if avg_consumption and norm_qty > float(avg_consumption) * 3:
                    warnings_exist = True
                    ValidationError.objects.create(
                        organization=record.organization,
                        emission_record=record,
                        field='consumption',
                        error_code='ABNORMAL_SPIKE',
                        message=f"Electricity consumption ({norm_qty} kWh) is 3x higher than average historical consumption ({round(avg_consumption, 2)} kWh).",
                        severity='WARNING'
                    )

            new_status = 'SUSPICIOUS' if warnings_exist else 'VALIDATED'
            record.status = new_status
            record.save()

            # Create updated snapshot
            updated_snapshot = {
                'quantity': float(qty_val),
                'unit': unit,
                'date': str(data_date),
                'co2e_kg': float(co2e),
                'status': new_status
            }

            # 5. Create Review Action Log
            ReviewAction.objects.create(
                organization=request.user.organization,
                emission_record=record,
                action_type='EDIT',
                notes=notes or 'Analyst edited activity parameters.',
                performed_by=request.user,
                original_values=original_snapshot,
                updated_values=updated_snapshot
            )

        serializer = self.get_serializer(record)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='batch-approve')
    def batch_approve(self, request):
        """Approve multiple emission records in a single query."""
        record_ids = request.data.get('ids', [])
        notes = request.data.get('notes', 'Approved in batch review.')

        if not record_ids:
            return Response({'error': 'No record IDs provided'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            records = EmissionRecord.objects.filter(
                id__in=record_ids, 
                status__in=['INGESTED', 'VALIDATED', 'SUSPICIOUS', 'FAILED']
            )
            count = records.count()
            
            for record in records:
                old_status = record.status
                record.status = 'APPROVED'
                record.save()
                
                ReviewAction.objects.create(
                    organization=request.user.organization,
                    emission_record=record,
                    action_type='APPROVE',
                    notes=notes,
                    performed_by=request.user,
                    original_values={'status': old_status},
                    updated_values={'status': 'APPROVED'}
                )

        return Response({'message': f"Successfully approved {count} records."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='lock')
    def lock_record(self, request, pk=None):
        """Lock an emission record for audit."""
        record = self.get_object()
        
        if record.status != 'APPROVED':
            return Response(
                {'error': "Only APPROVED records can be locked for audit."}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            record.status = 'LOCKED_FOR_AUDIT'
            record.save()

            ReviewAction.objects.create(
                organization=request.user.organization,
                emission_record=record,
                action_type='LOCK',
                notes=request.data.get('notes', 'Locked for audit compliance.'),
                performed_by=request.user,
                original_values={'status': 'APPROVED'},
                updated_values={'status': 'LOCKED_FOR_AUDIT'}
            )

        serializer = self.get_serializer(record)
        return Response(serializer.data)
