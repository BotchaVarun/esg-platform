import uuid
from django.db import models
from django.conf import settings
from apps.common.models import TenantModel
from apps.emissions.models import EmissionRecord

class ReviewAction(TenantModel):
    ACTION_CHOICES = (
        ('FLAG_SUSPICIOUS', 'Flagged Suspicious'),
        ('RESOLVE_SUSPICIOUS', 'Resolved Suspicious'),
        ('APPROVE', 'Approved'),
        ('REJECT', 'Rejected'),
        ('EDIT', 'Edited / Corrected'),
        ('LOCK', 'Locked for Audit'),
    )

    emission_record = models.ForeignKey(EmissionRecord, on_delete=models.CASCADE, related_name='review_actions')
    action_type = models.CharField(max_length=50, choices=ACTION_CHOICES)
    notes = models.TextField(blank=True, help_text="Comment left by analyst explaining action taken")
    performed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    original_values = models.JSONField(null=True, blank=True, help_text="Pre-modification snapshot for corrections")
    updated_values = models.JSONField(null=True, blank=True, help_text="Post-modification snapshot for corrections")

    def __str__(self):
        user_str = self.performed_by.username if self.performed_by else "System"
        return f"{self.action_type} on record {self.emission_record.id} by {user_str}"
