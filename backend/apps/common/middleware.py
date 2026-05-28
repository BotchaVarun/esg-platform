from .tenant_context import (
    set_current_tenant_id, 
    clear_current_tenant_id,
    set_current_user,
    clear_current_user
)

class TenantContextMiddleware:
    """
    Middleware that sets the current tenant (Organization) and User in the thread-safe context
    based on the authenticated user.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.user and request.user.is_authenticated:
            set_current_user(request.user)
            if hasattr(request.user, 'organization') and request.user.organization:
                set_current_tenant_id(request.user.organization.id)
            else:
                clear_current_tenant_id()
        else:
            clear_current_user()
            clear_current_tenant_id()

        try:
            response = self.get_response(request)
        finally:
            clear_current_user()
            clear_current_tenant_id()

        return response
