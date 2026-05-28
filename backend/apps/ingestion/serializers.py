from rest_framework import serializers
from .models import DataSource, UploadSession, RawRecord, ValidationError
from apps.authentication.serializers import UserSerializer

class DataSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = DataSource
        fields = ['id', 'organization', 'name', 'type', 'config', 'active', 'created_at', 'updated_at']
        read_only_fields = ['id', 'organization', 'created_at', 'updated_at']

    def create(self, validated_data):
        # Set organization from the active context/user
        validated_data['organization'] = self.context['request'].user.organization
        return super().create(validated_data)

class UploadSessionSerializer(serializers.ModelSerializer):
    uploaded_by_detail = UserSerializer(source='uploaded_by', read_only=True)
    data_source_name = serializers.CharField(source='data_source.name', read_only=True)
    data_source_type = serializers.CharField(source='data_source.type', read_only=True)

    class Meta:
        model = UploadSession
        fields = [
            'id', 'organization', 'data_source', 'data_source_name', 'data_source_type', 
            'status', 'file_name', 'file_size', 'row_count', 
            'uploaded_by', 'uploaded_by_detail', 'error_message', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'organization', 'status', 'row_count', 'uploaded_by', 'error_message', 'created_at', 'updated_at']

class RawRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = RawRecord
        fields = ['id', 'organization', 'upload_session', 'row_index', 'raw_payload', 'status', 'created_at']
        read_only_fields = ['id', 'organization', 'created_at']

class ValidationErrorSerializer(serializers.ModelSerializer):
    class Meta:
        model = ValidationError
        fields = ['id', 'organization', 'raw_record', 'emission_record', 'field', 'error_code', 'message', 'severity', 'created_at']
        read_only_fields = ['id', 'organization', 'created_at']
