from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from decimal import Decimal
from datetime import date, timedelta

from apps.organizations.models import Organization
from apps.authentication.models import CustomUser
from apps.ingestion.models import DataSource, UploadSession, RawRecord, ValidationError
from apps.emissions.models import NormalizedRecord, EmissionRecord
from apps.reviews.models import ReviewAction
from apps.audits.models import AuditLog
from apps.common.tenant_context import set_current_tenant_id, set_current_user, clear_current_tenant_id, clear_current_user

class Command(BaseCommand):
    help = 'Seeds the database with a mock multi-tenant configuration, users, and realistic ESG activity records.'

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING("Starting database seed..."))
        
        with transaction.atomic():
            # Clean up old database records
            ValidationError.unfiltered_objects.all().delete()
            ReviewAction.unfiltered_objects.all().delete()
            AuditLog.unfiltered_objects.all().delete()
            EmissionRecord.unfiltered_objects.all().delete()
            NormalizedRecord.unfiltered_objects.all().delete()
            RawRecord.unfiltered_objects.all().delete()
            UploadSession.unfiltered_objects.all().delete()
            DataSource.unfiltered_objects.all().delete()
            CustomUser.objects.all().delete()
            Organization.objects.all().delete()

            # 1. Create Organization
            org = Organization.objects.create(
                name="Acme Carbon Solutions",
                industry_sector="Manufacturing"
            )
            self.stdout.write(self.style.SUCCESS(f"Created organization: {org.name}"))

            # 2. Create Users
            admin_user = CustomUser.objects.create_user(
                username="admin_acme",
                email="admin@acme.com",
                password="Password123",
                role="ADMIN",
                organization=org
            )
            analyst_user = CustomUser.objects.create_user(
                username="analyst_acme",
                email="analyst@acme.com",
                password="Password123",
                role="ANALYST",
                organization=org
            )
            self.stdout.write(self.style.SUCCESS("Created users (Password: Password123):"))
            self.stdout.write(self.style.SUCCESS(f" - Admin User: {admin_user.username} (admin@acme.com)"))
            self.stdout.write(self.style.SUCCESS(f" - Analyst User: {analyst_user.username} (analyst@acme.com)"))

            # Bind tenant context so signals and default managers operate within org context
            set_current_tenant_id(org.id)
            set_current_user(analyst_user)

            # 3. Create DataSources
            sap_ds = DataSource.objects.create(
                organization=org,
                name="SAP ERP Procurement Export",
                type="SAP",
                config={
                    "column_mapping": {
                        "plant_code": "Plant",
                        "fuel_type": "Fuel Type",
                        "quantity": "QTY",
                        "unit": "Unit",
                        "procurement_category": "Procurement Cat",
                        "transaction_date": "Posting Date",
                        "supplier": "Vendor"
                    }
                }
            )
            
            utility_ds = DataSource.objects.create(
                organization=org,
                name="Grid Utility Electric Portal",
                type="UTILITY",
                config={
                    "column_mapping": {
                        "meter_id": "Meter Number",
                        "facility_name": "Location",
                        "billing_start": "Start Date",
                        "billing_end": "End Date",
                        "consumption": "Energy Used",
                        "unit": "UOM",
                        "tariff_type": "Rate Code"
                    }
                }
            )

            travel_ds = DataSource.objects.create(
                organization=org,
                name="Navan Business Travel API",
                type="TRAVEL",
                config={
                    "column_mapping": {
                        "employee_id": "Emp ID",
                        "trip_type": "Travel Mode",
                        "origin": "From",
                        "destination": "To",
                        "travel_class": "Class",
                        "booking_date": "Booked Date",
                        "distance": "Distance Traveled"
                    }
                }
            )
            
            self.stdout.write(self.style.SUCCESS("Created Data Sources."))

            # 4. Create Mock Ingestion Session
            session_sap = UploadSession.objects.create(
                organization=org,
                data_source=sap_ds,
                status="COMPLETED",
                file_name="sap_q1_export.csv",
                file_size=2048,
                row_count=4,
                uploaded_by=analyst_user
            )

            session_utility = UploadSession.objects.create(
                organization=org,
                data_source=utility_ds,
                status="COMPLETED",
                file_name="utility_march_2026.csv",
                file_size=1024,
                row_count=3,
                uploaded_by=analyst_user
            )

            # --- Seed Scope 1 SAP Data ---
            # Row 1: Diesel Fuel Combustion - Approved
            r1 = RawRecord.objects.create(
                organization=org,
                upload_session=session_sap,
                row_index=1,
                raw_payload={"Plant": "PL-041", "Fuel Type": "diesel", "QTY": "1500", "Unit": "gallons", "Procurement Cat": "scope 1 fuel", "Posting Date": "2026-03-10", "Vendor": "Shell Oil"},
                status="PROCESSED"
            )
            n1 = NormalizedRecord.objects.create(
                organization=org,
                raw_record=r1,
                scope="SCOPE_1",
                activity_type="diesel",
                original_quantity=Decimal("1500.00"),
                original_unit="gallons",
                normalized_quantity=Decimal("5678.115"), # gallons * 3.78541
                normalized_unit="L",
                data_date=date(2026, 3, 10),
                source_metadata=r1.raw_payload
            )
            e1 = EmissionRecord.objects.create(
                organization=org,
                normalized_record=n1,
                co2e_kg=Decimal("15217.348"), # 5678.115 * 2.68
                status="APPROVED",
                calculation_factors={"factor_value": 2.68, "source": "EPA GHG Emission Factors 2023", "calculation": "5678.115 L * 2.68 kg CO2e/L"}
            )
            ReviewAction.objects.create(
                organization=org,
                emission_record=e1,
                action_type="APPROVE",
                notes="Verified against Shell invoice invoice_94819_SAP.",
                performed_by=analyst_user,
                original_values={"status": "VALIDATED"},
                updated_values={"status": "APPROVED"}
            )

            # Row 2: Petrol Fuel - Suspicious (Missing Plant code) -> wait, if it's missing plant code, it would fail.
            # Let's make it warnings-only so it enters SUSPICIOUS.
            r2 = RawRecord.objects.create(
                organization=org,
                upload_session=session_sap,
                row_index=2,
                raw_payload={"Plant": "PL-041", "Fuel Type": "petrol", "QTY": "0", "Unit": "liters", "Procurement Cat": "scope 1 fuel", "Posting Date": "2026-03-12", "Vendor": "Chevron"},
                status="PROCESSED"
            )
            n2 = NormalizedRecord.objects.create(
                organization=org,
                raw_record=r2,
                scope="SCOPE_1",
                activity_type="petrol",
                original_quantity=Decimal("0.00"),
                original_unit="liters",
                normalized_quantity=Decimal("0.00"),
                normalized_unit="L",
                data_date=date(2026, 3, 12),
                source_metadata=r2.raw_payload
            )
            e2 = EmissionRecord.objects.create(
                organization=org,
                normalized_record=n2,
                co2e_kg=Decimal("0.00"),
                status="SUSPICIOUS",
                calculation_factors={"factor_value": 2.31, "source": "EPA GHG Emission Factors 2023"}
            )
            ValidationError.objects.create(
                organization=org,
                raw_record=r2,
                emission_record=e2,
                field="quantity",
                error_code="ZERO_QUANTITY",
                message="Quantity is zero.",
                severity="WARNING"
            )

            # Row 3: SAP Record - Failed (e.g. quantity is negative)
            r3 = RawRecord.objects.create(
                organization=org,
                upload_session=session_sap,
                row_index=3,
                raw_payload={"Plant": "PL-041", "Fuel Type": "diesel", "QTY": "-500", "Unit": "liters", "Procurement Cat": "scope 1 fuel", "Posting Date": "2026-03-15", "Vendor": "Chevron"},
                status="ERROR"
            )
            ValidationError.objects.create(
                organization=org,
                raw_record=r3,
                field="quantity",
                error_code="NEGATIVE_QUANTITY",
                message="Quantity cannot be negative (-500.0).",
                severity="ERROR"
            )

            # --- Seed Scope 2 Utility Data ---
            # Row 1: Electricity March - Validated (Pending Analyst Review)
            ru1 = RawRecord.objects.create(
                organization=org,
                upload_session=session_utility,
                row_index=1,
                raw_payload={"Meter Number": "M-9941a", "Location": "Dallas plant", "Start Date": "2026-02-01", "End Date": "2026-03-01", "Energy Used": "12.5", "UOM": "mwh", "Rate Code": "industrial_tariff"},
                status="PROCESSED"
            )
            nu1 = NormalizedRecord.objects.create(
                organization=org,
                raw_record=ru1,
                scope="SCOPE_2",
                activity_type="electricity",
                original_quantity=Decimal("12.5"),
                original_unit="mwh",
                normalized_quantity=Decimal("12500.00"), # 12.5 * 1000
                normalized_unit="kWh",
                data_date=date(2026, 3, 1),
                source_metadata=ru1.raw_payload
            )
            eu1 = EmissionRecord.objects.create(
                organization=org,
                normalized_record=nu1,
                co2e_kg=Decimal("4812.50"), # 12500 * 0.385
                status="VALIDATED",
                calculation_factors={"factor_value": 0.385, "source": "eGRID Subregion US Average 2023"}
            )

            # Row 2: Electricity March Spike - Suspicious (Spike Warning)
            ru2 = RawRecord.objects.create(
                organization=org,
                upload_session=session_utility,
                row_index=2,
                raw_payload={"Meter Number": "M-9941a", "Location": "Dallas plant", "Start Date": "2026-03-01", "End Date": "2026-04-01", "Energy Used": "180", "UOM": "mwh", "Rate Code": "industrial_tariff"},
                status="PROCESSED"
            )
            nu2 = NormalizedRecord.objects.create(
                organization=org,
                raw_record=ru2,
                scope="SCOPE_2",
                activity_type="electricity",
                original_quantity=Decimal("180.0"),
                original_unit="mwh",
                normalized_quantity=Decimal("180000.00"),
                normalized_unit="kWh",
                data_date=date(2026, 4, 1),
                source_metadata=ru2.raw_payload
            )
            eu2 = EmissionRecord.objects.create(
                organization=org,
                normalized_record=nu2,
                co2e_kg=Decimal("69300.00"), # 180000 * 0.385
                status="SUSPICIOUS",
                calculation_factors={"factor_value": 0.385, "source": "eGRID Subregion US Average 2023"}
            )
            ValidationError.objects.create(
                organization=org,
                raw_record=ru2,
                emission_record=eu2,
                field="consumption",
                error_code="ABNORMAL_SPIKE",
                message="Electricity consumption (180000.0 kWh) is 3x higher than average historical consumption (12500.0 kWh).",
                severity="WARNING"
            )

            # --- Seed Scope 3 Travel Data ---
            session_travel = UploadSession.objects.create(
                organization=org,
                data_source=travel_ds,
                status="COMPLETED",
                file_name="travel_q1_concur.json",
                file_size=512,
                row_count=2,
                uploaded_by=analyst_user
            )

            # Row 1: JFK to LHR Flight - Locked for Audit
            rt1 = RawRecord.objects.create(
                organization=org,
                upload_session=session_travel,
                row_index=1,
                raw_payload={"Emp ID": "E-491", "Travel Mode": "flight", "From": "JFK", "To": "LHR", "Class": "business", "Booked Date": "2026-02-15", "Distance Traveled": "3450"},
                status="PROCESSED"
            )
            nt1 = NormalizedRecord.objects.create(
                organization=org,
                raw_record=rt1,
                scope="SCOPE_3",
                activity_type="flight",
                original_quantity=Decimal("3450"),
                original_unit="miles",
                normalized_quantity=Decimal("5552.223"), # 3450 * 1.60934
                normalized_unit="km",
                data_date=date(2026, 2, 15),
                source_metadata=rt1.raw_payload
            )
            et1 = EmissionRecord.objects.create(
                organization=org,
                normalized_record=nt1,
                co2e_kg=Decimal("1582.38"), # 5552.223 * 0.19 * 1.5 multiplier
                status="LOCKED_FOR_AUDIT",
                calculation_factors={"factor_value": 0.19, "multiplier": 1.5, "source": "DEFRA 2023 Business Travel factors with business multiplier (1.5x)"}
            )
            # Create the Review Actions for Edit and then Lock
            ReviewAction.objects.create(
                organization=org,
                emission_record=et1,
                action_type="APPROVE",
                notes="Standard compliance checklist completed.",
                performed_by=analyst_user,
                original_values={"status": "VALIDATED"},
                updated_values={"status": "APPROVED"}
            )
            ReviewAction.objects.create(
                organization=org,
                emission_record=et1,
                action_type="LOCK",
                notes="Locked for Q1 compliance reporting cycle.",
                performed_by=admin_user,
                original_values={"status": "APPROVED"},
                updated_values={"status": "LOCKED_FOR_AUDIT"}
            )

            # Row 2: Travel Record - Missing distance (Will trigger Haversine computation)
            rt2 = RawRecord.objects.create(
                organization=org,
                upload_session=session_travel,
                row_index=2,
                raw_payload={"Emp ID": "E-491", "Travel Mode": "flight", "From": "SFO", "To": "LAX", "Class": "economy", "Booked Date": "2026-02-18", "Distance Traveled": ""},
                status="PROCESSED"
            )
            # Distance computed: SFO (37.6190, -122.3749) to LAX (33.9416, -118.4085) is ~543 km.
            nt2 = NormalizedRecord.objects.create(
                organization=org,
                raw_record=rt2,
                scope="SCOPE_3",
                activity_type="flight",
                original_quantity=Decimal("543.0"),
                original_unit="km",
                normalized_quantity=Decimal("543.0"),
                normalized_unit="km",
                data_date=date(2026, 2, 18),
                source_metadata=rt2.raw_payload
            )
            et2 = EmissionRecord.objects.create(
                organization=org,
                normalized_record=nt2,
                co2e_kg=Decimal("103.17"), # 543 * 0.19 * 1.0
                status="VALIDATED",
                calculation_factors={"factor_value": 0.19, "multiplier": 1.0, "source": "DEFRA 2023 Business Travel factors with economy multiplier (1.0x)"}
            )

            clear_current_tenant_id()
            clear_current_user()

            self.stdout.write(self.style.SUCCESS("Database seeding completed successfully! All audit trail timelines pre-built."))
