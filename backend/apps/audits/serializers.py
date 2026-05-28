from rest_framework import serializers
from .models import AuditLog
from apps.authentication.serializers import UserSerializer

class AuditLogSerializer(serializers.ModelSerializer):
    user_detail = UserSerializer(source='user', read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            'id', 'organization', 'user', 'user_detail', 
            'action_type', 'model_name', 'target_id', 
            'changes', 'timestamp'
        ]
        read_only_fields = fields
