import sys
import os
import requests
import json

BASE_URL = "http://127.0.0.1:8000"

# 1. Admin login as RD
login_payload = {
    "username": "director.research@ptuniv.edu.in",
    "password": "admin123",
    "role": "research_director"
}

resp = requests.post(f"{BASE_URL}/api/auth/admin-login", json=login_payload)
print("Login Status:", resp.status_code)
if resp.status_code != 200:
    print("Login Failed:", resp.text)
    sys.exit(1)

data = resp.json()
token = data["access_token"]
print("Token acquired. Role:", data.get("role"))

# 2. Request Interview SSO Code
headers = {"Authorization": f"Bearer {token}"}
interview_payload = {
    "exam_id": "PHD_INTERVIEW_2026_27",
    "role": "research_director"
}
sso_resp = requests.post(f"{BASE_URL}/api/auth/interview-sso-code", json=interview_payload, headers=headers)
print("Interview SSO Status:", sso_resp.status_code)
if sso_resp.status_code != 200:
    print("Interview SSO Failed:", sso_resp.text)
    sys.exit(1)

sso_data = sso_resp.json()
print("Interview target_url:", sso_data.get("target_url"))

# 3. Verify QE SSO code is blocked for RD
qe_payload = {
    "role": "research_director"
}
qe_resp = requests.post(f"{BASE_URL}/api/auth/qualifying-exam-sso-code", json=qe_payload, headers=headers)
print("QE SSO Status for RD (expected 403):", qe_resp.status_code)
if qe_resp.status_code == 403:
    print("PASS: RD is correctly forbidden from Qualifying Exam.")
else:
    print("FAIL: Expected 403 but got", qe_resp.status_code)
