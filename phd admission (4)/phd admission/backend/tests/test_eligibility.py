import os
import sys
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.config import settings
settings.DATABASE_NAME = settings.TEST_DATABASE_NAME

from app.main import app
from app.database.connection import get_database
from app.services.eligibility_service import is_department_eligible, get_applicant_department_eligibility

client = TestClient(app)

def cleanup_test_db():
    db = get_database(settings.TEST_DATABASE_NAME)
    db.applicants.delete_many({})
    db.academic_details.delete_many({})
    db.applications.delete_many({})
    db.counters.delete_many({})

def register_user(email: str, ug_degree: str, ug_branch: str, pg_degree: str, pg_branch: str):
    # Step 1: Registration now only captures Name / Email / Password / Confirm Password.
    reg_payload = {
        "name": f"Test Applicant {email}",
        "email": email,
        "password": "password123",
        "confirm_password": "password123"
    }
    res = client.post("/api/auth/register", json=reg_payload)
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    h = {"Authorization": f"Bearer {token}"}

    # Step 2: Academic + personal details are saved separately via the profile form.
    profile_payload = {
        "gender": "Male",
        "state_ut_os": "Puducherry",
        "category": "General",
        "ug_degree": ug_degree,
        "ug_branch": ug_branch,
        "ug_college": "Test College",
        "ug_university": "Test University",
        "pg_degree": pg_degree,
        "pg_branch": pg_branch,
        "pg_college": "Test PG College",
        "pg_university": "Test PG University"
    }
    res = client.put("/api/applicants/profile", json=profile_payload, headers=h)
    assert res.status_code == 200, res.text

    # Step 3: Marks are saved via the academic-marks endpoint.
    marks_payload = {
        "ug_mark_type": "PERCENTAGE", "ug_mark_value": 75.0,
        "pg_mark_type": "PERCENTAGE", "pg_mark_value": 72.0
    }
    res = client.post("/api/applicants/academic-marks", json=marks_payload, headers=h)
    assert res.status_code == 200, res.text
    return token


def test_eligibility_scenarios():
    cleanup_test_db()

    # Case 1: IT UG + CSE PG -> Eligible for CSE and IT
    print("Running Case 1: IT UG + CSE PG...")
    token1 = register_user("case1@gmail.com", "B.Tech", "Information Technology", "M.Tech", "Computer Science and Engineering")
    res1 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token1}"})
    assert res1.status_code == 200
    eligible_codes_1 = [d["code"] for d in res1.json()["eligible"]]
    assert "CSE" in eligible_codes_1, f"Expected CSE in {eligible_codes_1}"
    assert "IT" in eligible_codes_1, f"Expected IT in {eligible_codes_1}"

    # Case 2: CSE UG + CSE PG -> Eligible for CSE and IT
    print("Running Case 2: CSE UG + CSE PG...")
    token2 = register_user("case2@gmail.com", "B.Tech", "Computer Science and Engineering", "M.Tech", "Computer Science and Engineering")
    res2 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token2}"})
    eligible_codes_2 = [d["code"] for d in res2.json()["eligible"]]
    assert "CSE" in eligible_codes_2
    assert "IT" in eligible_codes_2

    # Case 3: ECE UG + ECE PG -> Eligible for ECE
    print("Running Case 3: ECE UG + ECE PG...")
    token3 = register_user("case3@gmail.com", "B.Tech", "Electronics and Communication Engineering", "M.Tech", "Communication Systems")
    res3 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token3}"})
    eligible_codes_3 = [d["code"] for d in res3.json()["eligible"]]
    assert "ECE" in eligible_codes_3, f"Expected ECE in {eligible_codes_3}"

    # Case 4: Mechanical UG + Mechatronics PG -> Eligible for ME
    print("Running Case 4: Mechanical UG + Mechatronics PG...")
    token4 = register_user("case4@gmail.com", "B.Tech", "Mechanical Engineering", "M.Tech", "Mechatronics")
    res4 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token4}"})
    eligible_codes_4 = [d["code"] for d in res4.json()["eligible"]]
    assert "ME" in eligible_codes_4

    # Case 5: BCA UG + MCA PG -> Eligible for CS (and NOT CSE/Engineering)
    print("Running Case 5: BCA UG + MCA PG...")
    token5 = register_user("case5@gmail.com", "BCA", "Computer Applications", "MCA", "Computer Applications")
    res5 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token5}"})
    eligible_codes_5 = [d["code"] for d in res5.json()["eligible"]]
    assert "CS" in eligible_codes_5, f"Expected CS in {eligible_codes_5}"
    assert "CSE" not in eligible_codes_5, f"BCA+MCA should NOT be eligible for CSE B.Tech route"

    # Case 6: Civil UG + Structural Engineering PG -> Eligible for CIV
    print("Running Case 6: Civil UG + Structural PG...")
    token6 = register_user("case6@gmail.com", "B.Tech", "Civil Engineering", "M.Tech", "Structural Engineering")
    res6 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token6}"})
    eligible_codes_6 = [d["code"] for d in res6.json()["eligible"]]
    assert "CIV" in eligible_codes_6 or "CE" in eligible_codes_6

    # Case 7: Chemical UG + Chemical Engineering PG -> Eligible for CHE
    print("Running Case 7: Chemical UG + Chemical PG...")
    token7 = register_user("case7@gmail.com", "B.Tech", "Chemical Engineering", "M.Tech", "Chemical Engineering")
    res7 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token7}"})
    eligible_codes_7 = [d["code"] for d in res7.json()["eligible"]]
    assert "CHE" in eligible_codes_7

    # Case 8: EIE UG + Instrumentation PG -> Eligible for EI / EIE
    print("Running Case 8: EIE UG + Instrumentation PG...")
    token8 = register_user("case8@gmail.com", "B.Tech", "Electronics and Instrumentation", "M.Tech", "Instrumentation and Control")
    res8 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token8}"})
    eligible_codes_8 = [d["code"] for d in res8.json()["eligible"]]
    assert "EI" in eligible_codes_8 or "EIE" in eligible_codes_8

    # Case 9: Non-matching UG/PG combination (e.g. B.A. History + M.A. History) -> NOT ELIGIBLE for Engineering/CS
    print("Running Case 9: Non-matching degree...")
    token9 = register_user("case9@gmail.com", "B.A.", "History", "M.A.", "History")
    res9 = client.get("/api/departments/eligible", headers={"Authorization": f"Bearer {token9}"})
    eligible_codes_9 = [d["code"] for d in res9.json()["eligible"]]
    assert "CSE" not in eligible_codes_9
    assert "CIV" not in eligible_codes_9
    assert "ME" not in eligible_codes_9

    # Case 10: Attempt to directly submit an ineligible department application via API
    print("Running Case 10: Direct API submission for ineligible department...")
    res_ineligible_app = client.post(
        "/api/applications",
        json={"department_code": "CIV"},
        headers={"Authorization": f"Bearer {token1}"} # User 1 is IT + CSE, ineligible for CIV
    )
    assert res_ineligible_app.status_code == 400
    assert "not eligible to apply" in res_ineligible_app.json()["detail"].lower()

    # Verify that eligible application succeeds
    res_eligible_app = client.post(
        "/api/applications",
        json={"department_code": "CSE"},
        headers={"Authorization": f"Bearer {token1}"}
    )
    assert res_eligible_app.status_code == 200
    assert res_eligible_app.json()["department_code"] == "CSE"

    print("============================================================")
    print("ALL 10 ELIGIBILITY TEST SCENARIOS PASSED SUCCESSFULLY!")
    print("============================================================")

if __name__ == "__main__":
    test_eligibility_scenarios()
