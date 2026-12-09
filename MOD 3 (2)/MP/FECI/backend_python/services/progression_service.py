import threading
"""
services/progression_service.py
===============================
Automatic candidate progression engine across all PhD admission stages:
  Stage 1: Candidates List (Master candidate pool & profile records)
  Stage 2: Eligibility Results (Entrance examination cutoff & statutory eligibility)
  Stage 3: Certificate Verification (17-point statutory document scrutiny & attendance)
  Stage 4: Interview Conduction & Internal Evaluation (6-panel member rubric scoring)
  Stage 5: Shortlisted Candidates (Composite merit score calculation, ranking, and quota allocation)
  Stage 6: Consolidated Collection (Official department-wise consolidated evaluation sheet)

Enforces strict University Gatekeeping Rules:
  - Synchronizes candidate details using unique registration/application ID across all collections.
  - Only eligible and approved candidates advance to subsequent stages.
  - Rejected, absent ('A'), pending, or incomplete candidates do not proceed.
  - If a candidate's status changes to Absent, Rejected, or Ineligible, downstream stages are
    immediately updated to disqualify/remove them.
  - Prevents duplicate records across all segregated collections.
  - Preserves all existing marks, rubrics, evaluations, and candidate details.
"""

from typing import Dict, List, Optional, Any
from datetime import datetime, timezone
from bson import ObjectId

from database import get_feci_db
from config import (
    DEPARTMENTS,
    DEPARTMENT_FULL_NAMES,
    SHORTLIST_LIMIT_PER_DEPT,
    WAITLIST_LIMIT_PER_DEPT,
)
from services.candidate_mapper import (
    CANDIDATES_COLLECTION,
    get_candidates_collection,
    fetch_candidates,
    format_eligible_candidate,
    DEPT_CODE_TO_UI,
    map_department,
    normalize_eligibility,
)

VERIFICATION_ENTRIES = [
    "BIRTH_OR_HS_CERTIFICATE",
    "HSC_MARK_SHEET",
    "UG_DEGREE_CERTIFICATE",
    "PG_DEGREE_CERTIFICATE",
    "CONSOLIDATED_MARK_SHEET",
    "TRANSFER_CERTIFICATE",
    "COMMUNITY_CERTIFICATE",
    "RESEARCH_PROPOSAL",
    "RESEARCH_PUBLICATIONS",
    "EXPERIENCE_CERTIFICATE",
    "NOC_FROM_EMPLOYER",
    "MIGRATION_CERTIFICATE",
    "PHYSICAL_FITNESS_CERTIFICATE",
    "PASSPORT_PHOTOS",
    "AADHAR_OR_PHOTO_ID",
    "FEE_PAYMENT_RECEIPT",
    "HALL_TICKET",
]

