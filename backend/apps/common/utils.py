import math
import decimal
import datetime
import json
import logging
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

def make_json_safe(val):
    """
    Recursively sanitizes a value (dict, list, or scalar) to ensure it is 100% compliant
    with strict JSON specifications (RFC 8259), converting pandas/numpy types, NaNs, 
    decimals, and dates/timestamps into standard serializable Python forms.
    """
    # 1. Handle None / NA / NaT / NaN / Inf
    if val is None:
        return None
        
    # Check for pandas/numpy null objects and float NaN/Inf
    if isinstance(val, float):
        if math.isnan(val) or math.isinf(val):
            return None
        return val

    # Avoid evaluating collections with pd.isna (which returns an array)
    if not isinstance(val, (dict, list, tuple, set, np.ndarray)):
        if pd.isna(val):
            return None

    # 2. Handle standard python containers recursively
    if isinstance(val, dict):
        return {str(k): make_json_safe(v) for k, v in val.items()}
    
    if isinstance(val, (list, tuple, set)):
        return [make_json_safe(item) for item in val]

    # 3. Handle Numpy types
    if isinstance(val, np.integer):
        return int(val)
    if isinstance(val, np.floating):
        val_f = float(val)
        if math.isnan(val_f) or math.isinf(val_f):
            return None
        return val_f
    if isinstance(val, np.ndarray):
        return [make_json_safe(x) for x in val.tolist()]

    # 4. Handle Decimals
    if isinstance(val, decimal.Decimal):
        return float(val)

    # 5. Handle Timestamps and Dates
    if isinstance(val, (datetime.datetime, datetime.date, pd.Timestamp)):
        return val.isoformat()
    
    # Handle pandas NaT (Not a Time) explicitly
    if isinstance(val, pd._libs.tslibs.nattype.NaTType):
        return None

    if isinstance(val, int):
        return val

    if isinstance(val, str):
        return val

    # 6. Fallback to serialization check or string conversion
    try:
        json.dumps(val, allow_nan=False)
        return val
    except (TypeError, ValueError):
        # If it cannot be encoded, fall back to string representation
        return str(val)


def validate_json_field(value, field_name="payload"):
    """
    Validates if a value can be successfully serialized to a JSON string
    that meets strict JSON specification (RFC 8259) with no NaN/Infinity.
    
    Returns: (is_valid, error_message, sanitized_value)
    """
    try:
        sanitized = make_json_safe(value)
        # Double-check serialization with allow_nan=False to ensure strict compliance
        json.dumps(sanitized, allow_nan=False)
        return True, None, sanitized
    except (ValueError, TypeError) as e:
        err_msg = f"Strict JSON serialization check failed for {field_name}: {str(e)}"
        logger.error(err_msg)
        return False, err_msg, None
