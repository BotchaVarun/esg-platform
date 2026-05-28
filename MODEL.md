# Data Model & Compliance Calculation Architecture

This document describes the relational database schema, tenant partitioning, audit tracking, and carbon calculation factors used in the platform.

---

## 1. Relational Database Schema

```mermaid
erDiagram
    Organization ||--o{ CustomUser : has
    Organization ||--o{ DataSource : contains
    Organization ||--o{ UploadSession : uploads
    Organization ||--o{ RawRecord : isolates
    Organization ||--o{ NormalizedRecord : isolates
    Organization ||--o{ EmissionRecord : isolates
    Organization ||--o{ AuditLog : tracks
    
    DataSource ||--o{ UploadSession : generates
    UploadSession ||--o{ RawRecord : contains
    RawRecord ||--|| NormalizedRecord : "1-to-1 parse"
    NormalizedRecord ||--|| EmissionRecord : "1-to-1 calculation"
    EmissionRecord ||--o{ ValidationError : triggers
    RawRecord ||--o{ ValidationError : triggers
    EmissionRecord ||--o{ ReviewAction : logs
```

### Table Specifications
1. **`organizations_organization`**: Central tenant table.
2. **`authentication_customuser`**: Extends Django's user table. Contains `organization_id` foreign key and `role` (ADMIN vs ANALYST).
3. **`ingestion_datasource`**: Stores connection settings and JSON `column_mapping` configurations.
4. **`ingestion_uploadsession`**: Tracks ingestion files, sizing, line counts, and parsing status (PENDING -> PROCESSING -> COMPLETED/FAILED).
5. **`ingestion_rawrecord`**: Holds raw payload strings in JSONB to ensure the original source data is preserved intact (source of truth tracking).
6. **`emissions_normalizedrecord`**: Holds cleaned metrics converted into uniform metric units (Liters, kWh, Kilometers) and unified Dates.
7. **`emissions_emissionrecord`**: The target ledger holding computed carbon outputs (`co2e_kg`), calculation details, and audit status (INGESTED -> VALIDATED -> SUSPICIOUS/FAILED -> APPROVED -> LOCKED).
8. **`reviews_reviewaction`**: Logs individual manual validations, analyst comments, and pre/post parameter overrides snapshots.
9. **`audits_auditlog`**: Write-once ledger detailing creations, edits, and deletions across data sources and emission records.
10. **`ingestion_validationerror`**: Details exact field validation faults (severity: WARNING vs ERROR).

---

## 2. Multi-Tenancy Strategy

To ensure compliance isolation, the system implements **Row-Level Shared-Schema Separation**:
- Every major table contains an `organization_id` foreign key.
- A custom Django manager `TenantManager` automatically filters all database transactions using the thread-local context variable `current_tenant_id`.
- This `current_tenant_id` is populated during JWT authentication via the `TenantContextMiddleware` based on `request.user.organization`.
- In administrative or Celery operations where request contexts are missing, developers must set/clear the variable manually (`set_current_tenant_id(org_id)`).
- An explicit bypass fallback manager `unfiltered_objects` is exposed to allow multi-tenant aggregations only for system-level processes.

---

## 3. Normalization & Carbon Calculation Rules

### Unit Normalization Conversions
The engine normalizes incoming metrics into uniform SI units before running carbon equations:
- **Volume**: Gallons are converted to Liters (L) using a factor of `3.78541`. Barrels or other units are rejected by validators.
- **Energy**: Megawatt-hours (MWh) are converted to Kilowatt-hours (kWh) using a factor of `1000.0`. Therms (for natural gas volume) are converted to kWh using a factor of `29.3`.
- **Distance**: Miles are converted to Kilometers (km) using a factor of `1.60934`.
- **Weight**: Tons are converted to Kilograms (kg) using a factor of `1000.0`.

### Scope 1, 2, and 3 Carbon Equations

#### Scope 1: Direct Emissions (Fuels)
Applied on SAP procurement rows categorized under fuel combustion:
$$\text{Emission} \ (\text{kg CO}_2\text{e}) = \text{Normalized Quantity} \ (\text{Liters}) \times \text{Factor}$$
- **Diesel**: $2.68$ kg CO2e / Liter
- **Petrol / Gasoline**: $2.31$ kg CO2e / Liter
- **Natural Gas**: $0.181$ kg CO2e / kWh

#### Scope 2: Indirect Grid Electricity
Applied on Utility electricity rows:
$$\text{Emission} \ (\text{kg CO}_2\text{e}) = \text{Normalized Quantity} \ (\text{kWh}) \times 0.385 \ \text{kg CO}_2\text{e/kWh}$$

#### Scope 3: Indirect Value Chain (Corporate Travel)
Applied on corporate business trips from travel systems:
$$\text{Emission} \ (\text{kg CO}_2\text{e}) = \text{Normalized Distance} \ (\text{km}) \times \text{Factor} \times \text{Class Multiplier}$$
- **Factors**:
  - Short-Haul Flights ($<500$ km): $0.15$ kg CO2e/km
  - Long-Haul Flights ($\ge500$ km): $0.19$ kg CO2e/km
  - Rail Trips: $0.035$ kg CO2e/km
  - Ground Cabs/Cars: $0.17$ kg CO2e/km
- **Cabin Class Multipliers**:
  - Economy: $1.0\times$
  - Business: $1.5\times$
  - First Class: $2.0\times$
