from django.db.models.signals import pre_save, post_save, post_delete
from django.dispatch import receiver
from django.core.serializers.json import DjangoJSONEncoder
import json
from decimal import Decimal

from apps.common.tenant_context import get_current_user, get_current_tenant_id
from apps.audits.models import AuditLog
from apps.emissions.models import EmissionRecord
from apps.ingestion.models import DataSource
from apps.authentication.models import CustomUser

AUDIT_MODELS = [EmissionRecord, DataSource, CustomUser]

def serialize_value(val):
    """Serialize values like Decimals/UUIDs to JSON-compatible strings."""
    if isinstance(val, (Decimal, float)):
        return float(val)
    if hasattr(val, 'hex'): # UUID
        return val.hex
    return str(val)

def get_model_state(instance):
    """Saves model fields as a simple dictionary."""
    state = {}
    for field in instance._meta.fields:
        # Exclude common timestamps and non-critical fields
        if field.name in ['updated_at', 'created_at', 'password', 'last_login']:
            continue
        val = getattr(instance, field.name)
        state[field.name] = serialize_value(val) if val is not None else None
    return state

@receiver(pre_save)
def audit_pre_save(sender, instance, **kwargs):
    """Cache the original model state before updating."""
    if sender not in AUDIT_MODELS:
        return
    
    if instance.pk:
        try:
            # Bypass tenant manager if it exists
            manager = getattr(sender, 'unfiltered_objects', sender.objects)
            original_instance = manager.get(pk=instance.pk)
            instance._original_state = get_model_state(original_instance)
        except sender.DoesNotExist:
            instance._original_state = {}
    else:
        instance._original_state = {}

@receiver(post_save)
def audit_post_save(sender, instance, created, **kwargs):
    """Calculate diff and write to immutable AuditLog."""
    if sender not in AUDIT_MODELS:
        return

    user = get_current_user()
    current_state = get_model_state(instance)
    changes = {}

    org = getattr(instance, 'organization', None)
    if not org and hasattr(instance, 'user') and instance.user:
        org = getattr(instance.user, 'organization', None)
    # CustomUser has organization directly
    if not org and hasattr(instance, 'organization'):
        org = instance.organization

    if not org:
        # Fallback if no organization linked
        return

    if created:
        action_type = 'CREATE'
        changes = {k: [None, v] for k, v in current_state.items()}
    else:
        action_type = 'UPDATE'
        original_state = getattr(instance, '_original_state', {})
        for field, new_val in current_state.items():
            old_val = original_state.get(field)
            if old_val != new_val:
                changes[field] = [old_val, new_val]
        
        # If no fields changed, don't write an empty audit log
        if not changes:
            return

    # Use unfiltered_objects to save since AuditLog overrides save()
    # and we want to write it once without TenantManager interceptions
    AuditLog.unfiltered_objects.create(
        organization=org,
        user=user if (user and user.is_authenticated) else None,
        action_type=action_type,
        model_name=sender.__name__,
        target_id=str(instance.pk),
        changes=changes
    )

@receiver(post_delete)
def audit_post_delete(sender, instance, **kwargs):
    """Log deletions to AuditLog."""
    if sender not in AUDIT_MODELS:
        return

    user = get_current_user()
    org = getattr(instance, 'organization', None)
    if not org and hasattr(instance, 'organization'):
        org = instance.organization
    
    if not org:
        return

    final_state = get_model_state(instance)
    changes = {k: [v, None] for k, v in final_state.items()}

    AuditLog.unfiltered_objects.create(
        organization=org,
        user=user if (user and user.is_authenticated) else None,
        action_type='DELETE',
        model_name=sender.__name__,
        target_id=str(instance.pk),
        changes=changes
    )
