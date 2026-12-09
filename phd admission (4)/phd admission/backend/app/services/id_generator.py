import re
from datetime import datetime
from pymongo import ReturnDocument
from app.database.connection import get_database

def generate_applicant_id(year: int = 2026, db_name: str = None) -> str:
    """
    Generates dynamic sequential Applicant ID using atomic increment inside applicants collection
    or finding the highest existing sequence.
    Format: PHD + YYYY + 4-digit sequence (e.g. PHD20260001, PHD20260022...)
    Continuous counter across all applicants.
    """
    db = get_database(db_name)
    max_seq = 0
    prefix = f"PHD{year}"
    cursor = db.applicants.find({"applicant_id": {"$regex": f"^{prefix}"}}, {"applicant_id": 1})
    for doc in cursor:
        aid = doc.get("applicant_id", "")
        m = re.match(r"^PHD\d{4}(\d+)$", aid)
        if m:
            max_seq = max(max_seq, int(m.group(1)))
    
    new_seq = max_seq + 1
    return f"{prefix}{new_seq:04d}"

def generate_department_permanent_id(department_code: str, gender: str, year: int = 2026, db_name: str = None) -> str:
    db = get_database(db_name)

    dept_code = department_code.strip().upper()

    if dept_code == "CIV":
        dept_code = "CE"
    elif dept_code == "CHEMISTRY":
        dept_code = "CHY"
    elif dept_code == "CHE":
        dept_code = "CHE"
    elif dept_code == "EI":
        dept_code = "EIE"

    gender_digit = "1" if str(gender).strip().lower() == "male" else "2"
    yy = str(year)[-2:]

    # Last 3 digits are the ONLY sequence.
    # Gender digit is ignored when finding the next sequence.
    pattern = rf"^{yy}{re.escape(dept_code)}[12](\d{{3}})$"

    max_seq = 0

    pipeline = [
        {"$unwind": "$applications"},
        {"$project": {
            "pid": "$applications.permanent_application_id",
            "aid": "$applications.application_id"
        }}
    ]

    for doc in db.applicants.aggregate(pipeline):
        for candidate in [doc.get("pid"), doc.get("aid")]:
            if candidate:
                m = re.match(pattern, str(candidate))
                if m:
                    max_seq = max(max_seq, int(m.group(1)))

    next_seq = max_seq + 1

    return f"{yy}{dept_code}{gender_digit}{next_seq:03d}"

def get_or_create_display_application_id(app_doc: dict, db=None) -> str:
    """
    Returns the appropriate ID to display for an application:
    - If permanent_application_id exists, return it.
    - Otherwise return temporary application_id (e.g. PHD20260001-CSE or PHD20260001).
    """
    if not app_doc:
        return ""
    if app_doc.get("permanent_application_id"):
        return app_doc["permanent_application_id"]
    return app_doc.get("application_id", "")
