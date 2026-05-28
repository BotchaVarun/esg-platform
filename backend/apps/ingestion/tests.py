import os
import math
import decimal
import datetime
import numpy as np
import pandas as pd
from django.test import TestCase
from django.core.exceptions import PermissionDenied
from decimal import Decimal
from datetime import date

from apps.organizations.models import Organization
from apps.authentication.models import CustomUser
from apps.ingestion.models import DataSource, UploadSession, RawRecord, ValidationError
from apps.emissions.models import NormalizedRecord, EmissionRecord
from apps.audits.models import AuditLog
from apps.ingestion.services import UnitNormalizer, CarbonCalculator, calculate_haversine_distance
from apps.common.tenant_context import set_current_tenant_id, clear_current_tenant_id, set_current_user, clear_current_user
from apps.common.utils import make_json_safe, validate_json_field

class NormalizationAndCalculationTests(TestCase):
    def test_unit_normalizer(self):
        # test volume conversion
        qty, unit = UnitNormalizer.normalize(100, 'gallons')
        self.assertEqual(qty, 378.541)
        self.assertEqual(unit, 'L')

        # test energy conversion
        qty, unit = UnitNormalizer.normalize(2.5, 'MWh')
        self.assertEqual(qty, 2500.0)
        self.assertEqual(unit, 'kWh')

        # test distance conversion
        qty, unit = UnitNormalizer.normalize(150, 'miles')
        self.assertEqual(qty, 241.401)
        self.assertEqual(unit, 'km')

    def test_haversine_calculation(self):
        # JFK coordinates to LAX coordinates (approx 3982 km)
        dist = calculate_haversine_distance('JFK', 'LAX')
        self.assertTrue(3900 < dist < 4100)

        # Fallback test
        dist_fb = calculate_haversine_distance('XYZ', 'ABC')
        self.assertEqual(dist_fb, 800.0)

    def test_carbon_calculator_scope1(self):
        # diesel co2e: L * 2.68
        co2e, factors = CarbonCalculator.calculate('SCOPE_1', 'diesel', 1000, 'L')
        self.assertEqual(co2e, 2680.0)
        self.assertEqual(factors['factor_value'], 2.68)

    def test_carbon_calculator_scope2(self):
        # electricity grid co2e: kWh * 0.385
        co2e, factors = CarbonCalculator.calculate('SCOPE_2', 'electricity', 5000, 'kWh')
        self.assertEqual(co2e, 1925.0)
        self.assertEqual(factors['factor_value'], 0.385)

    def test_carbon_calculator_scope3(self):
        # Flight travel with business class multiplier (1.5x)
        # flight long factor: 0.19 kg CO2e/km
        co2e, factors = CarbonCalculator.calculate(
            'SCOPE_3', 'flight', 1000, 'km', 
            metadata={'trip_type': 'flight', 'travel_class': 'business'}
        )
        self.assertEqual(co2e, 285.0) # 1000 * 0.19 * 1.5
        self.assertEqual(factors['multiplier'], 1.5)


class MultiTenancyIsolationTests(TestCase):
    def setUp(self):
        # Organization A
        self.org_a = Organization.objects.create(name="Org A")
        self.user_a = CustomUser.objects.create_user(
            username="user_a", email="user_a@test.com", password="password", organization=self.org_a
        )
        
        # Organization B
        self.org_b = Organization.objects.create(name="Org B")
        self.user_b = CustomUser.objects.create_user(
            username="user_b", email="user_b@test.com", password="password", organization=self.org_b
        )

    def test_query_isolation(self):
        # Set tenant context to Org A
        set_current_tenant_id(self.org_a.id)
        set_current_user(self.user_a)
        
        DataSource.objects.create(name="Source A", type="SAP", organization=self.org_a)
        self.assertEqual(DataSource.objects.count(), 1)
        self.assertEqual(DataSource.objects.first().name, "Source A")
        
        # Switch context to Org B
        set_current_tenant_id(self.org_b.id)
        set_current_user(self.user_b)
        
        # Should not see Org A's data sources
        self.assertEqual(DataSource.objects.count(), 0)
        
        # Create Org B's data source
        DataSource.objects.create(name="Source B", type="UTILITY", organization=self.org_b)
        self.assertEqual(DataSource.objects.count(), 1)
        self.assertEqual(DataSource.objects.first().name, "Source B")
        
        # Query via unfiltered_objects should return both
        clear_current_tenant_id()
        self.assertEqual(DataSource.unfiltered_objects.count(), 2)

    def tearDown(self):
        clear_current_tenant_id()
        clear_current_user()


