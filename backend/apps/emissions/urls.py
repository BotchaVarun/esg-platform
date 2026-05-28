from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import NormalizedRecordViewSet, EmissionRecordViewSet

router = DefaultRouter()
router.register(r'normalized-records', NormalizedRecordViewSet, basename='normalizedrecord')
router.register(r'emission-records', EmissionRecordViewSet, basename='emissionrecord')

urlpatterns = [
    path('', include(router.urls)),
]
