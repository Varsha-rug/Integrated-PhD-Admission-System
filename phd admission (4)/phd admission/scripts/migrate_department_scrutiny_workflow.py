"""
Migration Script: Migrate ALL existing applicant records into department-wise scrutiny workflow.

This script executes:
1. Research Director: Mark every existing submitted department application as forwarded_to_ad=True.
2. Associate Dean: Route to 5 faculty groups and mark forwarded_to_di=True.
3. Department In-charge: Apply existing evaluate_department_eligibility logic:
   - Eligible -> di_decision='APPROVED', scrutiny_status='APPROVED', rule_eligible=True, scrutiny_verification='VERIFIED'
   - Ineligible -> di_decision='REJECTED', scrutiny_status='REJECTED', rule_eligible=False, scrutiny_verification='REJECTED',
                   storing exact rejection reason.
4. Eligible Candidates Database: Upsert all approved & eligible department applications that have fee confirmed (PAID)
   into both the department-specific collection (e.g. eligible_candidates_cse) and the common eligible_candidates collection.
   Preserve existing applicant IDs, department application IDs, and fee confirmation workflow.

Supports:
  python scripts/migrate_department_scrutiny_workflow.py --dry-run
  python scripts/migrate_department_scrutiny_workflow.py --execute
"""

import sys
import os
import argparse
from datetime import datetime

# Add backend directory to sys.path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

from app.database.connection import get_database
from app.config import settings
from app.routes.applications import (
    AD_ROLE_TO_DEPTS,
    DEPT_CODE_TO_ELIGIBLE_COLLECTION,
    get_eligible_collection,
    normalize_dept_code,
)
from app.routes.applicants import calculate_pg_score
from app.services.eligibility_service import evaluate_department_eligibility


def get_ad_faculty_group(dept_code: str) -> str:
    """Map department code to AD faculty group role."""
    norm = normalize_dept_code(dept_code).upper()
    if norm in ("CHEMISTRY", "CHY", "CHEM"):
        norm = "CHEMISTRY"
    for role, depts in AD_ROLE_TO_DEPTS.items():
        if norm in [d.upper() for d in depts] or (norm == "CHEMISTRY" and any(x.upper() in ("CHEMISTRY", "CHY") for x in depts)):
            return role
    return "other"


