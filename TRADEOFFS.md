# Engineering Tradeoffs & Architectural Limitations

This document captures deliberate compromises made during implementation and outlines future scaling improvements.

---

## 1. Three Things Intentionally NOT Built

1. **OAuth2 / SAML SSO Integration**: Real-world enterprise dashboards require SAML/OIDC Single Sign-On (Okta, Azure AD) for client onboarding. For this sandbox, we implemented standard **JWT-based Password Authentication** as it satisfies security reviews while remaining simple to spin up locally.
2. **Dynamic Custom Ingestion Mapping Creator**: The backend supports arbitrary schemas through JSON configs, but the frontend only exposes a static configuration reader. Creating a drag-and-drop interface for users to map CSV headers to standard schemas was omitted to focus on the core ETL calculations pipeline.
3. **Database Schema Partitioning**: For true enterprise multi-tenancy with millions of rows, database-level partitioning (e.g., using PostgreSQL schemas or Citus extension) is preferred. We implemented row-level `TenantModel` logic which is highly performant up to millions of rows, but would eventually require partitioning.

---

## 2. Scalability Tradeoffs

- **Row-by-Row Pandas ETL**: The current pipeline iterates over parsed rows inside Python to check validations and execute DB writes. For datasets larger than 100k rows, this will block the Celery worker. A production pipeline should use **bulk upserts** (`bulk_create`) or a distributed worker pool using PySpark / DuckDB.
- **In-Memory Haversine Airport Map**: Haversine calculations are done using a static Python dictionary of coordinates. For global corporate travel datasets, this should query a specialized spatial index in PostgreSQL (`PostGIS`) or integrate with an external IATA airport database.

---

## 3. Time Constraints

- **Lack of Multi-Tenant Admin Panel**: Non-superusers have restricted database views via API, but the default Django admin panel (`/admin/`) is not fully filtered. In production, custom Django admin overrides would be required to prevent administrators from accidentally seeing logs from separate organizations.
- **Unit Test Coverage**: The current suite tests core normalizer, haversine algorithms, calculations, multi-tenancy managers, and audit signals. Expanding this to cover concurrent upload race conditions and token blacklist expirations was deferred.
