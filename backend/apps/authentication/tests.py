from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from apps.organizations.models import Organization
from apps.authentication.models import CustomUser

class AuthenticationAPITests(APITestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Test Org")
        self.user = CustomUser.objects.create_user(
            username="testuser",
            email="testuser@example.com",
            password="password123",
            organization=self.org
        )

    def test_token_obtain(self):
        url = reverse('token_obtain_pair')
        data = {
            'username': 'testuser',
            'password': 'password123'
        }
        response = self.client.post(url, data, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_get_current_user_profile(self):
        # Obtain token
        token_url = reverse('token_obtain_pair')
        token_response = self.client.post(token_url, {
            'username': 'testuser',
            'password': 'password123'
        }, format='json')
        
        access_token = token_response.data['access']
        
        # Authenticate request
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access_token}')
        
        # Call user profile endpoint
        url = reverse('user-me')
        response = self.client.get(url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['username'], 'testuser')
        self.assertEqual(response.data['email'], 'testuser@example.com')
        self.assertEqual(response.data['organization_detail']['name'], 'Test Org')

    def test_unauthenticated_request_fails(self):
        url = reverse('user-me')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
