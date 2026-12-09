import sys
import os
sys.path.insert(0, r"D:\Varsha\Integrated_project\phd admission (4)\phd admission\backend")

from app.models.schemas import AdminLoginRequest, SsoCodeRequest
from app.routes.auth import login_admin, get_interview_sso_code, get_qualifying_exam_sso_code
from fastapi import HTTPException

# Test 1: Admin login as RD
req = AdminLoginRequest(username="director.research@ptuniv.edu.in", password="admin123", role="research_director")
token_res = login_admin(req)
print("Admin Login PASS. Role:", token_res.role)

# Test 2: Request interview SSO code for RD
current_user = {
    "sub": "RD-001",
    "email": "director.research@ptuniv.edu.in",
    "name": "Research Director",
    "role": "research_director"
}
sso_req = SsoCodeRequest(exam_id="PHD_INTERVIEW_2026_27", role="research_director")
interview_res = get_interview_sso_code(sso_req, current_user=current_user)
print("Interview SSO PASS. Target URL:", interview_res.target_url)

# Test 3: Request QE SSO code for RD (Must raise 403)
qe_req = SsoCodeRequest(role="research_director")
try:
    qe_res = get_qualifying_exam_sso_code(qe_req, current_user=current_user)
    print("FAIL: Expected 403 HTTPException for RD QE request, but succeeded")
except HTTPException as e:
    print(f"PASS: Correctly raised {e.status_code} for RD Qualifying Exam: {e.detail}")

# Test 4: Admin login as RD (short role 'rd')
req_rd = AdminLoginRequest(username="rd@ptuniv.edu.in", password="rd123", role="rd")
token_rd = login_admin(req_rd)
print("RD Login PASS. Role:", token_rd.role)

current_user_rd = {
    "sub": "RD-001-DIR",
    "email": "rd@ptuniv.edu.in",
    "name": "RD",
    "role": "rd"
}
sso_req_rd = SsoCodeRequest(exam_id="PHD_INTERVIEW_2026_27", role="rd")
interview_res_rd = get_interview_sso_code(sso_req_rd, current_user=current_user_rd)
print("RD Interview SSO PASS. Target URL:", interview_res_rd.target_url)

try:
    get_qualifying_exam_sso_code(SsoCodeRequest(role="rd"), current_user=current_user_rd)
    print("FAIL: Expected 403 for 'rd' QE request")
except HTTPException as e:
    print(f"PASS: Correctly raised {e.status_code} for 'rd' Qualifying Exam: {e.detail}")
