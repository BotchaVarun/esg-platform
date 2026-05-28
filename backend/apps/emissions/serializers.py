from rest_framework import serializers
from .models import NormalizedRecord, EmissionRecord
from apps.ingestion.serializers import ValidationErrorSerializer

class NormalizedRecordSerializer(serializers.ModelSerializer):
    raw_payload = serializers.JSONField(source='raw_record.raw_payload', read_only=True)
    class Meta:
        model = NormalizedRecord
        fields = [
            'id', 'organization', 'raw_record', 'raw_payload', 'scope', 'activity_type', 
            'original_quantity', 'original_unit', 'normalized_quantity', 'normalized_unit', 
            'data_date', 'source_metadata', 'created_at'
        ]
        read_only_fields = ['id', 'organization', 'created_at']

class EmissionRecordSerializer(serializers.ModelSerializer):
    normalized_record_detail = NormalizedRecordSerializer(source='normalized_record', read_only=True)
    # Include validation errors related to this emission record
    validation_errors = ValidationErrorSerializer(many=True, read_only=True)

    class Meta:
        model = EmissionRecord
        fields = [
            'id', 'organization', 'normalized_record', 'normalized_record_detail', 
            'co2e_kg', 'status', 'calculation_factors', 'validation_errors', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'organization', 'created_at', 'updated_at']
