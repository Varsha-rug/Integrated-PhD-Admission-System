"""
Migration script: Populate 13 department-wise eligible_candidates collections
from existing applicant data in the ACTUAL project database (MongoDB Atlas).

Uses the project's own get_database() connection.

Storage condition per department application:
  eligibility = ELIGIBLE  AND  scrutiny_status = APPROVED  AND  fee_status = PAID
"""
import sys
import os

# Ensure backend is on the path so app.* imports work
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.database.connection import get_database
from app.routes.applications import (
    DEPT_CODE_TO_ELIGIBLE_COLLECTION,
    get_eligible_collection,
    normalize_dept_code,
)
from app.routes.applicants import calculate_pg_score


def main():
    db = get_database()
    print(f"\n=== Connected to database: {db.name} ===")
    print(f"=== Collections before migration: {sorted(db.list_collection_names())} ===\n")

    # 1. Scan all applicants and their embedded applications
    migrated = 0
    skipped = 0

    for applicant in db.applicants.find():
        app_id = applicant.get("applicant_id", "")
        name = applicant.get("name", "")
        email = applicant.get("email", "")
        phone = applicant.get("mobile_number") or applicant.get("phone") or ""
        acad = applicant.get("academic_details") or {}

        pg_score = acad.get("pg_score")
        if pg_score is None and acad.get("pg_mark_value") is not None:
            pg_score = calculate_pg_score(
                acad.get("pg_mark_type", "PERCENTAGE"),
                acad.get("pg_mark_value", 0.0),
            )
        elif pg_score is None and acad.get("pg_percentage") is not None:
            pg_score = calculate_pg_score("PERCENTAGE", acad.get("pg_percentage", 0.0))

        for app_doc in applicant.get("applications", []):
            dept_code = app_doc.get("department_code", "")
            if not dept_code:
                continue

            # Check the three required conditions
            sys_elig = app_doc.get("system_eligibility", "")
            rule_elig = app_doc.get("rule_eligible", False)
            is_eligible = (sys_elig == "ELIGIBLE") or (rule_elig is True)

            scrutiny = app_doc.get("scrutiny_status", "")
            is_approved = scrutiny in ("APPROVED", "ELIGIBLE")

            fee = app_doc.get("fee_status", "")
            is_paid = fee == "PAID"

            perm_id = app_doc.get("permanent_application_id")
            dept_name = app_doc.get("department", "")

            if not (is_eligible and is_approved and is_paid):
                skipped += 1
                continue

            if not perm_id:
                skipped += 1
                continue

            # Build the record
            record = {
                "app_id": app_id,
                "dept_id": perm_id,
                "name": name,
                "mail_id": email,
                "phone_no": phone,
                "eligibility": "ELIGIBLE",
                "remarks": (
                    app_doc.get("scrutiny_remarks")
                    or app_doc.get("eligibility_reason")
                    or "Eligible and Verified"
                ).strip(),
                "dept": dept_name,
                "dept_code": dept_code,
                "pg_marks_20": pg_score,
            }

            col = get_eligible_collection(db, dept_code)
            col.replace_one({"dept_id": perm_id}, record, upsert=True)
            migrated += 1
            print(f"  UPSERT: {perm_id} -> {col.name}")

    # 2. Also migrate any legacy records sitting in the old single collection
    old_col = db["eligible_candidates"]
    old_count = old_col.count_documents({})
    old_migrated = 0
    if old_count > 0:
        print(f"\n--- Migrating {old_count} record(s) from old 'eligible_candidates' ---")
        for doc in old_col.find():
            dc = doc.get("dept_code", "")
            dept_id = doc.get("dept_id", "")
            elig = doc.get("eligibility", "")
            if not dc or not dept_id or elig != "ELIGIBLE":
                continue
            rec = {k: v for k, v in doc.items() if k != "_id"}
            col = get_eligible_collection(db, dc)
            col.replace_one({"dept_id": dept_id}, rec, upsert=True)
            old_migrated += 1
            print(f"  OLD->NEW: {dept_id} -> {col.name}")

    # 3. Print summary and verify all 13 collections
    print(f"\n=== Migration Summary ===")
    print(f"From applicants: {migrated} records upserted, {skipped} skipped")
    if old_count > 0:
        print(f"From old collection: {old_migrated} records migrated")

    print(f"\n=== 13 Department Collections (verified) ===")
    for code, col_name in DEPT_CODE_TO_ELIGIBLE_COLLECTION.items():
        count = db[col_name].count_documents({})
        print(f"  {col_name}: {count} record(s)")

    # 4. Show all collections now in the database
    print(f"\n=== All collections in database ===")
    for c in sorted(db.list_collection_names()):
        print(f"  {c}")

    print("\nDone. The old 'eligible_candidates' collection is still present but is no longer used by the backend.")


if __name__ == "__main__":
    main()