class AuditingTrailTests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Audit Org")
        self.user = CustomUser.objects.create_user(
            username="audit_user", email="audit@test.com", password="password", organization=self.org
        )

    def test_audit_logs_creation(self):
        set_current_tenant_id(self.org.id)
        set_current_user(self.user)

        # Create DataSource
        ds = DataSource.objects.create(
            name="Original Name", type="SAP", organization=self.org
        )
        
        # Check CREATE log is recorded
        create_log = AuditLog.objects.filter(model_name="DataSource", target_id=str(ds.id), action_type="CREATE")
        self.assertTrue(create_log.exists())
        self.assertEqual(create_log.first().changes['name'][1], "Original Name")

        # Update DataSource name
        ds.name = "Updated Name"
        ds.save()

        # Check UPDATE log is recorded with proper diff
        update_log = AuditLog.objects.filter(model_name="DataSource", target_id=str(ds.id), action_type="UPDATE")
        self.assertTrue(update_log.exists())
        self.assertEqual(update_log.first().changes['name'], ["Original Name", "Updated Name"])

    def test_audit_log_immutability(self):
        set_current_tenant_id(self.org.id)
        set_current_user(self.user)

        # Create audit log record
        log = AuditLog.unfiltered_objects.create(
            organization=self.org,
            user=self.user,
            action_type="CREATE",
            model_name="TestModel",
            target_id="123",
            changes={}
        )
        
        # Attempt edit -> expect PermissionDenied
        with self.assertRaises(PermissionDenied):
            log.action_type = "UPDATE"
            log.save()

        # Attempt delete -> expect PermissionDenied
        with self.assertRaises(PermissionDenied):
            log.delete()

    def tearDown(self):
        clear_current_tenant_id()
        clear_current_user()


class SoftDeleteTests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Soft Delete Org")
        self.user = CustomUser.objects.create_user(
            username="soft_user", email="soft@test.com", password="password", organization=self.org
        )

    def test_datasource_soft_delete(self):
        set_current_tenant_id(self.org.id)
        set_current_user(self.user)

        # Create a DataSource
        ds = DataSource.objects.create(
            name="Delete Me", type="SAP", organization=self.org
        )
        self.assertEqual(DataSource.objects.filter(id=ds.id).count(), 1)
        self.assertFalse(ds.is_deleted)
        self.assertIsNone(ds.deleted_at)

        # Soft delete the DataSource
        ds.delete()

        # It should not appear in normal queries
        self.assertEqual(DataSource.objects.filter(id=ds.id).count(), 0)

        # It should still be present in all_objects (which does not filter is_deleted)
        self.assertEqual(DataSource.all_objects.filter(id=ds.id).count(), 1)
        
        # It should still be present in unfiltered_objects (which does not filter tenant or is_deleted)
        self.assertEqual(DataSource.unfiltered_objects.filter(id=ds.id).count(), 1)

        # Verify attributes on the retrieved soft-deleted instance
        deleted_ds = DataSource.all_objects.get(id=ds.id)
        self.assertTrue(deleted_ds.is_deleted)
        self.assertIsNotNone(deleted_ds.deleted_at)

    def tearDown(self):
        clear_current_tenant_id()
        clear_current_user()


