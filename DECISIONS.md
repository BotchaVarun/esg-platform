# Architectural Decisions & Design Rationale

This document outlines key technical decisions, business assumptions, and design simplifications made during development.

---

## 1. Core Assumptions

1. **Analytical Data Densities**: We assume that analyst dashboards require high information density. Data grids must be compact (spreadsheet-style) and support details sidebar drawers rather than navigation redirects, enabling rapid cross-verification.
2. **PostgreSQL JSONB Suitability**: We assume raw payloads are dynamic and variable across different versions of SAP or different travel systems. PostgreSQL's `JSONB` columns are ideal for capturing raw inputs without forcing rigid schema changes on clients, while supporting performant indexing.
3. **UTC Uniformity**: All compliance transactions dates are normalized to UTC date boundaries at the ingestion boundary to prevent time zone drift during emissions reporting.

---

## 2. Ingestion & Validation Choices

1. **Pandas for Ingest Processing**: Pandas is chosen over raw Python CSV parsers to handle localized decimal points, automatic type inference, NaN alignments, and rapid column renaming.
2. **Haversine Distance Estimation**: For travel entries where distance metrics are missing, we implement a Haversine formula based on the latitude/longitude of standard airport codes (JFK, SFO, LAX, LHR, CDG, etc.) to estimate flight distance in kilometers. This replicates real-world travel carbon estimations.
3. **Outlier Warnings Instead of Ingest Rejections**: If a record has an abnormal consumption spike (e.g. $>3\times$ historical average electricity use), it is not rejected (status: FAILED). Instead, it is marked as `SUSPICIOUS` and added to a review queue. This prevents blocking entire file uploads while highlighting critical data anomalies. Negative quantities or invalid dates are treated as blocking errors (`FAILED`).

---

## 3. Django App & Middleware Setup

1. **Thread-Safe Contextvars Isolation**: We selected Python's standard `contextvars` over local thread-storage (`threading.local()`) to isolate tenant IDs. Contextvars are natively async-safe, ensuring safety when running Django in ASGI mode or utilizing asynchronous thread pools.
2. **Signal-Based Auditing**: Audit logging is coupled directly to Django model `pre_save`/`post_save` signals rather than relying on API view overrides. This guarantees that audit trails are written even if data changes through Django admin, Celery background jobs, or custom CLI scripts.

---

## 4. Design Simplifications

1. **Local Disk Storage for Uploads**: In production, uploaded files should write to AWS S3 or Google Cloud Storage. For the sandbox implementation, files are managed locally via Django's `FileSystemStorage` under the `media/` folder.
2. **Static Grid Emission Factors**: Grid emission factors vary daily depending on utility power supplies. The sandbox engine uses a static US grid average factor of `0.385` kg CO2e/kWh. In production, this would integrate dynamic location-based factors from APIs like Electricity Maps or eGRID.
3. **Eager Celery Task Execution by Default**: To simplify local developer setups, `CELERY_TASK_ALWAYS_EAGER` is defaulted to `True`. In Docker environments, this is disabled so Celery executes tasks asynchronously via Redis.

---

## 5. Questions for the Product Manager (PM)

If we could collaborate directly with the PM, we would ask these clarifications to guide the product roadmap:
1. **Auditor-Facing Interface**: Do auditors require a read-only view of the platform, or is a secure, signed CSV/PDF report export of the locked emission ledger sufficient for compliance verification?
2. **Historical Data Reconciliations**: When a previously approved record is modified (e.g. utility billing adjustments), should we issue retroactive adjustments in the historical period (forcing a recalculation of past audits) or create delta correction records in the current active reporting cycle?
3. **Data Source Integration Priority**: For future phases, should we prioritize automated API connectors (e.g. direct Salesforce Net Zero Cloud or SAP OData endpoints) or build a custom mapping wizard interface for arbitrary analyst spreadsheet uploads?

