import os
import re
import sys
import time
import io
from datetime import datetime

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


def register_student(email, name):
    res = client.post("/api/auth/register", json={
        "name": name,
        "email": email,
        "password": "Password123!",
        "confirm_password": "Password123!"
    })
    assert res.status_code == 200, res.text
    data = res.json()
    return data["access_token"], data["applicant_id"]


def complete_profile(headers):
    res = client.post("/api/applicants/profile", json={
        "gender": "Male",
        "state_ut_os": "Puducherry",
        "category": "GE",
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
    }, headers=headers)
    assert res.status_code == 200, res.text
    res = client.post("/api/applicants/academic-marks", json={
        "ug_mark_type": "PERCENTAGE",
        "ug_mark_value": 82.0,
        "pg_mark_type": "PERCENTAGE",
        "pg_mark_value": 84.0
    }, headers=headers)
    assert res.status_code == 200, res.text


def as_list(res_json):
    return res_json if isinstance(res_json, list) else res_json.get("eligible_candidates", [])


def main():
    ts = int(time.time() * 1000)
    email1 = f"pubcheck_a_{ts}@gmail.com"
    email2 = f"pubcheck_b_{ts}@gmail.com"

    print("--- 1. REGISTER TWO STUDENTS ---")
    token1, appid1 = register_student(email1, f"PubCheck Alpha {ts}")
    token2, appid2 = register_student(email2, f"PubCheck Beta {ts}")
    h1 = {"Authorization": f"Bearer {token1}"}
    h2 = {"Authorization": f"Bearer {token2}"}
    complete_profile(h1)
    complete_profile(h2)
    print(f"Student 1: {appid1}, Student 2: {appid2}")

    print("\n--- 2. BOTH APPLY TO CSE ---")
    res = client.post("/api/applications/interested", json={"department_codes": ["CSE"]}, headers=h1)
    assert res.status_code == 200, res.text
    res = client.post("/api/applications/interested", json={"department_codes": ["CSE"]}, headers=h2)
    assert res.status_code == 200, res.text

    print("\n--- 3. ADMIN LOGIN ---")
    res = client.post("/api/auth/admin-login", json={"username": "admin@ptuniv.edu.in", "password": "admin123"})
    assert res.status_code == 200, res.text
    adm_token = res.json()["access_token"]
    h_adm = {"Authorization": f"Bearer {adm_token}"}
    print("Admin logged in OK")

    print("\n--- 4. SECURITY: ADMIN SCRUTINY/PUBLISH ENDPOINTS REQUIRE ADMIN AUTH ---")
    res = client.get("/api/admin/scrutiny")
    assert res.status_code in (401, 403), f"Expected 401/403 without token, got {res.status_code}"
    res = client.get("/api/admin/scrutiny", headers=h1)
    assert res.status_code in (401, 403), f"Expected 401/403 with STUDENT token, got {res.status_code}"
    res = client.get("/api/admin/eligible-candidates")
    assert res.status_code in (401, 403), f"Expected 401/403 without token, got {res.status_code}"
    res = client.post("/api/admin/publish-eligible-list", json={"department_code": "CSE", "publish": True})
    assert res.status_code in (401, 403), f"Anonymous must NOT publish, got {res.status_code}"
    res = client.post("/api/admin/publish-eligible-list", json={"department_code": "CSE", "publish": True}, headers=h1)
    assert res.status_code in (401, 403), f"Students must NOT publish, got {res.status_code}"
    print("All admin endpoints correctly blocked for non-admin users")

    print("\n--- 5. SCRUTINY DECISIONS (via admin dashboard API, actual DB) ---")
    res = client.get("/api/admin/scrutiny", headers=h_adm)
    assert res.status_code == 200, res.text
    scrutiny_rows = res.json()
    row1 = next(r for r in scrutiny_rows if r["applicant_id"] == appid1 and r["department_code"] == "CSE")
    row2 = next(r for r in scrutiny_rows if r["applicant_id"] == appid2 and r["department_code"] == "CSE")
    res = client.post("/api/admin/scrutiny/decision", json={
        "application_id": row1["application_id"],
        "decision": "ELIGIBLE",
        "remarks": "Meets all eligibility norms"
    }, headers=h_adm)
    assert res.status_code == 200, res.text
    print(f"{row1['application_id']} -> ELIGIBLE ; {row2['application_id']} -> remains PENDING")

    print("\n--- 6. ADMIN ELIGIBLE LIST BEFORE PUBLISH ---")
    res = client.get("/api/admin/eligible-candidates?department_code=CSE", headers=h_adm)
    assert res.status_code == 200, res.text
    admin_list = res.json()
    ids = [c["applicant_id"] for c in admin_list]
    assert appid1 in ids, "Student 1 (ELIGIBLE) must be in admin CSE list"
    assert appid2 not in ids, "Student 2 (PENDING) must NOT be in admin CSE list"
    assert all(c["status"] == "ELIGIBLE" for c in admin_list), "Only ELIGIBLE candidates allowed"
    print(f"Admin sees {len(admin_list)} ELIGIBLE candidate(s) for CSE (pre-publish)")

    print("\n--- 7. PUBLIC/STUDENT VIEW BEFORE PUBLISH (must be EMPTY) ---")
    res = client.post("/api/admin/publish-eligible-list", json={"department_code": "CSE", "publish": False}, headers=h_adm)
    assert res.status_code == 200, res.text
    res = client.get("/api/departments/eligible-candidates?department_code=CSE")
    assert res.status_code == 200, res.text
    pub_list = as_list(res.json())
    assert len(pub_list) == 0, f"Unpublished CSE list must be hidden from students, got {pub_list}"
    res = client.get("/api/applications/eligible-candidates?department_code=CSE")
    assert res.status_code == 200, res.text
    assert len(as_list(res.json())) == 0, "Second public endpoint must also hide unpublished lists"
    print("Unpublished CSE list correctly hidden from students on BOTH public endpoints")

    print("\n--- 8. PUBLISH CSE LIST (persisted in MongoDB) ---")
    res = client.post("/api/admin/publish-eligible-list", json={"department_code": "CSE", "publish": True}, headers=h_adm)
    assert res.status_code == 200, res.text
    res = client.get("/api/departments/eligible-candidates?department_code=CSE")
    assert res.status_code == 200, res.text
    pub_list = as_list(res.json())
    ids = [c["applicant_id"] for c in pub_list]
    assert appid1 in ids, "Student 1 must appear in PUBLISHED CSE list"
    assert appid2 not in ids, "Student 2 (PENDING) must NEVER appear in published CSE list"
    c1 = next(c for c in pub_list if c["applicant_id"] == appid1)
    yy = str(datetime.now().year)[-2:]
    assert re.match(rf'^{yy}CSE[12]\d{{3}}$', str(c1["application_id"])), (
        f"Dept application ID incorrect: {c1['application_id']}"
    )
    assert c1["status"] == "ELIGIBLE"
    assert c1["department_code"] == "CSE"
    assert c1["is_published"] is True
    print(f"Published CSE list: {[(c['applicant_id'], c['application_id'], c['status']) for c in pub_list]}")

    print("\n--- 8b. ADMIN DEPARTMENT PDF (existing pdf_service, query token + bearer) ---")
    res = client.get("/api/admin/eligible-candidates/pdf?department_code=CSE", headers=h_adm)
    assert res.status_code == 200, res.text
    assert "application/pdf" in (res.headers.get("content-type") or "")
    assert res.content[:4] == b"%PDF"
    assert len(res.content) > 500
    res = client.get(f"/api/admin/eligible-candidates/pdf?department_code=CSE&token={adm_token}")
    assert res.status_code == 200, res.text
    assert res.content[:4] == b"%PDF"
    res = client.get(f"/api/admin/eligible-candidates/pdf?department_code=CSE&token={token1}")
    assert res.status_code in (401, 403), f"Students must not download admin PDF, got {res.status_code}"
    res = client.get("/api/admin/eligible-candidates/pdf?department_code=CSE")
    assert res.status_code in (401, 403), f"Anonymous must not download admin PDF, got {res.status_code}"
    print("Admin eligible-candidates PDF downloads via Bearer and ?token=")

    print("\n--- 8c. BOTH ELIGIBLE CANDIDATES APPEAR ON PUBLISHED LIST ---")
    res = client.post("/api/admin/scrutiny/decision", json={
        "application_id": row2["application_id"],
        "decision": "ELIGIBLE",
        "remarks": "Meets all eligibility norms"
    }, headers=h_adm)
    assert res.status_code == 200, res.text
    res = client.get("/api/departments/eligible-candidates?department_code=CSE", headers=h1)
    pub_both = as_list(res.json())
    both_ids = [c["applicant_id"] for c in pub_both]
    assert appid1 in both_ids and appid2 in both_ids, (
        f"Published CSE list must contain ALL finally-eligible candidates, got {both_ids}"
    )
    res = client.get("/api/applications/eligible-candidates?department_code=CSE", headers=h2)
    pub_both2 = as_list(res.json())
    both_ids2 = [c["applicant_id"] for c in pub_both2]
    assert appid1 in both_ids2 and appid2 in both_ids2, (
        "Student 2 must also see every published eligible candidate, not only themselves"
    )
    print(f"Both students see full published CSE list: {both_ids2}")

    print("\n--- 9. PUBLICATION PERSISTS (fresh fetch = refresh simulation) ---")
    res = client.get("/api/departments/eligible-candidates?department_code=CSE")
    persist_ids = [c["applicant_id"] for c in as_list(res.json())]
    assert appid1 in persist_ids and appid2 in persist_ids, "Published list must persist across refreshes"
    res = client.get("/api/departments/published-departments")
    assert "CSE" in res.json(), "CSE must be listed in published departments"
    print("Publication persisted and listed in /published-departments")

    print("\n--- 10. UNPUBLISH CSE ---")
    res = client.post("/api/admin/publish-eligible-list", json={"department_code": "CSE", "publish": False}, headers=h_adm)
    assert res.status_code == 200, res.text
    res = client.get("/api/departments/eligible-candidates?department_code=CSE")
    assert len(as_list(res.json())) == 0, "After unpublish, students must not see the list"
    res = client.get("/api/admin/eligible-candidates?department_code=CSE", headers=h_adm)
    assert appid1 in [c["applicant_id"] for c in res.json()], "Admin still sees eligible candidates after unpublish"
    print("Unpublish works; admin still retains full view")

    print("\n--- 11. NO DUPLICATE PUBLICATION RECORDS ---")
    from app.database.connection import get_database
    db = get_database()
    cnt = db.department_publications.count_documents({"department_code": "CSE"})
    assert cnt == 1, f"Expected exactly 1 publication record for CSE, found {cnt}"
    print(f"department_publications for CSE: {cnt} record (upsert used, no duplicates)")

    print("\n--- 12. DATA ISOLATION: STUDENT 2 SEES ONLY OWN DATA ---")
    res = client.get("/api/applications", headers=h2)
    apps2 = res.json()
    assert all(a["applicant_id"] == appid2 for a in apps2), "Student 2 must only see own applications"
    print("Applicant data isolation intact")

    print("\n==============================================")
    print("PUBLISH ELIGIBLE LIST WORKFLOW: ALL CHECKS PASSED")
    print("==============================================")


if __name__ == "__main__":
    main()
