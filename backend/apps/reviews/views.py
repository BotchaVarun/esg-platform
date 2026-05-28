from rest_framework import viewsets, permissions
from .models import ReviewAction
from .serializers import ReviewActionSerializer

class ReviewActionViewSet(viewsets.ModelViewSet):
    serializer_class = ReviewActionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = ReviewAction.objects.all().order_by('-created_at')
        
        # Support filtering by emission record
        record_param = self.request.query_params.get('emission_record')
        if record_param:
            queryset = queryset.filter(emission_record_id=record_param)
            
        return queryset

    def perform_create(self, serializer):
        serializer.save(
            organization=self.request.user.organization,
            performed_by=self.request.user
        )