class JSONSanitizationAndValidationTests(TestCase):
    def test_make_json_safe_nan_inf(self):
        # Python NaN/Inf
        self.assertIsNone(make_json_safe(float('nan')))
        self.assertIsNone(make_json_safe(float('inf')))
        
        # Numpy NaN/Inf
        self.assertIsNone(make_json_safe(np.nan))
        self.assertIsNone(make_json_safe(np.inf))

        # Pandas NA/NaT
        self.assertIsNone(make_json_safe(pd.NA))
        self.assertIsNone(make_json_safe(pd.NaT))

    def test_make_json_safe_numpy_types(self):
        self.assertEqual(make_json_safe(np.int64(42)), 42)
        self.assertEqual(make_json_safe(np.float64(3.14)), 3.14)
        self.assertEqual(make_json_safe(np.array([1, 2, 3])), [1, 2, 3])

    def test_make_json_safe_decimal_and_dates(self):
        self.assertEqual(make_json_safe(decimal.Decimal('123.45')), 123.45)
        dt = datetime.datetime(2026, 5, 28, 12, 0, 0)
        self.assertEqual(make_json_safe(dt), '2026-05-28T12:00:00')
        self.assertEqual(make_json_safe(pd.Timestamp(dt)), '2026-05-28T12:00:00')

    def test_validate_json_field(self):
        # Valid payload
        payload = {'a': 1, 'b': 'test', 'c': [1.2, 3.4]}
        is_valid, err, val = validate_json_field(payload)
        self.assertTrue(is_valid)
        self.assertIsNone(err)
        
        # Payload with NaN should be sanitized successfully
        payload_with_nan = {'a': float('nan'), 'b': np.nan}
        is_valid, err, val = validate_json_field(payload_with_nan)
        self.assertTrue(is_valid)
        self.assertEqual(val, {'a': None, 'b': None})

    def test_pipeline_ingestion_with_nans_and_numpy_types(self):
        # Create an organization and data source
        org = Organization.objects.create(name="Ingestion Test Org")
        user = CustomUser.objects.create_user(
            username="ingest_user", email="ingest@test.com", password="password", organization=org
        )
        
        # We need to map standard keys
        mapping = {
            'plant_code': 'plant_code',
            'fuel_type': 'fuel_type',
            'quantity': 'quantity',
            'unit': 'unit',
            'procurement_category': 'procurement_category',
            'transaction_date': 'transaction_date',
            'supplier': 'supplier'
        }
        
        ds = DataSource.objects.create(
            name="SAP Ingestion Source",
            type="SAP",
            config={'column_mapping': mapping},
            organization=org
        )
        
        # Real UploadSession object
        session = UploadSession.objects.create(
            organization=org,
            data_source=ds,
            status='PENDING',
            file_name='test_nan_ingest.csv',
            uploaded_by=user
        )
        
        # Generate raw dataframe data containing float('nan')
        df_data = {
            'plant_code': ['PL-041', 'PL-042'],
            'fuel_type': ['diesel', 'petrol'],
            'quantity': [1000.50, float('nan')],
            'unit': ['L', 'L'],
            'procurement_category': ['fuel', 'fuel'],
            'transaction_date': ['2026-05-28', '2026-05-28'],
            'supplier': ['Supplier A', 'Supplier B']
        }
        df = pd.DataFrame(df_data)
        
        from django.conf import settings
        os.makedirs(settings.MEDIA_ROOT, exist_ok=True)
        file_path = os.path.join(settings.MEDIA_ROOT, 'test_nan_ingest.csv')
        df.to_csv(file_path, index=False)
        
        try:
            # Run the ingestion engine
            from apps.ingestion.services import PipelineEngine
            PipelineEngine.run_ingestion(session.id)
            
            # Retrieve session
            session.refresh_from_db()
            self.assertEqual(session.status, 'COMPLETED')
            
            # Verify records were inserted
            raw_recs = RawRecord.objects.filter(upload_session=session)
            self.assertEqual(raw_recs.count(), 2)
            
            # One record should be PROCESSED, the other should be ERROR due to NaN quantity
            processed_recs = raw_recs.filter(status='PROCESSED')
            error_recs = raw_recs.filter(status='ERROR')
            self.assertEqual(processed_recs.count(), 1)
            self.assertEqual(error_recs.count(), 1)
            
            # Check validation errors contains NULL_QUANTITY
            val_errs = ValidationError.objects.filter(raw_record__in=raw_recs)
            self.assertTrue(val_errs.filter(error_code='NULL_QUANTITY').exists())
            
        finally:
            # Cleanup temp file
            if os.path.exists(file_path):
                os.remove(file_path)