ROMAN_NUMERALS = [
    (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")
]

DEPT_CODE_MAP = {
    "CSE": "CSE",
    "CS": "CS",
    "IT": "IT",
    "ECE": "ECE",
    "EEE": "EEE",
    "Chemical": "CHE",
    "CHE": "CHE",
    "Civil": "CE",
    "CIV": "CE",
    "CE": "CE",
    "Mechanical": "ME",
    "MEC": "ME",
    "ME": "ME",
    "MAT": "MAT",
    "PHY": "PHY",
    "ENG": "ENG",
    "EI": "EIE",
    "EIE": "EIE",
}


def int_to_roman(n: int) -> str:
    """Converts an integer to a Roman numeral."""
    if not isinstance(n, int) or n <= 0:
        return str(n) if n else "-"
    result = []
    num = n
    for val, roman in ROMAN_NUMERALS:
        while num >= val:
            result.append(roman)
            num -= val
    return "".join(result)


def _clean_app_id(doc: dict) -> str:
    """Extracts clean unique applicant ID (e.g. 'PHD20260015')."""
    aid = (
        doc.get("app_id")
        or doc.get("applicantId")
        or doc.get("applicant_id")
        or (str(doc.get("candidateId") or "").split("::")[0] if doc.get("candidateId") else None)
        or str(doc.get("_id", ""))
    )
    return str(aid).strip()


def get_canonical_candidate_id(doc_or_aid: Any, dept: str = "") -> str:
    """Returns canonical composite candidateId (e.g. 'PHD20260067::CE')."""
    if isinstance(doc_or_aid, dict):
        raw_cid = str(doc_or_aid.get("candidateId") or "")
        aid = _clean_app_id(doc_or_aid)
        raw_dept = dept or map_department(doc_or_aid)
    else:
        raw_cid = str(doc_or_aid or "")
        aid = raw_cid.split("::")[0].strip()
        raw_dept = dept

    d_code = DEPT_CODE_MAP.get(raw_dept, raw_dept)
    if "::" in raw_cid:
        parts = raw_cid.split("::")
        curr_aid = parts[0].strip()
        curr_code = DEPT_CODE_MAP.get(parts[1].strip(), parts[1].strip())
        return f"{curr_aid}::{curr_code}"
    return f"{aid}::{d_code}"


def _is_certificate_approved(cert_doc: Optional[dict], candidate_doc: dict) -> bool:
    """
    Checks if a candidate's certificates are approved and attendance is Present.
    Returns False if candidate is Absent ('A') or any certificate is Rejected.
    """
    sign = "P"
    if cert_doc and cert_doc.get("sign"):
        sign = str(cert_doc["sign"]).strip().upper()
    elif candidate_doc.get("sign"):
        sign = str(candidate_doc["sign"]).strip().upper()

    if sign == "A":
        return False

    if not cert_doc:
        cert_doc = candidate_doc.get("certificateVerification") or candidate_doc.get("certificate_verification")

    if not cert_doc or not isinstance(cert_doc, dict):
        return True

    statuses = cert_doc.get("statuses") or {}
    rejected_count = sum(1 for v in statuses.values() if v == "Rejected")
    overall = str(cert_doc.get("overallStatus") or "").strip()

    if overall == "Rejected" or rejected_count > 0:
        return False

    return True


def _is_interview_completed(eval_doc: Optional[dict], candidate_doc: dict) -> bool:
    """
    Checks if a candidate has completed interview evaluation with valid scores.
    Incomplete, pending, or un-evaluated candidates return False.
    """
    sign = "P"
    if candidate_doc.get("sign"):
        sign = str(candidate_doc["sign"]).strip().upper()
    elif eval_doc and eval_doc.get("sign"):
        sign = str(eval_doc["sign"]).strip().upper()

    if sign == "A":
        return False

    # Check the authoritative eval_doc from interview_evaluations first
    if eval_doc and isinstance(eval_doc, dict):
        if eval_doc.get("allCompleted") is True:
            return True
        if str(eval_doc.get("interviewStatus") or "").strip().lower() == "completed":
            return True
        if eval_doc.get("score50") is not None and float(eval_doc.get("score50") or 0.0) > 0.0:
            return True
        if eval_doc.get("completedCount", 0) >= 2 and float(eval_doc.get("score50") or 0.0) > 0.0:
            return True

    int_status = str(candidate_doc.get("interviewStatus") or "").strip().lower()
    if int_status == "completed":
        return True
    if int_status in ("absent", "disqualified", "rejected"):
        return False

    int_marks = candidate_doc.get("interviewMarks") or candidate_doc.get("score50")
    try:
        if int_marks is not None and float(int_marks) > 0.0:
            return True
    except (ValueError, TypeError):
        pass

    return False


_progression_lock = threading.Lock()

def run_automatic_progression(db=None) -> Dict[str, Any]:
    """
    Executes automatic candidate progression across all stages:
    Stage 1: Candidates List -> Stage 2: Eligibility -> Stage 3: Certificates ->
    Stage 4: Interviews -> Stage 5: Shortlisting -> Stage 6: Consolidated Collection.

    Synchronizes unique IDs, updates processing statuses, and persists changes
    without creating duplicate records. Thread-safe to prevent race conditions.
    """
    with _progression_lock:
        return _run_automatic_progression_impl(db)

def _run_automatic_progression_impl(db=None) -> Dict[str, Any]:
    if db is None:
        db = get_feci_db()

    now_iso = datetime.now(timezone.utc).isoformat()

    # Collections
    candidates_coll = get_candidates_collection(db)
    apps_coll = db["applications"]
    certs_coll = db["certificate_verifications"]
    evals_coll = db["interview_evaluations"]
    merits_coll = db["merit_rankings"]
    shortlisted_coll = db["shortlisted_candidates"]
    status_coll = db["process_status"]
    cleared_coll = db["cleared_exam_can_dept"]

    # ─────────────────────────────────────────────────────────────────────────
    # STEP 1: GATHER ALL CANDIDATE RECORDS & SYNCHRONIZE PROFILES
    # ─────────────────────────────────────────────────────────────────────────
    raw_candidates = list(candidates_coll.find({}))

    # Also check cleared_exam_can_dept to ensure no cleared candidate is missing
    for c_doc in cleared_coll.find({}):
        aid = _clean_app_id(c_doc)
        if aid and not any(_clean_app_id(r) == aid for r in raw_candidates):
            raw_candidates.append(c_doc)

    if not raw_candidates:
        return {
            "success": True,
            "message": "No candidates found in database to progress.",
            "timestamp": now_iso,
            "summary": {"totalCandidates": 0, "eligible": 0, "shortlisted": 0},
        }

    # Deduplicate raw candidates by canonical candidateId (preserving multi-department applicants)
    unique_candidates_by_id: Dict[tuple, dict] = {}
    for c in raw_candidates:
        aid = _clean_app_id(c)
        if not aid:
            continue
        dept = map_department(c)
        key = (aid, dept)
        
        c_copy = dict(c)
        canonical_cid = get_canonical_candidate_id(c, dept)
        c_copy["candidateId"] = canonical_cid
        c_copy["applicantId"] = aid
        c_copy["app_id"] = aid
        c_copy["department"] = dept

        if key not in unique_candidates_by_id:
            unique_candidates_by_id[key] = c_copy
        else:
            existing = unique_candidates_by_id[key]
            existing["candidateId"] = canonical_cid
            for k, v in c_copy.items():
                if (existing.get(k) is None or existing.get(k) in ("", "-")) and v not in (None, "", "-"):
                    existing[k] = v

    candidate_list = list(unique_candidates_by_id.values())

    # ─────────────────────────────────────────────────────────────────────────
    # STEP 2: STAGE 1 -> STAGE 2: ELIGIBILITY EVALUATION & SYNC
    # ─────────────────────────────────────────────────────────────────────────
    dept_groups: Dict[str, List[dict]] = {}
    for c in candidate_list:
        dept = map_department(c)
        dept_groups.setdefault(dept, []).append(c)

    eligible_candidates: List[dict] = []
    ineligible_candidates: List[dict] = []

    for dept, d_cands in dept_groups.items():
        scores = []
        for c in d_cands:
            s = c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore")
            if s is not None and str(s).strip() != "":
                try:
                    scores.append(float(s))
                except (ValueError, TypeError):
                    pass

        highest_score = max(scores) if scores else 0.0
        cutoff = highest_score / 2.0

        for c in d_cands:
            aid = _clean_app_id(c)
            s_val = c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore")
            score_num = None
            if s_val is not None and str(s_val).strip() != "":
                try:
                    score_num = float(s_val)
                except (ValueError, TypeError):
                    pass

            # Eligibility criteria:
            # 1. Candidate is explicitly cleared/isCleared, OR
            # 2. Existing eligibilityStatus is Eligible, OR
            # 3. Entrance score > cutoff (highest / 2.0)
            is_eligible = False
            if c.get("isCleared") is True or str(c.get("resultStatus") or "").upper() == "CLEARED":
                is_eligible = True
            elif normalize_eligibility(c.get("eligibilityStatus") or c.get("eligibility")) == "Eligible":
                is_eligible = True
            elif score_num is not None and highest_score > 0 and score_num > cutoff:
                is_eligible = True

            c["cutoff"] = cutoff
            c["highestScore"] = highest_score
            c["entranceScore"] = score_num if score_num is not None else c.get("entranceScore")
            c["entranceExamScore"] = score_num if score_num is not None else c.get("entranceExamScore")

            if is_eligible:
                c["eligibilityStatus"] = "Eligible"
                c["eligibility"] = "ELIGIBLE"
                eligible_candidates.append(c)
            else:
                c["eligibilityStatus"] = "Not Eligible"
                c["eligibility"] = "NOT ELIGIBLE"
                c["interviewStatus"] = "Not Selected"
                c["shortlistStatus"] = "Not Shortlisted"
                ineligible_candidates.append(c)

            # Synchronize to applications collection safely using candidateId as stable matching key
            cand_composite_id = c.get("candidateId")
            if not cand_composite_id or "::" not in str(cand_composite_id):
                d_code = c.get("dept_code") or map_department(c)
                cand_composite_id = f"{aid}::{d_code}"

            app_sync = {
                "applicantId": aid,
                "candidateId": cand_composite_id,
                "applicationId": c.get("dept_id") or c.get("applicationId") or f"{aid}-{c.get('dept_code') or dept}",
                "department": dept,
                "dept_code": c.get("dept_code"),
                "entranceScore": c.get("entranceScore"),
                "entranceExamScore": c.get("entranceExamScore"),
                "cutoff": cutoff,
                "eligibilityStatus": c["eligibilityStatus"],
                "eligibility": c["eligibility"],
                "updatedAt": now_iso,
            }
            # 2. Before inserting any application, check whether candidateId already exists in feci.applications
            existing_app = apps_coll.find_one({"candidateId": cand_composite_id})
            if existing_app:
                # 3 & 9. Update existing document, preserving _id, candidateId, and custom fields
                app_sync_clean = {k: v for k, v in app_sync.items() if k not in ("_id", "candidateId", "createdAt")}
                apps_coll.update_one(
                    {"candidateId": cand_composite_id},
                    {"$set": app_sync_clean}
                )
            else:
                # 4 & 5. If record does not exist, insert via updateOne with upsert: True and candidateId matching key
                app_insert_payload = {k: v for k, v in app_sync.items() if k != "_id"}
                apps_coll.update_one(
                    {"candidateId": cand_composite_id},
                    {"$set": app_insert_payload, "$setOnInsert": {"createdAt": now_iso}},
                    upsert=True
                )

            # Update master candidates record
            cand_update = {
                "eligibilityStatus": c["eligibilityStatus"],
                "eligibility": c["eligibility"],
                "cutoff": cutoff,
            }
            if not is_eligible:
                cand_update["interviewStatus"] = "Not Selected"
                cand_update["shortlistStatus"] = "Not Shortlisted"
            candidates_coll.update_many(
                {"$or": [{"app_id": aid}, {"applicantId": aid}, {"applicant_id": aid}]},
                {"$set": cand_update}
            )

    # ─────────────────────────────────────────────────────────────────────────
    # STEP 3: STAGE 2 -> STAGE 3: CERTIFICATE VERIFICATION PROGRESSION
    # ─────────────────────────────────────────────────────────────────────────
    cert_approved_candidates: List[dict] = []
    cert_disqualified_candidates: List[dict] = []

    for c in eligible_candidates:
        aid = _clean_app_id(c)
        dept = map_department(c)

        # Lookup in certificate_verifications collection
        existing_cert = certs_coll.find_one({"applicantId": aid})
        if not existing_cert:
            existing_cert = certs_coll.find_one({"candidateId": aid})
        if not existing_cert and dept:
            existing_cert = certs_coll.find_one({"candidateId": f"{aid}::{dept}"})

        current_sign = "P"
        if existing_cert and existing_cert.get("sign"):
            current_sign = str(existing_cert["sign"]).strip().upper()
        elif c.get("sign"):
            current_sign = str(c["sign"]).strip().upper()
        c["sign"] = current_sign

        if not existing_cert:
            is_cleared = c.get("isCleared") or (c.get("eligibilityStatus") == "Eligible")
            statuses = {k: ("Verified" if is_cleared else "Pending") for k in VERIFICATION_ENTRIES}
            cert_data = {
                "applicantId": aid,
                "candidateId": aid,
                "name": c.get("name"),
                "department": dept,
                "sign": current_sign,
                "remarks": c.get("remarks") or "",
                "statuses": statuses,
                "overallStatus": "Verified" if is_cleared else "Pending",
                "verifiedCount": 17 if is_cleared else 0,
                "totalEntries": 17,
                "isLocked": True if is_cleared else False,
                "locked": True if is_cleared else False,
                "notes": "",
                "updatedAt": now_iso,
                "createdAt": now_iso,
            }
            certs_coll.insert_one(cert_data)
            existing_cert = cert_data
            c["certificateVerification"] = cert_data
            c["certificate_verification"] = cert_data
        else:
            c["certificateVerification"] = existing_cert
            c["certificate_verification"] = existing_cert

        # Evaluate Certificate Approval Gate
        if _is_certificate_approved(existing_cert, c):
            cert_approved_candidates.append(c)
        else:
            cert_disqualified_candidates.append(c)
            disqualify_status = "Absent" if current_sign == "A" else "Rejected"
            candidates_coll.update_many(
                {"$or": [{"app_id": aid}, {"applicantId": aid}, {"applicant_id": aid}]},
                {"$set": {
                    "interviewStatus": disqualify_status,
                    "shortlistStatus": "Not Shortlisted",
                    "sign": current_sign,
                }}
            )

    # ─────────────────────────────────────────────────────────────────────────
    # STEP 4: STAGE 3 -> STAGE 4: INTERVIEW CONDUCTION PROGRESSION
    # ─────────────────────────────────────────────────────────────────────────
    interview_completed_candidates: List[dict] = []
    interview_pending_candidates: List[dict] = []

    for c in cert_approved_candidates:
        aid = _clean_app_id(c)
        dept = map_department(c)

        # Lookup in interview_evaluations collection
        existing_eval = None
        if dept:
            existing_eval = evals_coll.find_one({
                "$or": [
                    {"candidateId": f"{aid}::{dept}"},
                    {"applicantId": aid, "department": dept},
                    {"candidateId": aid, "department": dept},
                ]
            })
        if not existing_eval:
            existing_eval = evals_coll.find_one({
                "$or": [{"candidateId": aid}, {"applicantId": aid}]
            })

        if not existing_eval:
            int_marks = c.get("interviewMarks") or c.get("score50")
            cand_eval_cid = c.get("candidateId") or f"{aid}::{c.get('dept_code') or dept}"
            eval_data = {
                "applicantId": aid,
                "candidateId": cand_eval_cid,
                "name": c.get("name"),
                "department": dept,
                "interviewStatus": "Completed" if int_marks is not None else "Pending",
                "interviewMarks": float(int_marks) if int_marks is not None else None,
                "maxInterviewMarks": 50.0,
                "score50": float(int_marks) if int_marks is not None else None,
                "sheets": {},
                "completedCount": 6 if int_marks is not None else 0,
                "allCompleted": True if int_marks is not None else False,
                "updatedAt": now_iso,
                "createdAt": now_iso,
            }
            evals_coll.update_one(
                {"candidateId": eval_data["candidateId"], "department": eval_data["department"]},
                {"$set": {k: v for k, v in eval_data.items() if k != "_id"}, "$setOnInsert": {"createdAt": now_iso}},
                upsert=True
            )
            existing_eval = evals_coll.find_one({
                "candidateId": eval_data["candidateId"],
                "department": eval_data["department"]
            }) or eval_data
            c["internalEvaluation"] = existing_eval
            c["internal_evaluation"] = existing_eval
        else:
            c["internalEvaluation"] = existing_eval
            c["internal_evaluation"] = existing_eval
            if existing_eval.get("score50") is not None:
                c["score50"] = existing_eval["score50"]
                c["interviewMarks"] = existing_eval["score50"]
            elif c.get("interviewMarks") is not None:
                existing_eval["score50"] = c["interviewMarks"]
                evals_coll.update_one(
                    {"_id": existing_eval["_id"]},
                    {"$set": {"score50": c["interviewMarks"], "interviewMarks": c["interviewMarks"]}}
                )

        # Check if Interview Stage is completed
        if _is_interview_completed(existing_eval, c):
            c["interviewStatus"] = "Completed"
            interview_completed_candidates.append(c)
        else:
            c["interviewStatus"] = "Pending"
            interview_pending_candidates.append(c)

    # ─────────────────────────────────────────────────────────────────────────
    # STEP 5: STAGE 4 -> STAGE 5: SHORTLISTED CANDIDATES & MERIT RANKING
    # ─────────────────────────────────────────────────────────────────────────
    qualified_app_ids = set(_clean_app_id(c) for c in interview_completed_candidates)

    # Remove any disqualified, absent, or incomplete records from shortlisted_candidates, and eliminate duplicates
    existing_shortlisted = list(shortlisted_coll.find({}))
    grouped_existing = {}
    for s_doc in existing_shortlisted:
        s_aid = _clean_app_id(s_doc)
        s_dept = map_department(s_doc)
        key = (s_aid, s_dept)
        grouped_existing.setdefault(key, []).append(s_doc)

    for key, docs_for_key in grouped_existing.items():
        s_aid, s_dept = key
        if s_aid not in qualified_app_ids:
            for d in docs_for_key:
                shortlisted_coll.delete_one({"_id": d["_id"]})
            continue

        if len(docs_for_key) > 1:
            # Sort: prefer doc with '::' in candidateId, then by most non-empty fields
            docs_for_key.sort(
                key=lambda x: (
                    "::" in str(x.get("candidateId", "")),
                    len([v for v in x.values() if v not in (None, "", "-")]),
                ),
                reverse=True,
            )
            for extra in docs_for_key[1:]:
                shortlisted_coll.delete_one({"_id": extra["_id"]})

    # Also deduplicate merit_rankings
    existing_merits = list(merits_coll.find({}))
    grouped_merits = {}
    for m_doc in existing_merits:
        m_aid = _clean_app_id(m_doc)
        m_dept = map_department(m_doc)
        key = (m_aid, m_dept)
        grouped_merits.setdefault(key, []).append(m_doc)

    for key, docs_for_key in grouped_merits.items():
        if len(docs_for_key) > 1:
            docs_for_key.sort(
                key=lambda x: (
                    "::" in str(x.get("candidateId", "")),
                    len([v for v in x.values() if v not in (None, "", "-")]),
                ),
                reverse=True,
            )
            for extra in docs_for_key[1:]:
                merits_coll.delete_one({"_id": extra["_id"]})

    shortlist_dept_groups: Dict[str, List[dict]] = {}
    for c in interview_completed_candidates:
        dept = map_department(c)
        shortlist_dept_groups.setdefault(dept, []).append(c)

    all_shortlisted_records: List[dict] = []

    for dept in DEPARTMENTS:
        d_cands = shortlist_dept_groups.get(dept, [])
        if not d_cands:
            continue

        ranked_cands = []
        for c in d_cands:
            aid = _clean_app_id(c)

            # Marks A: Qualifying PG Marks out of 20
            acad = c.get("academicDetails") or c.get("academic_details") or {}
            if not acad or not acad.get("pg_mark_value"):
                try:
                    phd_db = get_phd_db()
                    phd_applicant = phd_db["applicants"].find_one({"applicant_id": aid})
                    if phd_applicant and phd_applicant.get("academic_details"):
                        acad = phd_applicant.get("academic_details")
                except Exception:
                    pass

            pg_20 = c.get("pg_marks_20")
            if pg_20 is None or float(pg_20 or 0.0) <= 0.0:
                pg_20 = acad.get("pg_score") or acad.get("pg_marks_20")

            pg_val = c.get("pg_mark_value") or acad.get("pg_mark_value") or acad.get("pg_percentage")
            pg_type = c.get("pg_mark_type") or acad.get("pg_mark_type") or "PERCENTAGE"

            if (pg_20 is None or float(pg_20 or 0.0) <= 0.0) and pg_val is not None:
                try:
                    val = float(pg_val)
                    if "CGPA" in str(pg_type).upper() or val <= 10.0:
                        pg_20 = round(((val * 10.0 - 60.0) / 40.0) * 20.0, 2) if val >= 6.0 else 0.0
                    else:
                        pg_20 = round(((val - 55.0) / 45.0) * 20.0, 2) if val >= 60.0 else 0.0
                except Exception:
                    pg_20 = 0.0

            if (pg_val is None or float(pg_val or 0.0) <= 0.0) and pg_20:
                try:
                    pg_val = round(((float(pg_20) / 20.0) * 45.0) + 55.0, 2)
                except Exception:
                    pg_val = float(pg_20)

            marks_a = float(pg_20) if pg_20 is not None else 0.0

            # Marks B: Entrance Exam Marks out of 30
            ent = c.get("entranceScore") if c.get("entranceScore") is not None else c.get("entranceExamScore")
            if ent is None and c.get("examinationScore150") is not None:
                try:
                    ent = round((float(c.get("examinationScore150")) / 150.0) * 30.0, 2)
                except Exception:
                    ent = 0.0
            marks_b = float(ent) if ent is not None else 0.0

            # Marks C: Interview Performance out of 50
            int_m = c.get("interviewMarks") if c.get("interviewMarks") is not None else c.get("score50")
            marks_c = float(int_m) if int_m is not None else 0.0

            # Total Marks (X = A + B + C)
            total_marks = round(marks_a + marks_b + marks_c, 2)

            # PhD Category: display format FT / PT(E) / PT(I)
            raw_mode = str(c.get("mode") or c.get("phdCategory") or c.get("studyMode") or c.get("mode_of_study") or "Full-Time").strip().upper()
            if "EXT" in raw_mode or "PT(E)" in raw_mode or "EXTERNAL" in raw_mode:
                phd_cat = "PT(E)"
            elif "INT" in raw_mode or "PT(I)" in raw_mode or "INTERNAL" in raw_mode:
                phd_cat = "PT(I)"
            elif "PART" in raw_mode:
                phd_cat = "PT(E)"
            else:
                phd_cat = "FT"

            # Caste / Category Claimed
            cat_claimed = str(c.get("caste") or c.get("category") or "GENERAL").strip().upper()
            if cat_claimed in ("OC", "OPEN", "OTHER"):
                cat_claimed = "GENERAL"

            ranked_cands.append({
                "source": c,
                "app_id": aid,
                "name": str(c.get("name") or "").strip().upper(),
                "department": dept,
                "phdCategory": phd_cat,
                "marksA": marks_a,
                "marksB": marks_b,
                "marksC": marks_c,
                "totalMarks": total_marks,
                "categoryClaimed": cat_claimed,
            })

        # University Merit Ranking Sort with Tie-Breakers:
        # 1. Total Marks desc
        # 2. Entrance Marks (B) desc
        # 3. Qualifying PG Marks (A) desc
        # 4. Interview Performance (C) desc
        # 5. Registration Number asc
        def sort_key(item):
            return (
                -float(item["totalMarks"]),
                -float(item["marksB"]),
                -float(item["marksA"]),
                -float(item["marksC"]),
                str(item["app_id"]),
            )

        sorted_cands = sorted(ranked_cands, key=sort_key)

        for idx, item in enumerate(sorted_cands):
            rank_num = idx + 1
            rank_label = f"Rank {int_to_roman(rank_num)}"

            if rank_num <= SHORTLIST_LIMIT_PER_DEPT:
                status_label = "Selected (S)"
                status_code = "S"
                cat_allotted = "GENERAL" if rank_num == 1 else item["categoryClaimed"]
            elif rank_num <= (SHORTLIST_LIMIT_PER_DEPT + WAITLIST_LIMIT_PER_DEPT):
                status_label = "Waitlist (W)"
                status_code = "W"
                cat_allotted = "-"
            else:
                status_label = "Not Selected (N)"
                status_code = "N"
                cat_allotted = "-"

            s_cid = get_canonical_candidate_id(item["app_id"], dept)
            final_shortlist_doc = {
                "candidateId": s_cid,
                "applicantId": item["app_id"],
                "app_id": item["app_id"],
                "regNo": item["app_id"],
                "name": item["name"],
                "department": dept,
                "departmentName": DEPARTMENT_FULL_NAMES.get(dept, dept),
                "academicYear": item["source"].get("academicYear") or "2026-2027",
                "phdCategory": item["phdCategory"],
                "mode": item["source"].get("mode") or "Full-Time",
                "academicDetails": item["source"].get("academicDetails") or item["source"].get("academic_details"),
                "academic_details": item["source"].get("academic_details") or item["source"].get("academicDetails"),
                "pg_mark_value": item["source"].get("pg_mark_value") or (item["source"].get("academicDetails") or {}).get("pg_mark_value"),
                "pg_mark_type": item["source"].get("pg_mark_type") or (item["source"].get("academicDetails") or {}).get("pg_mark_type") or "PERCENTAGE",
                "pg_marks_20": item["marksA"],
                "marksA": item["marksA"],
                "entranceScore": item["marksB"],
                "entranceExamScore": item["marksB"],
                "marksB": item["marksB"],
                "interviewMarks": item["marksC"],
                "score50": item["marksC"],
                "marksC": item["marksC"],
                "totalMarks": item["totalMarks"],
                "totalMeritScore": item["totalMarks"],
                "meritScore": item["totalMarks"],
                "rank": rank_label,
                "departmentRank": rank_num,
                "categoryClaimed": item["categoryClaimed"],
                "caste": item["categoryClaimed"],
                "categoryAllotted": cat_allotted,
                "status": status_label,
                "statusCode": status_code,
                "shortlistStatus": "Shortlisted",
                "shortlistingStatus": "Shortlisted",
                "attendance": "Present",
                "sign": "P",
                "updatedAt": now_iso,
            }

            # Upsert into shortlisted_candidates (scoped by composite candidateId or applicantId+department)
            existing_s = shortlisted_coll.find_one({
                "$or": [
                    {"candidateId": s_cid},
                    {"applicantId": item["app_id"], "department": dept},
                    {"app_id": item["app_id"], "department": dept},
                ]
            })
            if existing_s:
                shortlisted_coll.update_one({"_id": existing_s["_id"]}, {"$set": final_shortlist_doc})
            else:
                shortlisted_coll.insert_one({**final_shortlist_doc, "createdAt": now_iso})

            # Upsert into merit_rankings (scoped by composite candidateId)
            m_cid = s_cid
            merit_sync = {
                "candidateId": m_cid,
                "applicantId": item["app_id"],
                "department": dept,
                "meritScore": item["totalMarks"],
                "totalMeritScore": item["totalMarks"],
                "rank": rank_num,
                "departmentRank": rank_num,
                "shortlistStatus": "Shortlisted",
                "categoryAllotted": cat_allotted,
                "updatedAt": now_iso,
            }
            existing_m = merits_coll.find_one({
                "$or": [
                    {"candidateId": m_cid},
                    {"applicantId": item["app_id"], "department": dept},
                ]
            })
            if existing_m:
                merit_clean = {k: v for k, v in merit_sync.items() if k not in ("_id", "candidateId", "createdAt")}
                merits_coll.update_one({"_id": existing_m["_id"]}, {"$set": merit_clean})
            else:
                merit_insert = {k: v for k, v in merit_sync.items() if k != "_id"}
                merits_coll.update_one({"candidateId": m_cid}, {"$set": merit_insert, "$setOnInsert": {"createdAt": now_iso}}, upsert=True)

            # Update master candidate record
            candidates_coll.update_many(
                {"$or": [{"app_id": item["app_id"]}, {"applicantId": item["app_id"]}]},
                {"$set": {
                    "rank": rank_num,
                    "departmentRank": rank_num,
                    "totalMeritScore": item["totalMarks"],
                    "meritScore": item["totalMarks"],
                    "shortlistStatus": "Shortlisted",
                    "shortlistingCompleted": True,
                }}
            )

            all_shortlisted_records.append(final_shortlist_doc)

    # ─────────────────────────────────────────────────────────────────────────
    # STEP 6: STAGE 6: UPDATE PROCESS STATUS METRICS
    # ─────────────────────────────────────────────────────────────────────────
    status_doc = {
        "_id": "merit_shortlisting",
        "isCompleted": len(all_shortlisted_records) > 0,
        "completedAt": datetime.now(timezone.utc),
        "totalCandidates": len(candidate_list),
        "eligibleCount": len(eligible_candidates),
        "ineligibleCount": len(ineligible_candidates),
        "certApprovedCount": len(cert_approved_candidates),
        "interviewCompletedCount": len(interview_completed_candidates),
        "shortlistedCount": len(all_shortlisted_records),
        "updatedAt": now_iso,
    }
    status_coll.update_one({"_id": "merit_shortlisting"}, {"$set": status_doc}, upsert=True)

    # Automatically populate all shortlisted candidates into consolidated_collection in MongoDB
    try:
        from services.consolidated_service import sync_consolidated_collection_in_db
        sync_consolidated_collection_in_db(db)
    except Exception as ex:
        print(f"[PROGRESSION] Consolidated collection auto-sync warning: {ex}")

    return {
        "success": True,
        "timestamp": now_iso,
        "stages": {
            "stage1_candidatesList": {
                "total": len(candidate_list),
            },
            "stage2_eligibility": {
                "eligible": len(eligible_candidates),
                "ineligible": len(ineligible_candidates),
            },
            "stage3_certificateVerification": {
                "approved": len(cert_approved_candidates),
                "disqualified": len(cert_disqualified_candidates),
            },
            "stage4_interviewConduction": {
                "eligibleForInterview": len(cert_approved_candidates),
                "completed": len(interview_completed_candidates),
                "pending": len(interview_pending_candidates),
            },
            "stage5_shortlistedCandidates": {
                "totalShortlisted": len(all_shortlisted_records),
                "selected": sum(1 for r in all_shortlisted_records if r.get("statusCode") == "S"),
                "waitlist": sum(1 for r in all_shortlisted_records if r.get("statusCode") == "W"),
            },
            "stage6_consolidatedCollection": {
                "totalRecords": len(all_shortlisted_records),
            },
        },
    }
