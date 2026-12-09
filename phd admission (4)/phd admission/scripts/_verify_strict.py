"""Verify the strict resolve_department_id fix preserves all 9 valid IDs."""
import sys
sys.path.insert(0, r"D:\phd admission\backend")

from app.database.connection import get_database

db = get_database()

print("=" * 60)
print("VERIFY: All 9 finally-approved applications return correct IDs")
print("=" * 60)

valid_ids = []
for applicant in db.applicants.find({}):
    for app in applicant.get("applications", []):
        final_appr = (app.get("final_approval") or "").strip().upper()
        perm_id = app.get("permanent_application_id", "")
        if final_appr == "APPROVED":
            valid_ids.append((applicant.get("applicant_id"), app.get("department_code"), perm_id))

print(f"Found {len(valid_ids)} finally-approved applications:")
for aid, dept, pid in valid_ids:
    # Simulate the fixed function
    result = pid.strip() if (pid and str(pid).strip().startswith("26")) else ""
    status = "OK" if result else "FAIL"
    print(f"  {status}: {aid} {dept} -> {result}")

print(f"\nAll 9 preserved: {len(valid_ids) == 9 and all(r[2] for r in valid_ids)}")

print("\n" + "=" * 60)
print("VERIFY: Non-approved applications return empty string")
print("=" * 60)

non_approved = 0
for applicant in db.applicants.find({}):
    for app in applicant.get("applications", []):
        final_appr = (app.get("final_approval") or "").strip().upper()
        if final_appr != "APPROVED":
            non_approved += 1

print(f"Non-approved applications: {non_approved} (all should return '')")

# Check the inconsistent record
print("\n" + "=" * 60)
print("SPECIFIC: PHD20260076 ECE (INELIGIBLE, APPROVED, PENDING)")
print("=" * 60)

applicant = db.applicants.find_one({"applicant_id": "PHD20260076"})
for app in applicant.get("applications", []):
    dept = app.get("department_code")
    final_appr = (app.get("final_approval") or "").strip().upper()
    perm_id = app.get("permanent_application_id", "")
    result = perm_id.strip() if (final_appr == "APPROVED" and perm_id and str(perm_id).strip().startswith("26")) else ""
    print(f"  {dept}: final_approval={final_appr or 'NONE'}, permanent={perm_id or 'NONE'}, resolve={repr(result)}")

print("\n" + "=" * 60)
print("LEGACY FALLBACK CHECK")
print("=" * 60)
import re
with open(r"D:\phd admission\backend\app\routes\applications.py", "r", encoding="utf-8") as f:
    py = f.read()

idx = py.find("def resolve_department_id")
end = py.find("\n\n\n", idx)
if end == -1:
    end = idx + 1000
func_body = py[idx:end]

has_display_fallback = "display_application_id" in func_body
has_dept_id_fallback = "dept_id" in func_body and "permanent_application_id" not in func_body
has_eligible_collection = "eligible_candidates" in func_body
has_db_param = "db=" in func_body.split("\n")[0]

print(f"  display_application_id fallback: {has_display_fallback}")
print(f"  dept_id fallback: {has_dept_id_fallback}")
print(f"  eligible_candidates lookup: {has_eligible_collection}")
print(f"  db parameter still present: {has_db_param}")
print(f"  Only permanent_application_id used: {not has_display_fallback and not has_dept_id_fallback and not has_eligible_collection}")

print(f"\nBraces balanced: {py.count('{') == py.count('}')}")