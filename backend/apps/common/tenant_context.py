import contextvars

# Thread-safe variable to hold the current request's tenant (Organization ID)
_current_tenant_id = contextvars.ContextVar('current_tenant_id', default=None)
# Thread-safe variable to hold the current logged-in user
_current_user = contextvars.ContextVar('current_user', default=None)

def set_current_tenant_id(tenant_id):
    """Set the tenant ID in contextvars."""
    _current_tenant_id.set(tenant_id)

def get_current_tenant_id():
    """Retrieve the tenant ID from contextvars."""
    return _current_tenant_id.get()

def clear_current_tenant_id():
    """Clear the tenant ID context variable."""
    _current_tenant_id.set(None)

def set_current_user(user):
    """Set the user object in contextvars."""
    _current_user.set(user)

def get_current_user():
    """Retrieve the user object from contextvars."""
    return _current_user.get()

def clear_current_user():
    """Clear the user context variable."""
    _current_user.set(None)
