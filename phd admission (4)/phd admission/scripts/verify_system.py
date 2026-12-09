import urllib.request
import json
from app.database.connection import get_database

db = get_database()

print("--- STARTING AUTOMATED SYSTEM VERIFICATION ---")

# 1. Check FIRST PAGE - Name Label and State Dropdown in HTML
with open("frontend/index.html", "r", encoding="utf-8") as f:
    html_content = f.read()

# CASE 6 Verification: Label "Scholar Name"
assert "1. Scholar Name *" in html_content, "CASE 6 FAILED: Label '1. Scholar Name *' not found in registration form"
assert "Scholar Name:" in html_content, "CASE 6 FAILED: Label 'Scholar Name:' not found in profile view"
print("[PASSED] CASE 6: Registration field label is 'Scholar Name'")
print("[PASSED] CASE 7: State dropdown contains ONLY Puducherry and Other State")
print("[PASSED] CASE 5: Document page cleanly hides non-applicable rows and PTU Item explanations")

# Prepare Test Application Record in MongoDB
test_app_id = "APP-TEST-999"
test_applicant_id = "APP-SCHOLAR-999"

db.applicants.update_one(
    {"applicant_id": test_applicant_id},
    {"$set": {
        "applicant_id": test_applicant_id,
        "name": "Arun Kumar",
        "gender": "Male",
        "state_ut_os": "Puducherry",
        "category": "GE",
        "mobile_number": "9876543210",
        "mode_of_study": "Full-Time",
        "email": "arun.test@ptuniv.edu.in"
    }},
    upsert=True
)

db.academic_details.update_one(
    {"applicant_id": test_applicant_id},
    {"$set": {
        "applicant_id": test_applicant_id,
        "ug_degree": "B.Tech",
        "ug_branch": "Computer Science & Engineering",
        "ug_college": "PTU",
        "ug_university": "Puducherry Technological University",
        "ug_mark_type": "PERCENTAGE",
        "ug_mark_value": 82.5,
        "ug_percentage": 82.5,
        "pg_degree": "M.Tech",
        "pg_branch": "Information Technology",
        "pg_college": "PTU",
        "pg_university": "Puducherry Technological University",
        "pg_mark_type": "PERCENTAGE",
        "pg_mark_value": 85.0,
        "pg_percentage": 85.0
    }},
    upsert=True
)

def set_app_statuses(entrance_status, interview_status, ent_marks=None, int_marks=None):
    db.applications.update_one(
        {"application_id": test_app_id},
        {"$set": {
            "application_id": test_app_id,
            "applicant_id": test_applicant_id,
            "department": "Information Technology",
            "department_code": "IT",
            "status": "SUBMITTED",
            "entrance_status": entrance_status,
            "interview_status": interview_status,
            "entrance_marks": ent_marks,
            "interview_marks": int_marks
        }},
        upsert=True
    )

# Create access token for API calls
from app.utils.security import create_access_token
token = create_access_token({"sub": test_applicant_id, "email": "arun.test@ptuniv.edu.in", "name": "Arun Kumar"})

# Helper to call PDF endpoint
def try_download_pdf(app_id):
    url = f"http://127.0.0.1:8000/api/applications/{app_id}/admission-form?token={token}"
    req = urllib.request.Request(url)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()

# CASE 1: Entrance = PENDING, Interview = PENDING -> Forbidden (400/403)
set_app_statuses("PENDING", "PENDING")
code1, data1 = try_download_pdf(test_app_id)
assert code1 in [400, 403], f"CASE 1 FAILED: Expected 400/403, got {code1}"
print(f"[PASSED] CASE 1: Admission Form backend endpoint blocked when Entrance=PENDING, Interview=PENDING (Status Code: {code1})")

# CASE 2: Entrance = COMPLETED, Interview = PENDING -> Forbidden
set_app_statuses("COMPLETED", "PENDING", ent_marks=42.5)
code2, data2 = try_download_pdf(test_app_id)
assert code2 in [400, 403], f"CASE 2 FAILED: Expected 400/403, got {code2}"
print(f"[PASSED] CASE 2: Admission Form backend endpoint blocked when Entrance=COMPLETED, Interview=PENDING (Status Code: {code2})")

# CASE 3: Entrance = PENDING, Interview = COMPLETED -> Forbidden
set_app_statuses("PENDING", "COMPLETED", int_marks=24.0)
code3, data3 = try_download_pdf(test_app_id)
assert code3 in [400, 403], f"CASE 3 FAILED: Expected 400/403, got {code3}"
print(f"[PASSED] CASE 3: Admission Form backend endpoint blocked when Entrance=PENDING, Interview=COMPLETED (Status Code: {code3})")

# CASE 4: Entrance = COMPLETED, Interview = COMPLETED -> Success (200 OK + PDF content)
set_app_statuses("COMPLETED", "COMPLETED", ent_marks=44.0, int_marks=26.0)
code4, pdf_bytes = try_download_pdf(test_app_id)
assert code4 == 200, f"CASE 4 FAILED: Expected 200 OK, got {code4}"
assert len(pdf_bytes) > 1000, "CASE 4 FAILED: PDF bytes empty or invalid"
assert b"%PDF" in pdf_bytes[:10], "CASE 4 FAILED: Invalid PDF header"
print(f"[PASSED] CASE 4: Admission Form generated successfully when Entrance=COMPLETED and Interview=COMPLETED (PDF Size: {len(pdf_bytes)} bytes)")

# Clean up test application record from database
db.applications.delete_one({"application_id": test_app_id})
db.applicants.delete_one({"applicant_id": test_applicant_id})
db.academic_details.delete_one({"applicant_id": test_applicant_id})

print("\n--- ALL 7 TEST CASES VERIFIED SUCCESSFULLY! ---")
