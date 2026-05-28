import uuid
from django.db import models
from django.conf import settings
from apps.common.models import TenantModel, SoftDeleteModel

class DataSource(SoftDeleteModel):
    SOURCE_TYPES = (
        ('SAP', 'SAP Fuel & Procurement'),
        ('UTILITY', 'Utility Electricity Data'),
        ('TRAVEL', 'Corporate Travel Data'),
    )

    name = models.CharField(max_length=255)
    type = models.CharField(max_length=50, choices=SOURCE_TYPES)
    config = models.JSONField(
        default=dict,
        blank=True,
        help_text="Column mappings, source specific settings, or schema parameters"
    )
    active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.name} ({self.type})"

class UploadSession(TenantModel):
    STATUS_CHOICES = (
        ('PENDING', 'Pending Ingestion'),
        ('PROCESSING', 'Processing Data'),
        ('COMPLETED', 'Completed Successfully'),
        ('FAILED', 'Ingestion Failed'),
    )

    data_source = models.ForeignKey(DataSource, on_delete=models.CASCADE, related_name='uploads')
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='PENDING')
    file_name = models.CharField(max_length=255)
    file_size = models.IntegerField(help_text="Size of file in bytes", null=True, blank=True)
    row_count = models.IntegerField(default=0)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    error_message = models.TextField(blank=True)

    def __str__(self):
        return f"Upload {self.file_name} - Status: {self.status}"

class RawRecord(TenantModel):
    STATUS_CHOICES = (
        ('PENDING', 'Pending Validation & Normalization'),
        ('PROCESSED', 'Processed successfully'),
        ('ERROR', 'Processing Error'),
    )

    upload_session = models.ForeignKey(UploadSession, on_delete=models.CASCADE, related_name='raw_records')
    row_index = models.IntegerField()
    raw_payload = models.JSONField()
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='PENDING')

    def __str__(self):
        return f"Raw Record {self.id} (Row {self.row_index} in session {self.upload_session.id})"

class ValidationError(TenantModel):
    SEVERITY_CHOICES = (
        ('WARNING', 'Warning (Suspicious)'),
        ('ERROR', 'Error (Failed)'),
    )

    raw_record = models.ForeignKey(RawRecord, on_delete=models.CASCADE, related_name='validation_errors', null=True, blank=True)
    emission_record = models.ForeignKey('emissions.EmissionRecord', on_delete=models.CASCADE, related_name='validation_errors', null=True, blank=True)
    field = models.CharField(max_length=100, blank=True)
    error_code = models.CharField(max_length=100, db_index=True)
    message = models.TextField()
    severity = models.CharField(max_length=20, choices=SEVERITY_CHOICES, default='ERROR', db_index=True)

    def __str__(self):
        return f"[{self.severity}] {self.error_code} on {self.field}: {self.message}"
