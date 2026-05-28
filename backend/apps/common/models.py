import uuid
from django.db import models
from django.conf import settings
from django.utils import timezone
from .tenant_context import get_current_tenant_id

class TenantQuerySet(models.QuerySet):
    def delete(self):
        return super().delete()

class TenantManager(models.Manager):
    """
    Manager that automatically filters querysets by the current organization ID.
    """
    def get_queryset(self):
        queryset = TenantQuerySet(self.model, using=self._db)
        tenant_id = get_current_tenant_id()
        if tenant_id is not None:
            return queryset.filter(organization_id=tenant_id)
        return queryset

class TenantModel(models.Model):
    """
    Abstract base model that enforces tenant isolation.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='%(class)ss'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantManager()
    unfiltered_objects = models.Manager()  # Explicit fallback for system-level queries

    class Meta:
        abstract = True


# --- Soft Delete Implementations ---

class SoftDeleteQuerySet(TenantQuerySet):
    def delete(self):
        # Bulk soft delete
        return self.update(is_deleted=True, deleted_at=timezone.now())

class SoftDeleteManager(TenantManager):
    """
    Manager that filters out soft-deleted objects by default, in addition to tenant filtering.
    """
    def get_queryset(self):
        return super().get_queryset().filter(is_deleted=False)

class SoftDeleteModel(TenantModel):
    """
    Abstract base model that supports soft deletion and tenant isolation.
    """
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = SoftDeleteManager()
    all_objects = TenantManager()  # Includes soft deleted but still tenant isolated
    unfiltered_objects = models.Manager()  # Full system fallback

    def delete(self, *args, **kwargs):
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=['is_deleted', 'deleted_at'])

    class Meta:
        abstract = True
