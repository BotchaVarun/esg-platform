import os
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.core.files.storage import FileSystemStorage
from django.conf import settings

from .models import DataSource, UploadSession, RawRecord, ValidationError
from .serializers import (
    DataSourceSerializer, 
    UploadSessionSerializer, 
    RawRecordSerializer, 
    ValidationErrorSerializer
)
from apps.ingestion.tasks import process_upload_session_task

class DataSourceViewSet(viewsets.ModelViewSet):
    serializer_class = DataSourceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Tenant isolation automatically active because model queries go through TenantManager
        return DataSource.objects.all()

class UploadSessionViewSet(viewsets.ModelViewSet):
    serializer_class = UploadSessionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return UploadSession.objects.all().order_by('-created_at')

    @action(detail=False, methods=['post'], url_path='upload-file')
    def upload_file(self, request):
        """
        Custom action to handle CSV/JSON/Excel file uploads for parsing.
        """
        file_obj = request.FILES.get('file')
        data_source_id = request.data.get('data_source')

        if not file_obj:
            return Response({'error': 'No file uploaded'}, status=status.HTTP_400_BAD_REQUEST)
        if not data_source_id:
            return Response({'error': 'No data source specified'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            data_source = DataSource.objects.get(id=data_source_id)
        except DataSource.DoesNotExist:
            return Response({'error': 'Data source not found'}, status=status.HTTP_404_NOT_FOUND)

        # Save file to media storage
        fs = FileSystemStorage(location=settings.MEDIA_ROOT)
        # Add a unique suffix to prevent file collisions
        import uuid
        unique_prefix = uuid.uuid4().hex[:10]
        saved_name = fs.save(f"uploads/{unique_prefix}_{file_obj.name}", file_obj)
        file_size = file_obj.size

        # Create Upload Session
        session = UploadSession.objects.create(
            organization=request.user.organization,
            data_source=data_source,
            file_name=saved_name,
            file_size=file_size,
            uploaded_by=request.user,
            status='PENDING'
        )

        # Trigger background processing
        process_upload_session_task.delay(session.id)

        serializer = self.get_serializer(session)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

class RawRecordViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = RawRecordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return RawRecord.objects.all()

class ValidationErrorViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ValidationErrorSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return ValidationError.objects.all().order_by('-created_at')
