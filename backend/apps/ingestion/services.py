import os
import re
import math
import uuid
import logging
from datetime import datetime
from decimal import Decimal
import pandas as pd
from django.utils import timezone
from django.db import transaction, models
from apps.common.tenant_context import set_current_tenant_id, clear_current_tenant_id
from apps.common.utils import make_json_safe, validate_json_field
from apps.ingestion.models import UploadSession, RawRecord, ValidationError
from apps.emissions.models import NormalizedRecord, EmissionRecord

logger = logging.getLogger(__name__)

# Coordinate mapping for IATA codes to compute mock distances if missing
AIRPORT_COORDINATES = {
    'JFK': (40.6398, -73.7789),
    'LAX': (33.9416, -118.4085),
    'SFO': (37.6190, -122.3749),
    'LHR': (51.4700, -0.4543),
    'CDG': (49.0097, 2.5479),
    'HND': (35.5494, 139.7798),
    'DXB': (25.2532, 55.3657),
    'SIN': (1.3644, 103.9915),
    'ORD': (41.9742, -87.9073),
    'DFW': (32.8998, -97.0403),
    'BOS': (42.3656, -71.0096),
    'SEA': (47.4502, -122.3088),
}

def calculate_haversine_distance(origin, destination):
    """Calculate distance in kilometers between two airport codes using Haversine formula."""
    coord1 = AIRPORT_COORDINATES.get(origin.upper())
    coord2 = AIRPORT_COORDINATES.get(destination.upper())
    if not coord1 or not coord2:
        return 800.0  # Default fallback distance in km

    lat1, lon1 = coord1
    lat2, lon2 = coord2

    R = 6371.0  # Earth's radius in kilometers
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    
    a = math.sin(d_lat / 2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(R * c, 2)

class UnitNormalizer:
    """Utility to normalize varying input units into SI/Standard units."""
    
    CONVERSIONS = {
        # Volumes to Liters (L)
        'gallon': 3.78541,
        'gallons': 3.78541,
        'gal': 3.78541,
        'l': 1.0,
        'liter': 1.0,
        'liters': 1.0,
        'litre': 1.0,
        'litres': 1.0,
        
        # Energy to Kilowatt-hours (kWh)
        'kwh': 1.0,
        'kilowatt-hour': 1.0,
        'mwh': 1000.0,
        'megawatt-hour': 1000.0,
        'therm': 29.3,
        'therms': 29.3,
        
        # Distances to Kilometers (km)
        'mile': 1.60934,
        'miles': 1.60934,
        'mi': 1.60934,
        'km': 1.0,
        'kilometer': 1.0,
        'kilometers': 1.0,

        # Weight to Kilograms (kg)
        'kg': 1.0,
        'kilogram': 1.0,
        'kilograms': 1.0,
        'ton': 1000.0,
        'tons': 1000.0,
        'tonne': 1000.0,
        'tonnes': 1000.0,
        'lbs': 0.453592,
        'pounds': 0.453592,
    }

    @classmethod
    def normalize(cls, quantity, unit):
        if quantity is None:
            return 0.0, unit
        
        unit_clean = str(unit).strip().lower()
        factor = cls.CONVERSIONS.get(unit_clean)

        if factor is not None:
            normalized_quantity = float(quantity) * factor
            if unit_clean in ['gallon', 'gallons', 'gal', 'l', 'liter', 'liters', 'litre', 'litres']:
                normalized_unit = 'L'
            elif unit_clean in ['kwh', 'kilowatt-hour', 'mwh', 'megawatt-hour', 'therm', 'therms']:
                normalized_unit = 'kWh'
            elif unit_clean in ['mile', 'miles', 'mi', 'km', 'kilometer', 'kilometers']:
                normalized_unit = 'km'
            elif unit_clean in ['kg', 'kilogram', 'kilograms', 'ton', 'tons', 'tonne', 'tonnes', 'lbs', 'pounds']:
                normalized_unit = 'kg'
            else:
                normalized_unit = unit_clean
            return round(normalized_quantity, 4), normalized_unit
        
        return float(quantity), unit

class CarbonCalculator:
    """Calculates Greenhouse Gas (GHG) emissions mapping to Scope 1, 2, and 3."""

    FACTORS = {
        # Scope 1 Fuels (kg CO2e per Liter, or per kWh for natural gas)
        'diesel': {
            'factor': 2.68,
            'source': 'EPA GHG Emission Factors 2023',
            'unit': 'L'
        },
        'petrol': {
            'factor': 2.31,
            'source': 'EPA GHG Emission Factors 2023',
            'unit': 'L'
        },
        'gasoline': {
            'factor': 2.31,
            'source': 'EPA GHG Emission Factors 2023',
            'unit': 'L'
        },
        'natural_gas': {
            'factor': 0.181,
            'source': 'EPA GHG Emission Factors 2023 (0.181 kg CO2e per kWh)',
            'unit': 'kWh'
        },
        
        # Scope 2 Electricity (kg CO2e per kWh) - US subgrid default
        'electricity': {
            'factor': 0.385,
            'source': 'eGRID Subregion US Average 2023',
            'unit': 'kWh'
        },
        
        # Scope 3 Travel (kg CO2e per Kilometer per passenger)
        'flight_short': {
            'factor': 0.15,
            'source': 'DEFRA 2023 Business Travel factors',
            'unit': 'km'
        },
        'flight_long': {
            'factor': 0.19,
            'source': 'DEFRA 2023 Business Travel factors',
            'unit': 'km'
        },
        'rail': {
            'factor': 0.035,
            'source': 'DEFRA 2023 Rail travel factor',
            'unit': 'km'
        },
        'ground': {
            'factor': 0.17,
            'source': 'EPA 2023 Passenger car factors',
            'unit': 'km'
        }
    }

    # eGRID region specific subgrid factors for Dynamic calculations
    GRID_REGIONS = {
        'CA': {'factor': 0.224, 'source': 'eGRID California region subgrid 2023 (0.224 kg/kWh)'},
        'TX': {'factor': 0.387, 'source': 'eGRID Texas subgrid ERCOT 2023 (0.387 kg/kWh)'},
        'NY': {'factor': 0.288, 'source': 'eGRID New York subgrid 2023 (0.288 kg/kWh)'},
        'US-CA': {'factor': 0.224, 'source': 'eGRID California region subgrid 2023 (0.224 kg/kWh)'},
        'US-TX': {'factor': 0.387, 'source': 'eGRID Texas subgrid ERCOT 2023 (0.387 kg/kWh)'},
        'US-NY': {'factor': 0.288, 'source': 'eGRID New York subgrid 2023 (0.288 kg/kWh)'},
    }

    @classmethod
    def calculate(cls, scope, activity_type, normalized_quantity, normalized_unit, metadata=None):
        """
        Calculate CO2e in kg.
        Returns: (co2e_kg, factors_dict)
        """
        qty = float(normalized_quantity)
        metadata = metadata or {}
        co2e = 0.0
        factor_applied = {}

        if scope == 'SCOPE_1':
            fuel = str(activity_type).strip().lower().replace(' ', '_')
            factor_info = cls.FACTORS.get(fuel, cls.FACTORS['diesel'])
            co2e = qty * factor_info['factor']
            factor_applied = {
                'factor_value': factor_info['factor'],
                'source': factor_info['source'],
                'calculation': f"{qty} {normalized_unit} * {factor_info['factor']} kg CO2e/{factor_info['unit']}"
            }

        elif scope == 'SCOPE_2':
            # Dynamic lookup based on location (e.g. state code like CA/TX)
            loc = str(metadata.get('location', '')).strip().upper()
            grid_info = cls.GRID_REGIONS.get(loc, cls.FACTORS['electricity'])
            
            factor_val = grid_info['factor']
            source_ref = grid_info['source']
            
            co2e = qty * factor_val
            factor_applied = {
                'factor_value': factor_val,
                'source': source_ref,
                'calculation': f"{qty} {normalized_unit} * {factor_val} kg CO2e/kWh (Grid subregion: {loc or 'US Default'})"
            }

        elif scope == 'SCOPE_3':
            travel_type = str(metadata.get('trip_type', 'flight')).strip().lower()
            if 'flight' in travel_type or 'air' in travel_type:
                if qty < 500.0:
                    factor_info = cls.FACTORS['flight_short']
                else:
                    factor_info = cls.FACTORS['flight_long']
                
                cabin = str(metadata.get('travel_class', 'economy')).strip().lower()
                multiplier = 1.0
                if 'business' in cabin:
                    multiplier = 1.5
                elif 'first' in cabin:
                    multiplier = 2.0
                
                co2e = qty * factor_info['factor'] * multiplier
                factor_applied = {
                    'factor_value': factor_info['factor'],
                    'multiplier': multiplier,
                    'source': f"{factor_info['source']} with {cabin} multiplier ({multiplier}x)",
                    'calculation': f"{qty} {normalized_unit} * {factor_info['factor']} kg CO2e/km * {multiplier}x multiplier"
                }
            elif 'rail' in travel_type or 'train' in travel_type:
                factor_info = cls.FACTORS['rail']
                co2e = qty * factor_info['factor']
                factor_applied = {
                    'factor_value': factor_info['factor'],
                    'source': factor_info['source'],
                    'calculation': f"{qty} {normalized_unit} * {factor_info['factor']} kg CO2e/{factor_info['unit']}"
                }
            else:
                factor_info = cls.FACTORS['ground']
                co2e = qty * factor_info['factor']
                factor_applied = {
                    'factor_value': factor_info['factor'],
                    'source': factor_info['source'],
                    'calculation': f"{qty} {normalized_unit} * {factor_info['factor']} kg CO2e/{factor_info['unit']}"
                }

        return round(co2e, 4), factor_applied


class PipelineEngine:
    """Manages the full ETL, Validation, Normalization, and Calculation cycle for a datasource."""

    @classmethod
    def parse_date(cls, date_str):
        if not date_str or pd.isna(date_str):
            return None
        
        date_str = str(date_str).strip()
        formats = [
            '%Y-%m-%d', '%Y/%m/%d', '%d-%m-%Y', '%d/%m/%Y',
            '%m/%d/%Y', '%Y-%m-%d %H:%M:%S', '%m-%d-%Y'
        ]
        
        for fmt in formats:
            try:
                return datetime.strptime(date_str, fmt).date()
            except ValueError:
                continue
                
        match = re.search(r'(\d{4})[-/](\d{2})[-/](\d{2})', date_str)
        if match:
            try:
                return datetime.strptime(match.group(0), '%Y-%m-%d').date()
            except ValueError:
                pass
                
        return None

    @classmethod
    def run_ingestion(cls, session_id):
        """Processes the UploadSession: extracts records, normalizes, validates, and saves emissions using Bulk Writes."""
        try:
            session = UploadSession.unfiltered_objects.get(id=session_id)
            set_current_tenant_id(session.organization_id)
            session.status = 'PROCESSING'
            session.save()

            file_path = session.file_name
            from django.conf import settings
            full_path = file_path
            if not os.path.isabs(file_path):
                full_path = os.path.join(settings.MEDIA_ROOT, file_path)

            source_type = session.data_source.type

            # Parse formats
            if full_path.endswith('.csv'):
                df = pd.read_csv(full_path)
            elif full_path.endswith('.json'):
                df = pd.read_json(full_path)
            elif full_path.endswith('.xlsx') or full_path.endswith('.xls'):
                df = pd.read_excel(full_path)
            else:
                raise ValueError("Unsupported file format. Please upload CSV, JSON, or Excel.")

            session.row_count = len(df)
            session.save()

            df = df.replace({pd.NA: None, float('nan'): None})

            # Lists for bulk inserts
            raw_records_to_create = []
            errors_to_create = []
            normalized_records_to_create = []
            emissions_to_create = []

            mapping = session.data_source.config.get('column_mapping', {})

            # Pre-fetch mean calculations for utility meters to check spikes quickly
            meter_means = {}
            if source_type == 'UTILITY':
                # Run group-by aggregation across the organization to fetch historical averages per meter
                averages = NormalizedRecord.objects.filter(
                    organization=session.organization
                ).values('source_metadata__meter_id').annotate(avg_qty=models.Avg('normalized_quantity'))
                
                for avg in averages:
                    m_id = avg.get('source_metadata__meter_id')
                    if m_id:
                        meter_means[str(m_id)] = float(avg['avg_qty'])

            for idx, row in df.iterrows():
                row_dict = row.to_dict()
                
                # Standardize keys using mapping
                standard_dict = {}
                for standard_key, file_key in mapping.items():
                    if file_key in row_dict:
                        standard_dict[standard_key] = row_dict[file_key]
                    elif file_key.lower() in [k.lower() for k in row_dict]:
                        match_k = [k for k in row_dict if k.lower() == file_key.lower()][0]
                        standard_dict[standard_key] = row_dict[match_k]
                    else:
                        standard_dict[standard_key] = row_dict.get(standard_key)

                for k, v in row_dict.items():
                    k_clean = k.strip().lower()
                    if k_clean not in standard_dict and k_clean in ['plant_code', 'fuel_type', 'quantity', 'unit', 'procurement_category', 'transaction_date', 'supplier', 'meter_id', 'facility_name', 'billing_start', 'billing_end', 'consumption', 'tariff_type', 'employee_id', 'trip_type', 'origin', 'destination', 'travel_class', 'booking_date', 'distance', 'location']:
                        standard_dict[k_clean] = v

                # Sanitize and validate JSON fields defensively
                safe_row_dict = make_json_safe(row_dict)
                is_valid_raw, err_raw, safe_row_dict = validate_json_field(safe_row_dict, f"Row {idx + 1} raw_payload")

                safe_standard_dict = make_json_safe(standard_dict)
                is_valid_meta, err_meta, safe_standard_dict = validate_json_field(safe_standard_dict, f"Row {idx + 1} source_metadata")

                # Pre-generate RawRecord with ID in Python for linking
                raw_id = uuid.uuid4()
                raw_record = RawRecord(
                    id=raw_id,
                    organization=session.organization,
                    upload_session=session,
                    row_index=idx + 1,
                    raw_payload=safe_row_dict,
                    status='PENDING'
                )
                raw_records_to_create.append(raw_record)

                validation_issues = []
                if not is_valid_raw:
                    validation_issues.append({
                        'field': 'raw_payload',
                        'code': 'INVALID_JSON_PAYLOAD',
                        'message': err_raw,
                        'severity': 'ERROR'
                    })
                if not is_valid_meta:
                    validation_issues.append({
                        'field': 'source_metadata',
                        'code': 'INVALID_JSON_METADATA',
                        'message': err_meta,
                        'severity': 'ERROR'
                    })

                qty = None
                unit = None
                date_val = None
                scope = None
                activity = None

                if source_type == 'SAP':
                    qty = standard_dict.get('quantity')
                    unit = standard_dict.get('unit')
                    date_val = cls.parse_date(standard_dict.get('transaction_date'))
                    scope = 'SCOPE_1' if 'fuel' in str(standard_dict.get('procurement_category', '')).lower() else 'SCOPE_3'
                    activity = standard_dict.get('fuel_type') or standard_dict.get('procurement_category') or 'SAP Ingested'
                    
                    if not standard_dict.get('plant_code'):
                        validation_issues.append({
                            'field': 'plant_code',
                            'code': 'MISSING_PLANT',
                            'message': 'Plant Code is missing from SAP procurement record.',
                            'severity': 'ERROR'
                        })
                    if not standard_dict.get('supplier'):
                        validation_issues.append({
                            'field': 'supplier',
                            'code': 'MISSING_SUPPLIER',
                            'message': 'Supplier detail is missing.',
                            'severity': 'WARNING'
                        })

                elif source_type == 'UTILITY':
                    qty = standard_dict.get('consumption')
                    unit = standard_dict.get('unit')
                    b_start = cls.parse_date(standard_dict.get('billing_start'))
                    b_end = cls.parse_date(standard_dict.get('billing_end'))
                    date_val = b_end
                    scope = 'SCOPE_2'
                    activity = 'electricity'

                    if b_start and b_end and b_start > b_end:
                        validation_issues.append({
                            'field': 'billing_end',
                            'code': 'INVALID_BILLING_CYCLE',
                            'message': f"Billing start date ({b_start}) cannot exceed end date ({b_end}).",
                            'severity': 'ERROR'
                        })
                    if not standard_dict.get('meter_id'):
                        validation_issues.append({
                            'field': 'meter_id',
                            'code': 'MISSING_METER_ID',
                            'message': 'Meter ID is missing.',
                            'severity': 'ERROR'
                        })

                elif source_type == 'TRAVEL':
                    qty = standard_dict.get('distance')
                    unit = standard_dict.get('unit') or 'miles'
                    date_val = cls.parse_date(standard_dict.get('booking_date'))
                    scope = 'SCOPE_3'
                    activity = standard_dict.get('trip_type') or 'flight'
                    
                    origin = str(standard_dict.get('origin', '')).strip().upper()
                    dest = str(standard_dict.get('destination', '')).strip().upper()

                    if not origin or len(origin) != 3:
                        validation_issues.append({
                            'field': 'origin',
                            'code': 'INVALID_IATA_CODE',
                            'message': f"Origin airport code '{origin}' is invalid.",
                            'severity': 'ERROR'
                        })
                    if not dest or len(dest) != 3:
                        validation_issues.append({
                            'field': 'destination',
                            'code': 'INVALID_IATA_CODE',
                            'message': f"Destination airport code '{dest}' is invalid.",
                            'severity': 'ERROR'
                        })

                    if (qty is None or pd.isna(qty) or float(qty) == 0.0) and origin and dest:
                        qty = calculate_haversine_distance(origin, dest)
                        unit = 'km'
                        standard_dict['distance'] = qty
                        standard_dict['unit'] = unit

                # Standard quantity and date errors
                if qty is None or (isinstance(qty, float) and math.isnan(qty)) or pd.isna(qty):
                    validation_issues.append({
                        'field': 'quantity',
                        'code': 'NULL_QUANTITY',
                        'message': 'Quantity is missing from the record.',
                        'severity': 'ERROR'
                    })
                else:
                    try:
                        qty_f = float(qty)
                        if qty_f < 0:
                            validation_issues.append({
                                'field': 'quantity',
                                'code': 'NEGATIVE_QUANTITY',
                                'message': f"Quantity cannot be negative ({qty_f}).",
                                'severity': 'ERROR'
                            })
                        elif qty_f == 0:
                            validation_issues.append({
                                'field': 'quantity',
                                'code': 'ZERO_QUANTITY',
                                'message': 'Quantity is zero.',
                                'severity': 'WARNING'
                            })
                    except (ValueError, TypeError):
                        validation_issues.append({
                            'field': 'quantity',
                            'code': 'INVALID_NUMBER',
                            'message': f"Quantity '{qty}' is not a valid number.",
                            'severity': 'ERROR'
                        })

                if not date_val:
                    validation_issues.append({
                        'field': 'date',
                        'code': 'INVALID_DATE',
                        'message': 'Date field is missing or cannot be parsed.',
                        'severity': 'ERROR'
                    })
                elif date_val > timezone.now().date():
                    validation_issues.append({
                        'field': 'date',
                        'code': 'FUTURE_DATE',
                        'message': f"Data date ({date_val}) cannot be in the future.",
                        'severity': 'ERROR'
                    })

                # Decide Record Status
                has_errors = any(i['severity'] == 'ERROR' for i in validation_issues)
                has_warnings = any(i['severity'] == 'WARNING' for i in validation_issues)

                if has_errors:
                    raw_record.status = 'ERROR'
                    # Create validation error logs linked to raw record ID
                    for issue in validation_issues:
                        errors_to_create.append(ValidationError(
                            organization=session.organization,
                            raw_record=raw_record,
                            field=issue['field'],
                            error_code=issue['code'],
                            message=issue['message'],
                            severity=issue['severity']
                        ))
                    continue

                # Normalization
                norm_qty, norm_unit = UnitNormalizer.normalize(qty, unit)
                
                # Pre-generate IDs to link OneToOne relations in memory
                norm_id = uuid.uuid4()
                emission_id = uuid.uuid4()

                normalized_rec = NormalizedRecord(
                    id=norm_id,
                    organization=session.organization,
                    raw_record=raw_record,
                    scope=scope,
                    activity_type=activity,
                    original_quantity=Decimal(str(qty)),
                    original_unit=unit or '',
                    normalized_quantity=Decimal(str(norm_qty)),
                    normalized_unit=norm_unit,
                    data_date=date_val,
                    source_metadata=safe_standard_dict
                )
                normalized_records_to_create.append(normalized_rec)

                # Emissions calculation
                co2e, factors = CarbonCalculator.calculate(
                    scope, activity, norm_qty, norm_unit, metadata=safe_standard_dict
                )

                # Sanitize and validate calculation_factors
                safe_factors = make_json_safe(factors)
                is_valid_factors, err_factors, safe_factors = validate_json_field(safe_factors, f"Row {idx + 1} calculation_factors")
                if not is_valid_factors:
                    safe_factors = {}
                    validation_issues.append({
                        'field': 'calculation_factors',
                        'code': 'INVALID_JSON_FACTORS',
                        'message': err_factors,
                        'severity': 'WARNING'
                    })

                status_val = 'SUSPICIOUS' if has_warnings else 'VALIDATED'
                
                # Outlier detection based on pre-fetched meter averages
                if source_type == 'UTILITY' and status_val == 'VALIDATED':
                    meter_id = str(safe_standard_dict.get('meter_id', ''))
                    avg_consumption = meter_means.get(meter_id)
                    if avg_consumption and norm_qty > avg_consumption * 3:
                        status_val = 'SUSPICIOUS'
                        validation_issues.append({
                            'field': 'consumption',
                            'code': 'ABNORMAL_SPIKE',
                            'message': f"Electricity consumption ({norm_qty} kWh) is 3x higher than average historical consumption ({round(avg_consumption, 2)} kWh).",
                            'severity': 'WARNING'
                        })

                emission_rec = EmissionRecord(
                    id=emission_id,
                    organization=session.organization,
                    normalized_record=normalized_rec,
                    co2e_kg=Decimal(str(co2e)),
                    status=status_val,
                    calculation_factors=safe_factors
                )
                emissions_to_create.append(emission_rec)

                # Save validation warnings linked to both raw and emission record
                for issue in validation_issues:
                    errors_to_create.append(ValidationError(
                        organization=session.organization,
                        raw_record=raw_record,
                        emission_record=emission_rec,
                        field=issue['field'],
                        error_code=issue['code'],
                        message=issue['message'],
                        severity=issue['severity']
                    ))

                raw_record.status = 'PROCESSED'

            # --- Database Bulk Write Execution Phase ---
            try:
                with transaction.atomic():
                    # 1. Bulk create raw records
                    RawRecord.objects.bulk_create(raw_records_to_create)
                    
                    # 2. Bulk create normalized records
                    NormalizedRecord.objects.bulk_create(normalized_records_to_create)
                    
                    # 3. Bulk create emission records
                    EmissionRecord.objects.bulk_create(emissions_to_create)
                    
                    # 4. Bulk create validation warnings/errors
                    ValidationError.objects.bulk_create(errors_to_create)
            except Exception as db_err:
                logger.error(f"Bulk write transaction failed: {str(db_err)}. Reverting to row-by-row fallback ingestion.")
                # Fallback to row-by-row insertion to pinpoint the failing row and log it
                for r_rec in raw_records_to_create:
                    try:
                        with transaction.atomic():
                            r_rec.save()
                            # Find matching normalized record
                            n_recs = [n for n in normalized_records_to_create if n.raw_record_id == r_rec.id]
                            if n_recs:
                                n_recs[0].save()
                                # Find matching emission record
                                e_recs = [e for e in emissions_to_create if e.normalized_record_id == n_recs[0].id]
                                if e_recs:
                                    e_recs[0].save()
                                    # Find matching validation errors/warnings
                                    errs = [er for er in errors_to_create if (er.raw_record and er.raw_record.id == r_rec.id) or (er.emission_record and er.emission_record.id == e_recs[0].id)]
                                    for err in errs:
                                        err.save()
                            else:
                                # Find matching errors for failed raw records
                                errs = [er for er in errors_to_create if er.raw_record and er.raw_record.id == r_rec.id]
                                for err in errs:
                                    err.save()
                    except Exception as row_err:
                        logger.error(f"Ingestion failed on row index {r_rec.row_index} during fallback: {str(row_err)}")
                        # Log validation error to DB for this specific row
                        try:
                            with transaction.atomic():
                                r_rec.status = 'ERROR'
                                r_rec.save()
                                ValidationError.objects.create(
                                    organization=session.organization,
                                    raw_record=r_rec,
                                    field='database',
                                    error_code='DATABASE_INTEGRITY_ERROR',
                                    message=f"Database insertion failed: {str(row_err)}",
                                    severity='ERROR'
                                )
                        except Exception as crit_err:
                            logger.critical(f"Failed to record database validation error for row {r_rec.row_index}: {str(crit_err)}")

            session.status = 'COMPLETED'
            session.save()

        except Exception as e:
            import traceback
            session.status = 'FAILED'
            session.error_message = f"Error during ingestion: {str(e)}\n{traceback.format_exc()}"
            session.save()
            print(session.error_message)
        finally:
            clear_current_tenant_id()
            
import uuid
