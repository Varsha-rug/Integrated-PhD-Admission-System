import os
import sys
import time
import io
from fastapi.testclient import TestClient
from reportlab.platypus import SimpleDocTemplate, Paragraph
from reportlab.lib.styles import getSampleStyleSheet

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app

client = TestClient(app)

def create_sample_pdf(text: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf)
    styles = getSampleStyleSheet()
    doc.build([Paragraph(text, styles['Normal'])])
    val = buf.getvalue()
    buf.close()
    return val

def test_complete_end_to_end_flow():
    ts = int(time.time() * 1000)
    email_a = f"applicant_a_{ts}@gmail.com"
    email_b = f"applicant_b_{ts}@gmail.com"
    password = "Password123!"

    print("\n--- 1. REGISTER STUDENT A ---")
    res_reg_a = client.post("/api/auth/register", json={
        "name": f"Student Alpha {ts}",
        "email": email_a,
        "password": password,
        "confirm_password": password
    })
    assert res_reg_a.status_code == 200, res_reg_a.text
    data_a = res_reg_a.json()
    token_a = data_a["access_token"]
    appid_a = data_a["applicant_id"]
    assert appid_a.startswith("PHD2026"), f"Applicant ID must be PHD2026..., got {appid_a}"
    headers_a = {"Authorization": f"Bearer {token_a}"}
    print(f"Registered Student A: {appid_a} ({email_a})")

    # Profile A
    res_prof_a = client.post("/api/applicants/profile", json={
        "gender": "Male",
        "state_ut_os": "Puducherry",
        "category": "OBC",
        "mobile_number": "9876543210",
        "mode_of_study": "Full-Time",
        "fn_category": False,
        "ug_degree": "B.Tech",
        "ug_branch": "Computer Science and Engineering",
        "ug_college": "PTU",
        "ug_university": "PTU",
        "pg_degree": "M.Tech",
        "pg_branch": "Computer Science and Engineering",
        "pg_college": "PTU",
        "pg_university": "PTU"
    }, headers=headers_a)
    assert res_prof_a.status_code == 200, res_prof_a.text

    # Marks A
    res_marks_a = client.post("/api/applicants/academic-marks", json={
        "ug_mark_type": "PERCENTAGE",
        "ug_mark_value": 82.5,
        "pg_mark_type": "PERCENTAGE",
        "pg_mark_value": 85.0
    }, headers=headers_a)
    assert res_marks_a.status_code == 200, res_marks_a.text

    # Upload Doc A
    pdf_bytes_a = create_sample_pdf("Student A UG Certificate")
    res_up_a = client.post("/api/documents/upload", data={
        "application_id": f"{appid_a}-CSE",
        "document_type": "UG_CERTIFICATE"
    }, files={
        "file": ("student_a_ug.pdf", pdf_bytes_a, "application/pdf")
    }, headers=headers_a)
    assert res_up_a.status_code == 200, res_up_a.text
    doc_id_a = res_up_a.json().get("document_id")

    # Interested Depts A: CSE and CS
    res_dept_a = client.post("/api/applications/interested", json={
        "department_codes": ["CSE", "CS"]
    }, headers=headers_a)
    assert res_dept_a.status_code == 200, res_dept_a.text
    apps_a = client.get("/api/applications", headers=headers_a).json()
    assert len(apps_a) == 2, f"Expected 2 apps, got: {apps_a}"
    app_cse_a_id = next(a["application_id"] for a in apps_a if a["department_code"] == "CSE")
    app_cs_a_id = next(a["application_id"] for a in apps_a if a["department_code"] == "CS")

    print("\n--- 2. REGISTER STUDENT B ---")
    res_reg_b = client.post("/api/auth/register", json={
        "name": f"Student Beta {ts}",
        "email": email_b,
        "password": password,
        "confirm_password": password
    })
    assert res_reg_b.status_code == 200, res_reg_b.text
    data_b = res_reg_b.json()
    token_b = data_b["access_token"]
    appid_b = data_b["applicant_id"]
    assert appid_b.startswith("PHD2026")
    assert appid_b != appid_a, "Student A and B must have distinct Applicant IDs!"
    headers_b = {"Authorization": f"Bearer {token_b}"}
    print(f"Registered Student B: {appid_b} ({email_b})")

    # Profile B
    res_prof_b = client.post("/api/applicants/profile", json={
        "gender": "Female",
        "state_ut_os": "Tamil Nadu",
        "category": "SC",
        "mobile_number": "9123456789",
        "mode_of_study": "Part-Time",
        "fn_category": False,
        "ug_degree": "B.Sc",
        "ug_branch": "Physics",
        "ug_college": "Anna University",
        "ug_university": "Anna University",
        "pg_degree": "M.Sc",
        "pg_branch": "Physics",
        "pg_college": "Anna University",
        "pg_university": "Anna University"
    }, headers=headers_b)
    assert res_prof_b.status_code == 200, res_prof_b.text

    # Marks B
    res_marks_b = client.post("/api/applicants/academic-marks", json={
        "ug_mark_type": "PERCENTAGE",
        "ug_mark_value": 75.0,
        "pg_mark_type": "PERCENTAGE",
        "pg_mark_value": 78.0
    }, headers=headers_b)
    assert res_marks_b.status_code == 200, res_marks_b.text

    # Interested Depts B: PHY
    res_dept_b = client.post("/api/applications/interested", json={
        "department_codes": ["PHY"]
    }, headers=headers_b)
    assert res_dept_b.status_code == 200, res_dept_b.text
    apps_b = client.get("/api/applications", headers=headers_b).json()
    assert len(apps_b) == 1
    app_phy_b_id = apps_b[0]["application_id"]

    print("\n--- 3. VERIFY COMPLETE DATA ISOLATION ---")
    me_a = client.get("/api/applicants/me", headers=headers_a).json()
    me_b = client.get("/api/applicants/me", headers=headers_b).json()
    assert me_a["applicant_id"] == appid_a
    assert me_b["applicant_id"] == appid_b
    assert me_a["name"] != me_b["name"]
    assert me_a["email"] == email_a
    assert me_b["email"] == email_b
    assert me_a["academic_details"]["ug_branch"] == "Computer Science and Engineering"
    assert me_b["academic_details"]["ug_branch"] == "Physics"

    # Applications isolation
    get_apps_a = client.get("/api/applications", headers=headers_a).json()
    get_apps_b = client.get("/api/applications", headers=headers_b).json()
    assert len(get_apps_a) == 2
    assert len(get_apps_b) == 1
    assert all(a["applicant_id"] == appid_a for a in get_apps_a)
    assert all(b["applicant_id"] == appid_b for b in get_apps_b)

    # Document isolation: Student B cannot view Student A's document file
    if doc_id_a:
        res_view_forbidden = client.get(f"/api/documents/file/{doc_id_a}", headers=headers_b)
        assert res_view_forbidden.status_code in [403, 404], f"Data leak! Student B accessed Student A doc: {res_view_forbidden.status_code}"
        # Student A can view own document
        res_view_ok = client.get(f"/api/documents/file/{doc_id_a}", headers=headers_a)
        assert res_view_ok.status_code == 200
        assert res_view_ok.headers.get("content-type") == "application/pdf"
    print("Data isolation confirmed: Student A and B have completely isolated records!")

    print("\n--- 4. SCRUTINY COMMITTEE DECISIONS ---")
    # Admin login
    res_adm_login = client.post("/api/auth/admin-login", json={
        "username": "admin@ptuniv.edu.in",
        "password": "admin123"
    })
    assert res_adm_login.status_code == 200, res_adm_login.text
    adm_token = res_adm_login.json()["access_token"]
    headers_adm = {"Authorization": f"Bearer {adm_token}"}

    # Evaluate Student A: CSE -> ELIGIBLE, CS -> INELIGIBLE
    res_dec_cse = client.post("/api/admin/scrutiny/decision", json={
        "application_id": app_cse_a_id,
        "decision": "ELIGIBLE",
        "remarks": "Qualified in CSE"
    }, headers=headers_adm)
    assert res_dec_cse.status_code == 200, res_dec_cse.text

    res_dec_cs = client.post("/api/admin/scrutiny/decision", json={
        "application_id": app_cs_a_id,
        "decision": "INELIGIBLE",
        "remarks": "Non-relevant specialization"
    }, headers=headers_adm)
    assert res_dec_cs.status_code == 200, res_dec_cs.text

    # Student B: PHY -> PENDING REVIEW
    res_dec_phy = client.post("/api/admin/scrutiny/decision", json={
        "application_id": app_phy_b_id,
        "decision": "PENDING REVIEW",
        "remarks": "Under scrutiny evaluation"
    }, headers=headers_adm)
    assert res_dec_phy.status_code == 200, res_dec_phy.text

    print("\n--- 5. VERIFY STUDENT DASHBOARD ELIGIBILITY ---")
    apps_a_after = client.get("/api/applications", headers=headers_a).json()
    cse_app = next(a for a in apps_a_after if a["application_id"] == app_cse_a_id)
    cs_app = next(a for a in apps_a_after if a["application_id"] == app_cs_a_id)
    assert cse_app["scrutiny_status"] == "ELIGIBLE"
    assert cs_app["scrutiny_status"] == "INELIGIBLE"

    apps_b_after = client.get("/api/applications", headers=headers_b).json()
    assert apps_b_after[0]["scrutiny_status"] in ["PENDING", "PENDING REVIEW"]
    print("Eligibility reflected correctly in applicant dashboard!")

    print("\n--- 6. DEPARTMENT FEE PAYMENT (Rs. 2,000) ---")
    # CS is INELIGIBLE -> Payment MUST be blocked
    res_pay_cs = client.post("/api/payments/process", json={
        "application_id": app_cs_a_id,
        "payment_method": "UPI"
    }, headers=headers_a)
    assert res_pay_cs.status_code == 400, "Payment must be blocked for INELIGIBLE department!"
    print("Payment successfully blocked for INELIGIBLE department!")

    # Student B PHY is PENDING -> Payment MUST be blocked
    res_pay_phy = client.post("/api/payments/process", json={
        "application_id": app_phy_b_id,
        "payment_method": "UPI"
    }, headers=headers_b)
    assert res_pay_phy.status_code == 400, "Payment must be blocked for PENDING department!"
    print("Payment successfully blocked for PENDING department!")

    # CSE is ELIGIBLE -> Payment allowed
    res_pay_cse = client.post("/api/payments/process", json={
        "application_id": app_cse_a_id,
        "payment_method": "UPI"
    }, headers=headers_a)
    assert res_pay_cse.status_code == 200, res_pay_cse.text
    pay_cse_data = res_pay_cse.json()
    assert pay_cse_data["payment_status"] == "SUCCESSFUL"
    print(f"Department fee paid: Txn ID {pay_cse_data['transaction_id']}")

    # Download Department Receipt PDF
    res_dept_receipt = client.get(f"/api/receipts/{app_cse_a_id}", headers=headers_a)
    assert res_dept_receipt.status_code == 200
    assert res_dept_receipt.headers.get("content-type") == "application/pdf"
    assert len(res_dept_receipt.content) > 1000
    print("Department fee receipt generated and downloaded successfully!")

    print("\n--- 7. ENTRANCE EXAMINATION APPLICATION & FEE PAYMENT ---")
    # CS is INELIGIBLE -> Entrance Exam application must be BLOCKED
    res_ent_cs = client.post("/api/payments/entrance-exam", json={
        "application_id": app_cs_a_id,
        "payment_method": "UPI"
    }, headers=headers_a)
    assert res_ent_cs.status_code == 400
    print("Entrance exam correctly blocked for INELIGIBLE department!")

    # Student B PHY is unpaid/pending -> Entrance Exam must be BLOCKED
    res_ent_phy = client.post("/api/payments/entrance-exam", json={
        "application_id": app_phy_b_id,
        "payment_method": "UPI"
    }, headers=headers_b)
    assert res_ent_phy.status_code == 400
    print("Entrance exam correctly blocked for unpaid department!")

    # CSE is ELIGIBLE and PAID -> Entrance Exam payment ALLOWED
    res_ent_cse = client.post("/api/payments/entrance-exam", json={
        "application_id": app_cse_a_id,
        "payment_method": "UPI"
    }, headers=headers_a)
    assert res_ent_cse.status_code == 200, res_ent_cse.text
    ent_data = res_ent_cse.json()
    assert ent_data["payment_status"] == "SUCCESSFUL"
    assert ent_data["entrance_exam_applied"] is True
    ent_txnid = ent_data["transaction_id"]
    assert ent_txnid.startswith("ENT2026")
    print(f"Entrance exam fee paid: Txn ID {ent_txnid}")

    # Download Entrance Exam Fee Receipt PDF
    res_ent_receipt = client.get(f"/api/receipts/entrance-exam/{app_cse_a_id}", headers=headers_a)
    assert res_ent_receipt.status_code == 200, res_ent_receipt.text
    assert res_ent_receipt.headers.get("content-type") == "application/pdf"
    assert len(res_ent_receipt.content) > 1000
    print("Entrance examination fee receipt PDF generated and downloaded successfully!")

    # Verify status in Student A applications list
    apps_final_a = client.get("/api/applications", headers=headers_a).json()
    cse_final = next(a for a in apps_final_a if a["application_id"] == app_cse_a_id)
    assert cse_final["fee_status"] == "PAID"
    assert cse_final["entrance_exam_applied"] is True
    assert cse_final["entrance_transaction_id"] == ent_txnid
    assert cse_final["entrance_fee_status"] == "PAID"

    print("\n--- 8. DEPARTMENT-WISE ELIGIBLE LIST ---")
    # Admin publishes CSE list
    res_pub = client.post("/api/admin/publish-eligible-list", json={
        "department_code": "CSE",
        "publish": True
    }, headers=headers_adm)
    assert res_pub.status_code == 200

    # Public / Student eligible list for CSE
    res_elig_list = client.get("/api/departments/eligible-candidates?department_code=CSE").json()
    candidates = res_elig_list if isinstance(res_elig_list, list) else res_elig_list.get("eligible_candidates", [])
    cse_applicant_ids = [c["applicant_id"] for c in candidates]
    assert appid_a in cse_applicant_ids, "Student A must appear in CSE eligible list!"
    assert appid_b not in cse_applicant_ids, "Student B must NOT appear in CSE eligible list!"
    print(f"CSE published eligible candidates: {[c['scholar_name'] for c in candidates]}")

    print("\n=======================================================")
    print("ALL 14 SPECIFICATIONS VALIDATED & PASSING END-TO-END!")
    print("=======================================================")

if __name__ == "__main__":
    test_complete_end_to_end_flow()
