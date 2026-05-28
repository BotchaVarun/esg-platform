from rest_framework import serializers
from .models import ReviewAction
from apps.authentication.serializers import UserSerializer

class ReviewActionSerializer(serializers.ModelSerializer):
    performed_by_detail = UserSerializer(source='performed_by', read_only=True)

    class Meta:
        model = ReviewAction
        fields = [
            'id', 'organization', 'emission_record', 'action_type', 
            'notes', 'performed_by', 'performed_by_detail', 
            'original_values', 'updated_values', 'created_at'
        ]
        read_only_fields = ['id', 'organization', 'performed_by', 'created_at']
