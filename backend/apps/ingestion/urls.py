from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    DataSourceViewSet, 
    UploadSessionViewSet, 
    RawRecordViewSet, 
    ValidationErrorViewSet
)

router = DefaultRouter()
router.register(r'datasources', DataSourceViewSet, basename='datasource')
router.register(r'upload-sessions', UploadSessionViewSet, basename='uploadsession')
router.register(r'raw-records', RawRecordViewSet, basename='rawrecord')
router.register(r'validation-errors', ValidationErrorViewSet, basename='validationerror')

urlpatterns = [
    path('', include(router.urls)),
]
