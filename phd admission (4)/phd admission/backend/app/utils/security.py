import jwt
import bcrypt
from datetime import datetime, timedelta
from typing import Optional
from fastapi import HTTPException, Security, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.config import settings

security_bearer = HTTPBearer(auto_error=False)

def hash_password(password: str) -> str:
    """Hashes plain text password securely using bcrypt."""
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(pwd_bytes, salt)
    return hashed.decode('utf-8')

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies plain password against bcrypt hash."""
    try:
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception:
        return False

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Generates JWT token."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt

def decode_access_token(token: str) -> Optional[dict]:
    """Decodes and validates JWT token."""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload
    except jwt.PyJWTError:
        return None

def get_current_applicant(credentials: HTTPAuthorizationCredentials = Depends(security_bearer)):
    """FastAPI dependency to verify JWT token and extract applicant context."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = credentials.credentials
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    sub = payload.get("sub") or ""
    email = payload.get("email")
    applicant_id = sub
    if (not applicant_id or not str(applicant_id).startswith("PHD")) and email:
        try:
            from app.database.connection import get_database
            db = get_database()
            app_doc = db.applicants.find_one({"email": email.lower()})
            if app_doc and app_doc.get("applicant_id"):
                applicant_id = app_doc["applicant_id"]
        except Exception:
            pass

    return {
        "applicant_id": applicant_id,
        "email": email,
        "name": payload.get("name"),
        "role": payload.get("role"),
        "sub": payload.get("sub"),
        "department": payload.get("department"),
        "assignedDepartments": payload.get("assignedDepartments") or [],
    }

def get_current_applicant_optional(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer)) -> Optional[dict]:
    """Optional token dependency for endpoints supporting query string token fallback."""
    if not credentials or not credentials.credentials:
        return None
    token = credentials.credentials
    payload = decode_access_token(token)
    if not payload:
        return None
    
    sub = payload.get("sub") or ""
    email = payload.get("email")
    applicant_id = sub
    if (not applicant_id or not str(applicant_id).startswith("PHD")) and email:
        try:
            from app.database.connection import get_database
            db = get_database()
            app_doc = db.applicants.find_one({"email": email.lower()})
            if app_doc and app_doc.get("applicant_id"):
                applicant_id = app_doc["applicant_id"]
        except Exception:
            pass

    return {
        "applicant_id": applicant_id,
        "email": email,
        "name": payload.get("name"),
        "role": payload.get("role"),
        "sub": payload.get("sub"),
        "department": payload.get("department"),
        "assignedDepartments": payload.get("assignedDepartments") or [],
    }

VALID_ADMIN_ROLES = {
    "admin",
    "scrutiny",
    "research_director",
    "rd",
    "dean",
    "associate_dean",
    "associate_dean_1",
    "associate_dean_2",
    "associate_dean_3",
    "associate_dean_circuit",
    "associate_dean_computer",
    "associate_dean_civil",
    "associate_dean_mechanical",
    "associate_dean_arts_science",
    "phd_admission_incharge",
    "hod",
    "department_hod",
    "entrance_exam_dept_incharge",
    "certification_incharge",
    "supervisor",
    "entrance_incharge",
    "internal_examiner_1",
    "internal_examiner_2",
    "external_examiner_1",
    "external_examiner_2",
    "qec_scrutinizer",
    "department_scrutinizer",
    "scrutinizer",
    "committee",
    "internal_expert_1",
    "internal_expert_2",
    "external_expert_1",
    "external_expert_2",
    "hod_chairman"
}

def get_current_admin(credentials: HTTPAuthorizationCredentials = Depends(security_bearer)):
    """FastAPI dependency to verify JWT token and extract admin context."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = credentials.credentials
    payload = decode_access_token(token)
    role = payload.get("role") if payload else None
    if not payload or role not in VALID_ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin authorization required.",
        )
    return {
        "admin_id": payload.get("sub"),
        "email": payload.get("email"),
        "role": role,
        "department": payload.get("department")
    }


