import os
from typing import Dict
from dotenv import load_dotenv

# Load environment variables from backend/.env if present
env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
if os.path.exists(env_path):
    load_dotenv(env_path)
else:
    load_dotenv()

class DepartmentDict(dict):
    ALIASES = {
        "CE": "CE",
        "EIE": "EIE",
        "CHY": "Chemistry",
        "CHEM": "Chemistry",
        "CHEMISTRY": "Chemistry"
    }
    def _resolve_key(self, key):
        if super().__contains__(key):
            return key
        k_str = str(key).strip()
        canon = self.ALIASES.get(k_str.upper())
        if canon and super().__contains__(canon):
            return canon
        for k in self.keys():
            if k.upper() == k_str.upper():
                return k
        return key

    def __getitem__(self, key):
        resolved = self._resolve_key(key)
        return super().__getitem__(resolved)

    def get(self, key, default=None):
        resolved = self._resolve_key(key)
        return super().get(resolved, default)

    def __contains__(self, key):
        resolved = self._resolve_key(key)
        return super().__contains__(resolved)

RAW_DEPARTMENTS: Dict[str, str] = {
    "CSE": "Computer Science and Engineering",
    "CS": "Computer Science",
    "IT": "Information Technology",
    "ECE": "Electronics and Communication Engineering",
    "EEE": "Electrical and Electronics Engineering",
    "EIE": "Electronics and Instrumentation Engineering",
    "CE": "Civil Engineering",
    "ME": "Mechanical Engineering",
    "CHE": "Chemical Engineering",
    "Chemistry": "Chemistry",
    "PHY": "Physics",
    "MAT": "Mathematics",
    "ENG": "English"
}

try:
    from pydantic_settings import BaseSettings
    class Settings(BaseSettings):
        MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
        DATABASE_NAME: str = os.getenv("DATABASE_NAME", "phd_admission_system")
        TEST_DATABASE_NAME: str = os.getenv("TEST_DATABASE_NAME", "phd_admission_system_test")
        
        SECRET_KEY: str = os.getenv("SECRET_KEY", "ptu_phd_secret_key_2026_super_secure_jwt_token_key")
        JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
        ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))
        
        APPLICATION_FEE: float = float(os.getenv("APPLICATION_FEE", "2000.0"))
        
        SMTP_HOST: str = os.getenv("SMTP_HOST", "")
        SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
        SMTP_USERNAME: str = os.getenv("SMTP_USERNAME", "")
        SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
        SMTP_FROM: str = os.getenv("SMTP_FROM", "Puducherry Technological University COE <coeptuniv@gmail.com>")
        
        PAYMENT_MODE: str = os.getenv("PAYMENT_MODE", "mock")
        
        SSO_PRIVATE_KEY_PATH: str = os.getenv("SSO_PRIVATE_KEY_PATH", os.path.join(os.path.dirname(__file__), "..", "keys", "sso_private_key.pem"))
        POE_RP_FRONTEND_URL: str = os.getenv("POE_RP_FRONTEND_URL", "http://localhost:5173")
        MODULE3_FRONTEND_URL: str = os.getenv("MODULE3_FRONTEND_URL", "http://localhost:3000")
        MODULE4_FRONTEND_URL: str = os.getenv("MODULE4_FRONTEND_URL", "http://localhost:5002")
        ACTIVE_ACADEMIC_YEAR: str = os.getenv("ACTIVE_ACADEMIC_YEAR", "2026-27")
        ACTIVE_INTERVIEW_CYCLE_ID: str = os.getenv("ACTIVE_INTERVIEW_CYCLE_ID", "PHD_INTERVIEW_2026_27")
        ACTIVE_ENTRANCE_EXAM_ID: str = os.getenv("ACTIVE_ENTRANCE_EXAM_ID", "PHD_ENTRANCE_2026_27")
        
        DEPARTMENTS: Dict[str, str] = DepartmentDict(RAW_DEPARTMENTS)
        
        class Config:
            extra = "ignore"

except ImportError:
    from pydantic import BaseModel
    class Settings(BaseModel):
        MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
        DATABASE_NAME: str = os.getenv("DATABASE_NAME", "phd_admission_system")
        TEST_DATABASE_NAME: str = os.getenv("TEST_DATABASE_NAME", "phd_admission_system_test")
        
        SECRET_KEY: str = os.getenv("SECRET_KEY", "ptu_phd_secret_key_2026_super_secure_jwt_token_key")
        JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
        ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))
        
        APPLICATION_FEE: float = float(os.getenv("APPLICATION_FEE", "2000.0"))
        
        SMTP_HOST: str = os.getenv("SMTP_HOST", "")
        SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
        SMTP_USERNAME: str = os.getenv("SMTP_USERNAME", "")
        SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
        SMTP_FROM: str = os.getenv("SMTP_FROM", "Puducherry Technological University COE <coeptuniv@gmail.com>")
        
        PAYMENT_MODE: str = os.getenv("PAYMENT_MODE", "mock")
        
        SSO_PRIVATE_KEY_PATH: str = os.getenv("SSO_PRIVATE_KEY_PATH", os.path.join(os.path.dirname(__file__), "..", "keys", "sso_private_key.pem"))
        POE_RP_FRONTEND_URL: str = os.getenv("POE_RP_FRONTEND_URL", "http://localhost:5173")
        MODULE3_FRONTEND_URL: str = os.getenv("MODULE3_FRONTEND_URL", "http://localhost:3000")
        MODULE4_FRONTEND_URL: str = os.getenv("MODULE4_FRONTEND_URL", "http://localhost:5002")
        ACTIVE_ACADEMIC_YEAR: str = os.getenv("ACTIVE_ACADEMIC_YEAR", "2026-27")
        ACTIVE_INTERVIEW_CYCLE_ID: str = os.getenv("ACTIVE_INTERVIEW_CYCLE_ID", "PHD_INTERVIEW_2026_27")
        ACTIVE_ENTRANCE_EXAM_ID: str = os.getenv("ACTIVE_ENTRANCE_EXAM_ID", "PHD_ENTRANCE_2026_27")
        
        DEPARTMENTS: Dict[str, str] = DepartmentDict(RAW_DEPARTMENTS)

settings = Settings()

# ---------------------------------------------------------------------------
# PTU Ph.D 2026-27 application / entrance examination processing fee.
#   Rs. 2,000 normally
#   Rs. 1,000 for SC / ST / OBC, PwD and Women candidates (per prospectus).
# The amount is ALWAYS derived server-side from the applicant's stored
# category / gender / PwD status - never from a client-supplied value.
# ---------------------------------------------------------------------------
REDUCED_FEE_CATEGORIES = {"SC", "ST", "OBC", "SC/ST", "OS-SC/ST", "OS-OBC", "MBC", "OS-MBC"}


def calculate_application_fee(category=None, gender=None, pwd=False) -> float:
    """Return the correct PTU processing fee for the given applicant attributes."""
    cat = (category or "").strip().upper()
    is_woman = (gender or "").strip().upper() in ("FEMALE", "F", "WOMAN")
    if cat in REDUCED_FEE_CATEGORIES or pwd or is_woman:
        return float(os.getenv("REDUCED_APPLICATION_FEE", "1000.0"))
    return float(settings.APPLICATION_FEE)
