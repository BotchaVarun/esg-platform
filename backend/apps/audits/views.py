from rest_framework import viewsets, permissions
from .models import AuditLog
from .serializers import AuditLogSerializer

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only viewset exposing the tenant's immutable compliance audit logs.
    """
    serializer_class = AuditLogSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = AuditLog.objects.all().order_by('-timestamp')
        
        # Support basic search filters
        model_param = self.request.query_params.get('model_name')
        if model_param:
            queryset = queryset.filter(model_name=model_param)
            
        action_param = self.request.query_params.get('action_type')
        if action_param:
            queryset = queryset.filter(action_type=action_param)

        target_param = self.request.query_params.get('target_id')
        if target_param:
            queryset = queryset.filter(target_id=target_param)
            
        return queryset
