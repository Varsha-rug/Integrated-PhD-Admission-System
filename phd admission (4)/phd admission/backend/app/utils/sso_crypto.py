import os
import uuid
import time
from datetime import datetime
import jwt
from app.config import settings

_PRIVATE_KEY = None

def get_private_key():
    global _PRIVATE_KEY
    if _PRIVATE_KEY is None:
        key_path = getattr(settings, 'SSO_PRIVATE_KEY_PATH', None)
        if not key_path:
            key_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), 'keys', 'sso_private_key.pem')
        if not os.path.exists(key_path):
            raise RuntimeError(f"SSO Private Key file not found at: {key_path}")
        with open(key_path, 'r', encoding='utf-8') as f:
            _PRIVATE_KEY = f.read()
    return _PRIVATE_KEY

def create_sso_authorization_code(staff_data: dict, exam_id: str = "PHD_ENTRANCE_2026_27", ttl_seconds: int = 60) -> str:
    """
    Creates a cryptographically signed (RS256) short-lived authorization code
    for single-use SSO transfer to Module 2 (POE-RP).
    """
    private_key_pem = get_private_key()
    now = int(time.time())
    
    # Generate unique UUID v4 nonce for atomic replay protection
    nonce = str(uuid.uuid4())
    
    payload = {
        "sub": staff_data.get("sub") or staff_data.get("username"),
        "username": staff_data.get("username") or staff_data.get("sub"),
        "role": staff_data.get("role"),
        "name": staff_data.get("name", "Staff Member"),
        "email": staff_data.get("email", ""),
        "departmentCode": staff_data.get("department") or staff_data.get("departmentCode"),
        "assignedDepartments": staff_data.get("assignedDepartments") or [],
        "examId": exam_id or "PHD_ENTRANCE_2026_27",
        "jti": nonce,
        "iat": now,
        "exp": now + ttl_seconds  # Default strictly 60 seconds TTL
    }
    
    token = jwt.encode(payload, private_key_pem, algorithm="RS256")
    return token

def create_interview_sso_authorization_code(staff_data: dict, cycle_id: str = None, academic_year: str = None, ttl_seconds: int = 60) -> str:
    """
    Creates a cryptographically signed (RS256) short-lived authorization code
    for single-use SSO transfer to Module 3 (Interview and DRC Evaluation).
    """
    private_key_pem = get_private_key()
    now = int(time.time())
    nonce = str(uuid.uuid4())
    
    active_year = academic_year or getattr(settings, 'ACTIVE_ACADEMIC_YEAR', '2026-27')
    active_cycle = cycle_id or getattr(settings, 'ACTIVE_INTERVIEW_CYCLE_ID', 'PHD_INTERVIEW_2026_27')
    
    payload = {
        "sub": staff_data.get("sub") or staff_data.get("username"),
        "username": staff_data.get("username") or staff_data.get("sub"),
        "role": staff_data.get("role"),
        "name": staff_data.get("name", "Staff Member"),
        "email": staff_data.get("email", ""),
        "departmentCode": staff_data.get("department") or staff_data.get("departmentCode"),
        "assignedDepartments": staff_data.get("assignedDepartments") or [],
        "academicYear": active_year,
        "cycleId": active_cycle,
        "targetModule": "interview",
        "jti": nonce,
        "iat": now,
        "exp": now + ttl_seconds
    }
    
    token = jwt.encode(payload, private_key_pem, algorithm="RS256")
    return token

def create_qualifying_exam_sso_authorization_code(staff_data: dict, ttl_seconds: int = 60) -> str:
    """
    Creates a cryptographically signed (RS256) short-lived authorization code
    for single-use SSO transfer to Module 4 (Scholar Management & Qualifying Examination).
    """
    private_key_pem = get_private_key()
    now = int(time.time())
    nonce = str(uuid.uuid4())
    
    payload = {
        "sub": staff_data.get("sub") or staff_data.get("username"),
        "username": staff_data.get("username") or staff_data.get("sub"),
        "role": staff_data.get("role"),
        "name": staff_data.get("name", "Staff Member"),
        "email": staff_data.get("email", ""),
        "departmentCode": staff_data.get("department") or staff_data.get("departmentCode"),
        "assignedDepartments": staff_data.get("assignedDepartments") or [],
        "targetModule": "qualifying_examination",
        "jti": nonce,
        "iat": now,
        "exp": now + ttl_seconds
    }
    
    token = jwt.encode(payload, private_key_pem, algorithm="RS256")
    return token

