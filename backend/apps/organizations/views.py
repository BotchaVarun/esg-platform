from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction

from .models import Organization
from .serializers import OrganizationSerializer, TenantRegistrationSerializer
from apps.authentication.models import CustomUser
from apps.ingestion.models import DataSource

class OrganizationViewSet(viewsets.ModelViewSet):
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return Organization.objects.all()
        # Non-superusers can only view/edit their own organization
        if user.organization:
            return Organization.objects.filter(id=user.organization.id)
        return Organization.objects.none()

    @action(detail=False, methods=['post'], url_path='register-tenant', permission_classes=[permissions.AllowAny])
    def register_tenant(self, request):
        """
        Public endpoint to sign up a new Organization (tenant) and its initial Admin user.
        Pre-seeds default Data Sources.
        """
        serializer = TenantRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            with transaction.atomic():
                org = Organization.objects.create(
                    name=serializer.validated_data['org_name'],
                    industry_sector=serializer.validated_data.get('industry_sector', '')
                )
                user = CustomUser.objects.create_user(
                    username=serializer.validated_data['username'],
                    email=serializer.validated_data['email'],
                    password=serializer.validated_data['password'],
                    role='ADMIN',
                    organization=org
                )
                
                # Pre-seed default configurations so they don't start with empty systems
                DataSource.objects.create(
                    organization=org,
                    name="SAP ERP Export",
                    type="SAP",
                    config={
                        "column_mapping": {
                            "plant_code": "Plant",
                            "fuel_type": "Fuel Type",
                            "quantity": "QTY",
                            "unit": "Unit",
                            "procurement_category": "Procurement Cat",
                            "transaction_date": "Posting Date",
                            "supplier": "Vendor"
                        }
                    }
                )
                
                DataSource.objects.create(
                    organization=org,
                    name="Electricity Utility Portal",
                    type="UTILITY",
                    config={
                        "column_mapping": {
                            "meter_id": "Meter Number",
                            "facility_name": "Location",
                            "billing_start": "Start Date",
                            "billing_end": "End Date",
                            "consumption": "Energy Used",
                            "unit": "UOM",
                            "tariff_type": "Rate Code",
                            "location": "State"
                        }
                    }
                )
                
                DataSource.objects.create(
                    organization=org,
                    name="Corporate Travel API",
                    type="TRAVEL",
                    config={
                        "column_mapping": {
                            "employee_id": "Emp ID",
                            "trip_type": "Travel Mode",
                            "origin": "From",
                            "destination": "To",
                            "travel_class": "Class",
                            "booking_date": "Booked Date",
                            "distance": "Distance Traveled"
                        }
                    }
                )

            return Response({
                "message": "Organization and Admin user registered successfully. Default Data Sources seeded.",
                "organization": {
                    "id": org.id,
                    "name": org.name,
                    "industry_sector": org.industry_sector
                },
                "user": {
                    "id": user.id,
                    "username": user.username,
                    "email": user.email,
                    "role": user.role
                }
            }, status=status.HTTP_201_CREATED)
            
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
