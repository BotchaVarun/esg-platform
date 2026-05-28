import uuid
from django.db import models
from django.conf import settings
from django.core.exceptions import PermissionDenied
from apps.common.models import TenantModel

class AuditLog(TenantModel):
    ACTION_CHOICES = (
        ('CREATE', 'Created'),
        ('UPDATE', 'Updated'),
        ('DELETE', 'Deleted'),
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='audit_logs'
    )
    action_type = models.CharField(max_length=20, choices=ACTION_CHOICES)
    model_name = models.CharField(max_length=100)
    target_id = models.CharField(max_length=255, db_index=True)
    changes = models.JSONField(help_text="JSON representation of field changes: {field: [old_val, new_val]}")
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    def save(self, *args, **kwargs):
        # Enforce write-once immutability by checking DB existence
        if self.pk and AuditLog.unfiltered_objects.filter(pk=self.pk).exists():
            raise PermissionDenied("Audit Logs are immutable and cannot be updated.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        # Enforce deletion protection
        raise PermissionDenied("Audit Logs are immutable and cannot be deleted.")

    def __str__(self):
        user_str = self.user.username if self.user else "System"
        return f"{self.action_type} on {self.model_name} ({self.target_id}) by {user_str}"
