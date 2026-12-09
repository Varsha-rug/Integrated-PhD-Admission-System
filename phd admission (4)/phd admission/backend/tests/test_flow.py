import os
import sys
import io
from fastapi.testclient import TestClient
from reportlab.platypus import SimpleDocTemplate, Paragraph
from reportlab.lib.styles import getSampleStyleSheet

# Ensure app package is importable
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.config import settings

# Force tests to use isolated test database name
settings.DATABASE_NAME = settings.TEST_DATABASE_NAME

from app.main import app
from app.database.connection import get_database

client = TestClient(app)

def create_sample_pdf_bytes(text_content: str) -> bytes:
    """Generates valid binary PDF containing text_content using ReportLab."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer)
    styles = getSampleStyleSheet()
    story = [Paragraph(text_content, styles['Normal'])]
    doc.build(story)
    val = buffer.getvalue()
    buffer.close()
    return val

def cleanup_test_db():
    """Wipes only the test database before test execution, never production!"""
    db = get_database(settings.TEST_DATABASE_NAME)
    db.applicants.delete_many({})
    db.academic_details.delete_many({})
    db.applications.delete_many({})
    db.documents.delete_many({})
    db.payments.delete_many({})
    db.counters.delete_many({})

def test_full_phd_admission_workflow():
    cleanup_test_db()

    # 1. Register Applicant A (Male, UG IT, PG CSE)
    reg_payload_a = {
        "name": "Test Student Male",
        "gender": "Male",
        "state_ut_os": "Puducherry",
        "ug_degree": "B.Tech",
        "ug_branch": "Information Technology",
        "ug_college": "PTU",
        "ug_university": "PTU",
        "pg_degree": "M.Tech",
        "pg_branch": "Computer Science",
        "pg_college": "PTU",
        "pg_university": "PTU",
        "email": "student.male@gmail.com",
        "password": "password123",
        "confirm_password": "password123"
    }
    
    res_a = client.post("/api/auth/register", json=reg_payload_a)
    assert res_a.status_code == 200, res_a.text
    token_a = res_a.json()["access_token"]
    applicant_id_a = res_a.json()["applicant_id"]
    assert applicant_id_a.startswith("APP-")
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # 2. First Department Application for Applicant A (IT)
    res_app_it = client.post("/api/applications", json={"department_code": "IT"}, headers=headers_a)
    assert res_app_it.status_code == 200, res_app_it.text
    app_it_id = res_app_it.json()["application_id"]
    assert app_it_id == "26IT1001", f"Expected 26IT1001, got {app_it_id}"
    assert res_app_it.json()["applicant_id"] == applicant_id_a

    # 3. Second Department Application for Applicant A (CSE)
    res_app_cse = client.post("/api/applications", json={"department_code": "CSE"}, headers=headers_a)
    assert res_app_cse.status_code == 200, res_app_cse.text
    app_cse_id = res_app_cse.json()["application_id"]
    assert app_cse_id == "26CSE1001", f"Expected 26CSE1001, got {app_cse_id}"
    assert res_app_cse.json()["applicant_id"] == applicant_id_a  # Same applicant account!

    # 4. Prevent Duplicate Department Application (IT again)
    res_dup = client.post("/api/applications", json={"department_code": "IT"}, headers=headers_a)
    assert res_dup.status_code == 400
    assert "already applied" in res_dup.json()["detail"].lower()

    # 5. Register Applicant B (Female)
    reg_payload_b = {
        "name": "Test Student Female",
        "gender": "Female",
        "state_ut_os": "Tamil Nadu",
        "ug_degree": "B.Tech",
        "ug_branch": "IT",
        "ug_college": "Anna University",
        "ug_university": "Anna University",
        "pg_degree": "M.Tech",
        "pg_branch": "IT",
        "pg_college": "Anna University",
        "pg_university": "Anna University",
        "email": "student.female@gmail.com",
        "password": "password123",
        "confirm_password": "password123"
    }
    res_b = client.post("/api/auth/register", json=reg_payload_b)
    headers_b = {"Authorization": f"Bearer {res_b.json()['access_token']}"}

    # Female Applicant B applies to IT -> Expected ID: 26IT2002 (Gender 2, Sequence 002)
    res_b_it = client.post("/api/applications", json={"department_code": "IT"}, headers=headers_b)
    assert res_b_it.status_code == 200
    assert res_b_it.json()["application_id"] == "26IT2002"

    # 6. Register Applicant C (Male) -> Applies to IT -> Expected ID: 26IT1003 (Gender 1, Sequence 003)
    reg_payload_c = {
        "name": "Test Student Male 2",
        "gender": "Male",
        "state_ut_os": "Kerala",
        "ug_degree": "B.Sc",
        "ug_branch": "Physics",
        "ug_college": "CU",
        "ug_university": "CU",
        "pg_degree": "M.Sc",
        "pg_branch": "Physics",
        "pg_college": "CU",
        "pg_university": "CU",
        "email": "student.male2@gmail.com",
        "password": "password123",
        "confirm_password": "password123"
    }
    res_c = client.post("/api/auth/register", json=reg_payload_c)
    headers_c = {"Authorization": f"Bearer {res_c.json()['access_token']}"}

    res_c_it = client.post("/api/applications", json={"department_code": "IT"}, headers=headers_c)
    assert res_c_it.status_code == 200
    assert res_c_it.json()["application_id"] == "26IT1003"

    # Applicant C applies to Physics -> Expected ID: 26PHY1001 (Independent Physics counter)
    res_c_phy = client.post("/api/applications", json={"department_code": "PHY"}, headers=headers_c)
    assert res_c_phy.status_code == 200
    assert res_c_phy.json()["application_id"] == "26PHY1001"

    # 7. Document Upload & Level 1/2 Verification Test for Application 26IT1001
    sample_pdf_bytes = create_sample_pdf_bytes("UG Degree Certificate Passed successfully with no arrears.")
    files_ug = {"file": ("ug_cert.pdf", sample_pdf_bytes, "application/pdf")}
    data_ug = {"application_id": app_it_id, "document_type": "UG_CERTIFICATE"}
    res_doc_ug = client.post("/api/documents/upload", data=data_ug, files=files_ug, headers=headers_a)
    assert res_doc_ug.status_code == 200
    assert res_doc_ug.json()["verification_status"] == "VERIFIED"

    files_pg = {"file": ("pg_cert.pdf", sample_pdf_bytes, "application/pdf")}
    data_pg = {"application_id": app_it_id, "document_type": "PG_DEGREE_CERTIFICATE"}
    res_doc_pg = client.post("/api/documents/upload", data=data_pg, files=files_pg, headers=headers_a)
    assert res_doc_pg.status_code == 200
    assert res_doc_pg.json()["verification_status"] == "VERIFIED"
    assert res_doc_pg.json()["application_status"] == "ELIGIBLE"

    # 7B. Dynamic Checklist Verification
    res_checklist = client.get(f"/api/documents/checklist/{app_it_id}", headers=headers_a)
    checklist_json = res_checklist.json()
    checklist_items = checklist_json.get("checklist") if isinstance(checklist_json, dict) else checklist_json
    assert len(checklist_items) >= 2
    doc_types = [item["document_type"] for item in checklist_items]
    assert "UG_CERTIFICATE" in doc_types
    assert "PG_DEGREE_CERTIFICATE" in doc_types

    # 8. Academic Marks Standardization Test for Applicant A
    marks_payload = {
        "ug_mark_type": "CGPA",
        "ug_mark_value": 8.50,
        "pg_mark_type": "PERCENTAGE",
        "pg_mark_value": 82.50
    }
    res_marks = client.post("/api/applicants/academic-marks", json=marks_payload, headers=headers_a)
    res_data = res_marks.json()
    marks_data = res_data.get("academic_details", res_data)
    assert marks_data["ug_mark_type"] == "CGPA"
    assert marks_data["ug_mark_value"] == 8.50
    assert marks_data["ug_percentage"] == 80.75  # 8.5 * 9.5 = 80.75
    assert marks_data["pg_mark_type"] == "PERCENTAGE"
    assert marks_data["pg_mark_value"] == 82.50
    assert marks_data["pg_percentage"] == 82.50

    # 9. Mock Payment Processing
    pay_payload = {"application_id": app_it_id, "payment_method": "UPI"}
    res_pay = client.post("/api/payments/process", json=pay_payload, headers=headers_a)
    assert res_pay.status_code == 200
    assert res_pay.json()["payment_status"] == "SUCCESSFUL"
    assert res_pay.json()["amount"] == settings.APPLICATION_FEE

    # 10. Payment Receipt PDF Generation
    res_receipt = client.get(f"/api/receipts/{app_it_id}", headers=headers_a)
    assert res_receipt.status_code == 200
    assert res_receipt.headers["content-type"] == "application/pdf"
    assert len(res_receipt.content) > 100

    # 11. Official PTU Ph.D Admission Form PDF Generation
    res_adm_pdf = client.get(f"/api/applications/{app_it_id}/admission-form", headers=headers_a)
    assert res_adm_pdf.status_code == 200
    assert res_adm_pdf.headers["content-type"] == "application/pdf"
    assert len(res_adm_pdf.content) > 1000

    # 12. Entrance Examination & Interview Summary Endpoint
    res_summary = client.get(f"/api/applications/{app_it_id}/entrance-interview", headers=headers_a)
    assert res_summary.status_code == 200
    summary_data = res_summary.json()
    assert summary_data["application_id"] == app_it_id
    assert "entrance_status" in summary_data
    assert "interview_status" in summary_data

