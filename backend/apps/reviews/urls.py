from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ReviewActionViewSet

router = DefaultRouter()
router.register(r'review-actions', ReviewActionViewSet, basename='reviewaction')

urlpatterns = [
    path('', include(router.urls)),
]