def run_migration(dry_run: bool = True):
    db = get_database()
    now = datetime.utcnow()

    print(f"\n========================================================")
    print(f" Department-wise Scrutiny Workflow Migration")
    print(f" Mode: {'DRY RUN (Preview Only)' if dry_run else 'EXECUTE (Live Database Changes)'}")
    print(f" Database: {db.name}")
    print(f" Timestamp: {now.isoformat()}")
    print(f"========================================================\n")

    applicants = list(db.applicants.find({}))
    total_applicants = len(applicants)

    # Counters
    total_dept_apps = 0
    fwd_ad_already = 0
    fwd_ad_new = 0
    fwd_di_already = 0
    fwd_di_new = 0

    decisions_approved = 0
    decisions_rejected = 0

    eligible_db_upserted = 0
    eligible_db_skipped_fee = 0
    eligible_db_skipped_ineligible = 0

    faculty_counts = {role: {"total": 0, "approved": 0, "rejected": 0, "paid": 0} for role in AD_ROLE_TO_DEPTS}
    faculty_counts["other"] = {"total": 0, "approved": 0, "rejected": 0, "paid": 0}

    dept_counts = {}
    ineligible_reasons_summary = {}

    processed_count = 0
    skipped_count = 0
    failed_count = 0

    for applicant in applicants:
        applicant_id = applicant.get("applicant_id", "")
        name = applicant.get("name", "")
        email = applicant.get("email", "")
        phone = applicant.get("mobile_number") or applicant.get("phone") or ""
        gender = applicant.get("gender", "")
        category = applicant.get("category", "General")
        is_pwd = bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled"))

        academic = applicant.get("academic_details") or {}
        payments = applicant.get("payments", [])
        applications = applicant.get("applications", [])

        if not applications:
            skipped_count += 1
            continue

        pg_score = academic.get("pg_score")
        if pg_score is None and academic.get("pg_mark_value") is not None:
            pg_score = calculate_pg_score(
                academic.get("pg_mark_type", "PERCENTAGE"),
                academic.get("pg_mark_value", 0.0)
            )
        elif pg_score is None and academic.get("pg_percentage") is not None:
            pg_score = calculate_pg_score("PERCENTAGE", academic.get("pg_percentage", 0.0))

        updated_applications = []
        app_doc_modified = False

        for idx, app in enumerate(applications):
            total_dept_apps += 1
            dept_code = normalize_dept_code(app.get("department_code", ""))
            app_id = app.get("application_id", "")
            perm_id = app.get("permanent_application_id")
            dept_name = app.get("department") or settings.DEPARTMENTS.get(dept_code, dept_code)
            faculty_role = get_ad_faculty_group(dept_code)

            if dept_code not in dept_counts:
                dept_counts[dept_code] = {"total": 0, "approved": 0, "rejected": 0, "paid": 0}
            dept_counts[dept_code]["total"] += 1
            faculty_counts[faculty_role]["total"] += 1

            # 1. Research Director Forwarding
            was_fwd_ad = bool(app.get("forwarded_to_ad"))
            if was_fwd_ad:
                fwd_ad_already += 1
            else:
                fwd_ad_new += 1

            # 2. Associate Dean Forwarding
            was_fwd_di = bool(app.get("forwarded_to_di"))
            if was_fwd_di:
                fwd_di_already += 1
            else:
                fwd_di_new += 1

            # 3. Department In-charge Eligibility Scrutiny
            eval_res = evaluate_department_eligibility(
                ug_degree=academic.get("ug_degree", ""),
                ug_branch=academic.get("ug_branch", ""),
                pg_degree=academic.get("pg_degree", ""),
                pg_branch=academic.get("pg_branch", ""),
                dept_code=dept_code,
                pg_mark_type=academic.get("pg_mark_type"),
                pg_mark_value=academic.get("pg_mark_value"),
                pg_percentage=academic.get("pg_percentage"),
                pg_university=academic.get("pg_university"),
                pg_college=academic.get("pg_college"),
                category=category,
                is_pwd=is_pwd,
                ug_mark_type=academic.get("ug_mark_type"),
                ug_mark_value=academic.get("ug_mark_value"),
                ug_percentage=academic.get("ug_percentage")
            )

            is_eligible = eval_res["eligible"]
            reason = eval_res["reason"]

            if is_eligible:
                decision = "APPROVED"
                decisions_approved += 1
                dept_counts[dept_code]["approved"] += 1
                faculty_counts[faculty_role]["approved"] += 1
            else:
                decision = "REJECTED"
                decisions_rejected += 1
                dept_counts[dept_code]["rejected"] += 1
                faculty_counts[faculty_role]["rejected"] += 1
                ineligible_reasons_summary[reason] = ineligible_reasons_summary.get(reason, 0) + 1

            # 4. Fee payment check
            is_fee_paid = (app.get("fee_status") == "PAID") or any(
                p.get("payment_status") == "SUCCESSFUL" and p.get("payment_type") != "ENTRANCE_EXAM"
                and p.get("application_id") in [app_id, perm_id]
                for p in payments
            )
            if is_fee_paid:
                dept_counts[dept_code]["paid"] += 1
                faculty_counts[faculty_role]["paid"] += 1

            # Build updated application dictionary
            updated_app = dict(app)

            # RD forwarding fields
            updated_app["forwarded_to_ad"] = True
            if not updated_app.get("forwarded_by"):
                updated_app["forwarded_by"] = "research_director@ptuniv.edu.in"
            if not updated_app.get("forwarded_ad_at"):
                updated_app["forwarded_ad_at"] = now
            if "forwarded_ad_remarks" not in updated_app or updated_app["forwarded_ad_remarks"] is None:
                updated_app["forwarded_ad_remarks"] = ""

            # AD forwarding fields
            updated_app["forwarded_to_di"] = True
            if not updated_app.get("forwarded_di_by"):
                updated_app["forwarded_di_by"] = "associate_dean@ptuniv.edu.in"
            if not updated_app.get("forwarded_di_at"):
                updated_app["forwarded_di_at"] = now
            if "forwarded_di_remarks" not in updated_app or updated_app["forwarded_di_remarks"] is None:
                updated_app["forwarded_di_remarks"] = ""

            # DIC decision fields
            updated_app["di_decision"] = decision
            if not updated_app.get("di_verified_by"):
                updated_app["di_verified_by"] = "dept_incharge@ptuniv.edu.in"
            if not updated_app.get("di_verified_at"):
                updated_app["di_verified_at"] = now

            # Sync with scrutiny fields
            updated_app["scrutiny_status"] = decision
            if not updated_app.get("scrutinized_by"):
                updated_app["scrutinized_by"] = "dept_incharge@ptuniv.edu.in"
            if not updated_app.get("scrutinized_at"):
                updated_app["scrutinized_at"] = now

            if is_eligible:
                updated_app["rule_eligible"] = True
                updated_app["system_eligibility"] = "ELIGIBLE"
                updated_app["scrutiny_verification"] = "VERIFIED"
                updated_app["scrutiny_result"] = "APPROVED"
                updated_app["eligibility_reason"] = reason
                updated_app["di_remarks"] = app.get("di_remarks") or app.get("scrutiny_remarks") or reason
                updated_app["scrutiny_remarks"] = app.get("scrutiny_remarks") or reason
                updated_app.pop("rejection_reason", None)
            else:
                updated_app["rule_eligible"] = False
                updated_app["system_eligibility"] = "INELIGIBLE"
                updated_app["scrutiny_verification"] = "REJECTED"
                updated_app["scrutiny_result"] = "REJECTED"
                updated_app["eligibility_reason"] = reason
                updated_app["rejection_reason"] = reason
                updated_app["di_remarks"] = reason
                updated_app["scrutiny_remarks"] = reason

            updated_app["updated_at"] = now
            updated_applications.append(updated_app)

            # 4. Eligible candidates table insertion
            if is_eligible and is_fee_paid:
                if perm_id:
                    candidate_record = {
                        "app_id": applicant_id,
                        "dept_id": perm_id,
                        "name": name,
                        "mail_id": email,
                        "phone_no": phone,
                        "eligibility": "ELIGIBLE",
                        "remarks": (updated_app.get("scrutiny_remarks") or reason).strip(),
                        "dept": dept_name,
                        "dept_code": dept_code,
                        "pg_marks_20": pg_score,
                    }
                    if not dry_run:
                        # Write to department-specific collection
                        dept_col = get_eligible_collection(db, dept_code)
                        dept_col.replace_one({"dept_id": perm_id}, candidate_record, upsert=True)
                        # Write to common eligible_candidates collection
                        db.eligible_candidates.replace_one({"dept_id": perm_id}, candidate_record, upsert=True)
                    eligible_db_upserted += 1
            elif is_eligible and not is_fee_paid:
                eligible_db_skipped_fee += 1
            else:
                eligible_db_skipped_ineligible += 1

            processed_count += 1

        if not dry_run:
            try:
                db.applicants.update_one(
                    {"_id": applicant["_id"]},
                    {"$set": {"applications": updated_applications}}
                )
            except Exception as e:
                print(f"ERROR updating applicant {applicant_id}: {e}")
                failed_count += len(applications)

    # Summary Output
    print(f"\n--- MIGRATION SUMMARY ---")
    print(f"Total Applicants Evaluated: {total_applicants}")
    print(f"Total Department Applications: {total_dept_apps}")
    print(f"Successfully Processed Applications: {processed_count}")
    print(f"Skipped Applicants (no department applications): {skipped_count}")
    print(f"Failed Applications: {failed_count}")

    print(f"\n1. Research Director Forwarding:")
    print(f"   - Newly Forwarded to Associate Dean: {fwd_ad_new}")
    print(f"   - Already Forwarded: {fwd_ad_already}")
    print(f"   - Total Forwarded to AD: {fwd_ad_new + fwd_ad_already} / {total_dept_apps}")

    print(f"\n2. Associate Dean Routing & Forwarding:")
    for role, stats in faculty_counts.items():
        print(f"   - {role}: {stats['total']} applications (Approved: {stats['approved']}, Rejected: {stats['rejected']}, Paid: {stats['paid']})")
    print(f"   - Newly Forwarded to Department In-charge: {fwd_di_new}")
    print(f"   - Already Forwarded: {fwd_di_already}")
    print(f"   - Total Forwarded to DI: {fwd_di_new + fwd_di_already} / {total_dept_apps}")

    print(f"\n3. Department In-charge Scrutiny Decisions:")
    print(f"   - Total APPROVED (Eligible): {decisions_approved}")
    print(f"   - Total REJECTED (Ineligible): {decisions_rejected}")

    print(f"\n   Breakdown by Department:")
    for d, stats in sorted(dept_counts.items()):
        print(f"     * {d:10s}: Total={stats['total']:2d} | Approved={stats['approved']:2d} | Rejected={stats['rejected']:2d} | Fee Paid={stats['paid']:2d}")

    print(f"\n   Rejection Reasons Stored for Ineligible Applications ({decisions_rejected} total):")
    for r, cnt in ineligible_reasons_summary.items():
        print(f"     * [Count: {cnt:2d}] {r}")

    print(f"\n4. Eligible Candidates Database (Preserving Payment Workflow):")
    print(f"   - Upserted / Synchronized (Eligible & Fee Paid): {eligible_db_upserted}")
    print(f"   - Preserved / Skipped (Eligible but Fee Pending): {eligible_db_skipped_fee}")
    print(f"   - Skipped (Ineligible): {eligible_db_skipped_ineligible}")

    return {
        "total_applicants": total_applicants,
        "total_dept_apps": total_dept_apps,
        "processed_count": processed_count,
        "skipped_count": skipped_count,
        "failed_count": failed_count,
        "fwd_ad_new": fwd_ad_new,
        "fwd_ad_already": fwd_ad_already,
        "fwd_di_new": fwd_di_new,
        "fwd_di_already": fwd_di_already,
        "decisions_approved": decisions_approved,
        "decisions_rejected": decisions_rejected,
        "eligible_db_upserted": eligible_db_upserted,
        "eligible_db_skipped_fee": eligible_db_skipped_fee,
        "eligible_db_skipped_ineligible": eligible_db_skipped_ineligible,
        "dept_counts": dept_counts,
        "faculty_counts": faculty_counts,
        "ineligible_reasons_summary": ineligible_reasons_summary,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrate department-wise scrutiny workflow.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--dry-run", action="store_true", help="Run migration preview without writing to database.")
    group.add_argument("--execute", action="store_true", help="Execute migration live on the database.")
    args = parser.parse_args()

    run_migration(dry_run=args.dry_run)
