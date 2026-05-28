import uuid
from django.db import models
from apps.common.models import TenantModel
from apps.ingestion.models import RawRecord

class NormalizedRecord(TenantModel):
    SCOPE_CHOICES = (
        ('SCOPE_1', 'Scope 1 (Direct Emissions)'),
        ('SCOPE_2', 'Scope 2 (Indirect Grid Electricity)'),
        ('SCOPE_3', 'Scope 3 (Other Indirect Value Chain)'),
    )

    raw_record = models.OneToOneField(RawRecord, on_delete=models.CASCADE, related_name='normalized_record')
    scope = models.CharField(max_length=20, choices=SCOPE_CHOICES)
    activity_type = models.CharField(max_length=100) # e.g. Diesel Combustion, Purchased Electricity, Flight Travel
    original_quantity = models.DecimalField(max_digits=18, decimal_places=4)
    original_unit = models.CharField(max_length=50)
    normalized_quantity = models.DecimalField(max_digits=18, decimal_places=4)
    normalized_unit = models.CharField(max_length=50)
    data_date = models.DateField(db_index=True)
    source_metadata = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return f"{self.activity_type} - {self.normalized_quantity} {self.normalized_unit}"

class EmissionRecord(TenantModel):
    STATUS_CHOICES = (
        ('INGESTED', 'Ingested (Pending Validation)'),
        ('VALIDATED', 'Validated (Pending Review)'),
        ('SUSPICIOUS', 'Flagged as Suspicious'),
        ('FAILED', 'Validation Failed'),
        ('APPROVED', 'Approved by Analyst'),
        ('LOCKED_FOR_AUDIT', 'Locked for Audit'),
    )

    normalized_record = models.OneToOneField(NormalizedRecord, on_delete=models.CASCADE, related_name='emission_record')
    co2e_kg = models.DecimalField(max_digits=18, decimal_places=4, default=0.0)
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default='INGESTED', db_index=True)
    calculation_factors = models.JSONField(default=dict, blank=True) # stores factors applied e.g. {factor_value: 2.68, source: "EPA 2023"}

    def __str__(self):
        return f"Emission Record {self.id} - {self.co2e_kg} kg CO2e ({self.status})"
