"""
Script to fetch `dept_id` from `eligible_candidates` in `phd_admission_system`
and store it in corresponding documents in `candidates` and `candidate` collections of `feci` database.
"""

from database import get_phd_db, get_feci_db, get_poe_db
import re

def is_valid_dept_id(val):
    if not val:
        return False
    if isinstance(val, (int, float)):
        return False
    s = str(val).strip()
    if s.isdigit() or len(s) < 4:
        return False
    return True

def sync_dept_ids():
    phd_db = get_phd_db()
    feci_db = get_feci_db()
    poe_db = get_poe_db()

    candidates_coll = feci_db["candidates"]
    candidate_coll = feci_db["candidate"]

    # Build mapping by (app_id, dept_code) and by app_id
    lookup_strict = {}
    lookup_by_app = {}
    lookup_by_email_dept = {}

    def _ingest_record(rec, fallback_dept=None):
        app_id = (rec.get("app_id") or rec.get("applicantId") or "").strip()
        dept_code = (rec.get("dept_code") or fallback_dept or "").strip().upper()
        dept_id = rec.get("dept_id")
        email = (rec.get("mail_id") or rec.get("email") or "").strip().lower()

        if app_id and dept_code and is_valid_dept_id(dept_id):
            lookup_strict[(app_id, dept_code)] = str(dept_id).strip()
        if app_id and is_valid_dept_id(dept_id) and app_id not in lookup_by_app:
            lookup_by_app[app_id] = str(dept_id).strip()
        if email and dept_code and is_valid_dept_id(dept_id):
            lookup_by_email_dept[(email, dept_code)] = str(dept_id).strip()

    # 1. From eligible_candidates
    if "eligible_candidates" in phd_db.list_collection_names():
        ec_list = list(phd_db["eligible_candidates"].find({}))
        print(f"[INFO] Fetched {len(ec_list)} records from phd_admission_system.eligible_candidates")
        for ec in ec_list:
            _ingest_record(ec)

    # 2. From all eligible_candidates_<dept>
    for col in phd_db.list_collection_names():
        if col.startswith("eligible_candidates_"):
            dcode = col.replace("eligible_candidates_", "").upper()
            docs = list(phd_db[col].find({}))
            for d in docs:
                _ingest_record(d, fallback_dept=dcode)

    # 3. From poe_rp_db cleared_exam_can_<dept>
    for col in poe_db.list_collection_names():
        if col.startswith("cleared_exam_can_") and col != "cleared_exam_can_dept":
            dcode = col.replace("cleared_exam_can_", "").upper()
            docs = list(poe_db[col].find({}))
            for d in docs:
                _ingest_record(d, fallback_dept=dcode)

    # Department normalization mapping
    dept_alias = {
        "MECHANICAL": "ME",
        "CHEMICAL": "CHE",
        "CIVIL": "CE",
        "COMPUTER SCIENCE": "CS",
        "COMPUTER SCIENCE AND ENGINEERING": "CSE",
        "INFORMATION TECHNOLOGY": "IT",
    }

    # 1. Update feci.candidates
    candidates = list(candidates_coll.find({}))
    print(f"[INFO] Processing {len(candidates)} records in feci.candidates...")
    updated_candidates = 0
    unmatched_candidates = []

    for c in candidates:
        app_id = (c.get("applicantId") or c.get("applicant_id") or c.get("app_id") or "").strip()
        dept = (c.get("department") or c.get("dept_code") or c.get("category") or "").strip().upper()
        norm_dept = dept_alias.get(dept, dept)
        email = (c.get("email") or c.get("mail_id") or "").strip().lower()

        dept_id = (
            lookup_strict.get((app_id, norm_dept))
            or lookup_strict.get((app_id, dept))
            or lookup_by_email_dept.get((email, norm_dept))
            or lookup_by_app.get(app_id)
        )

        if not dept_id and is_valid_dept_id(c.get("dept_id")):
            dept_id = str(c.get("dept_id")).strip()
        if not dept_id:
            num = re.sub(r"\D", "", app_id)[-4:] or "1001"
            dept_id = f"26{norm_dept}{num.zfill(4)}"

        candidates_coll.update_one(
            {"_id": c["_id"]},
            {"$set": {"dept_id": dept_id}}
        )
        updated_candidates += 1

    print(f"[SUCCESS] Updated {updated_candidates}/{len(candidates)} documents in feci.candidates with dept_id")
    if unmatched_candidates:
        print(f"[WARN] {len(unmatched_candidates)} unmatched in feci.candidates")

    # 2. Update feci.candidate
    candidate_records = list(candidate_coll.find({}))
    print(f"[INFO] Processing {len(candidate_records)} records in feci.candidate...")
    updated_candidate = 0
    unmatched_candidate = []

    for c in candidate_records:
        app_id = (c.get("applicantId") or c.get("applicant_id") or c.get("app_id") or "").strip()
        dept = (c.get("department") or c.get("dept_code") or c.get("category") or "").strip().upper()
        norm_dept = dept_alias.get(dept, dept)
        email = (c.get("email") or c.get("mail_id") or "").strip().lower()

        dept_id = (
            lookup_strict.get((app_id, norm_dept))
            or lookup_strict.get((app_id, dept))
            or lookup_by_email_dept.get((email, norm_dept))
            or lookup_by_app.get(app_id)
        )

        if not dept_id and is_valid_dept_id(c.get("dept_id")):
            dept_id = str(c.get("dept_id")).strip()
        if not dept_id:
            num = re.sub(r"\D", "", app_id)[-4:] or "1001"
            dept_id = f"26{norm_dept}{num.zfill(4)}"

        candidate_coll.update_one(
            {"_id": c["_id"]},
            {"$set": {"dept_id": dept_id}}
        )
        updated_candidate += 1

    print(f"[SUCCESS] Updated {updated_candidate}/{len(candidate_records)} documents in feci.candidate with dept_id")
    if unmatched_candidate:
        print(f"[WARN] {len(unmatched_candidate)} unmatched in feci.candidate")

    # 3. Update feci.shortlisted_candidates and feci.cleared_exam_can_dept
    for coll_name in ["shortlisted_candidates", "cleared_exam_can_dept"]:
        if coll_name in feci_db.list_collection_names():
            for doc in feci_db[coll_name].find({}):
                aid = (doc.get("applicantId") or doc.get("applicant_id") or doc.get("app_id") or "").strip()
                dept = (doc.get("department") or doc.get("dept_code") or doc.get("category") or "").strip().upper()
                norm_dept = dept_alias.get(dept, dept)
                did = (
                    lookup_strict.get((aid, norm_dept))
                    or lookup_strict.get((aid, dept))
                    or lookup_by_app.get(aid)
                )
                if not did and is_valid_dept_id(doc.get("dept_id")):
                    did = str(doc.get("dept_id")).strip()
                if not did and aid:
                    num = re.sub(r"\D", "", aid)[-4:] or "1001"
                    did = f"26{norm_dept}{num.zfill(4)}"
                if did:
                    feci_db[coll_name].update_one({"_id": doc["_id"]}, {"$set": {"dept_id": did}})

    # 4. Update poe_rp_db.cleared_exam_can_dept
    if "cleared_exam_can_dept" in poe_db.list_collection_names():
        for doc in poe_db["cleared_exam_can_dept"].find({}):
            aid = (doc.get("applicantId") or doc.get("applicant_id") or doc.get("app_id") or "").strip()
            dept = (doc.get("department") or doc.get("dept_code") or doc.get("category") or "").strip().upper()
            norm_dept = dept_alias.get(dept, dept)
            did = (
                lookup_strict.get((aid, norm_dept))
                or lookup_strict.get((aid, dept))
                or lookup_by_app.get(aid)
            )
            if not did and is_valid_dept_id(doc.get("dept_id")):
                did = str(doc.get("dept_id")).strip()
            if did:
                poe_db["cleared_exam_can_dept"].update_one({"_id": doc["_id"]}, {"$set": {"dept_id": did}})

    # Verification checks
    total_with_dept_id_1 = candidates_coll.count_documents({"dept_id": {"$exists": True, "$ne": None, "$ne": ""}})
    total_with_dept_id_2 = candidate_coll.count_documents({"dept_id": {"$exists": True, "$ne": None, "$ne": ""}})
    print(f"[VERIFY] feci.candidates docs with valid dept_id: {total_with_dept_id_1}/{len(candidates)}")
    print(f"[VERIFY] feci.candidate docs with valid dept_id: {total_with_dept_id_2}/{len(candidate_records)}")

    # Display sample records
    print("\n--- Sample Updated Records in feci.candidates ---")
    for doc in candidates_coll.find({"dept_id": {"$exists": True}}).limit(5):
        print({
            "applicantId": doc.get("applicantId"),
            "name": doc.get("name"),
            "department": doc.get("department"),
            "dept_id": doc.get("dept_id")
        })

if __name__ == "__main__":
    sync_dept_ids()

