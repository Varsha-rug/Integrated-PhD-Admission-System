"""
candidate_mapper.py
===================
Maps and normalizes candidate documents across segregated collections in the FECI database:
  - candidates (Core Profile & Demographics)
  - applications (Department Applications, Entrance Score & Eligibility)
  - certificate_verifications (17-point Statutory Verification & Attendance)
  - interview_evaluations (Interview Rubric Criteria & Consensus Scoring)
  - merit_rankings (Composite Merit Score & Department Ranks)

Preserves relational integrity and guarantees 100% backward-compatibility for all API endpoints.
"""

CANDIDATES_COLLECTION = "candidates"
ELIGIBLE_COLLECTION = "candidates"


def get_candidates_collection(db):
    """
    Connect to MongoDB database 'feci' and return the primary candidates collection.
    Checks 'candidates' collection first, then falls back to 'candidate'.
    """
    if "candidates" in db.list_collection_names() and db["candidates"].count_documents({}) > 0:
        return db["candidates"]
    if "candidate" in db.list_collection_names() and db["candidate"].count_documents({}) > 0:
        return db["candidate"]
    return db["candidates"]


def get_applications_collection(db):
    return db["applications"]


def get_certificate_verifications_collection(db):
    return db["certificate_verifications"]


def get_interview_evaluations_collection(db):
    return db["interview_evaluations"]


def get_merit_rankings_collection(db):
    return db["merit_rankings"]


def get_shortlisted_candidates_collection(db):
    return db["shortlisted_candidates"]


def get_cleared_exam_dept_collection(db):
    return db["cleared_exam_can_dept"]


# MongoDB dept_code → UI department labels already used in the frontend
DEPT_CODE_TO_UI = {
    "CSE": "CSE",
    "CS": "CS",
    "IT": "IT",
    "ECE": "ECE",
    "EEE": "EEE",
    "CHE": "Chemical",
    "Chemical": "Chemical",
    "CIV": "Civil",
    "CE": "Civil",
    "Civil": "Civil",
    "ME": "Mechanical",
    "MEC": "Mechanical",
    "Mechanical": "Mechanical",
    "CHE": "CHE",
    "MAT": "MAT",
    "PHY": "PHY",
    "ENG": "ENG",
    "EI": "EI",
    "EIE": "EI",
}


def map_department(doc: dict) -> str:
    code = doc.get("dept_code") or doc.get("department") or doc.get("category") or ""
    code = str(code).strip()
    if code in DEPT_CODE_TO_UI:
        return DEPT_CODE_TO_UI[code]
    if code:
        return code
    dept_name = doc.get("dept")
    return str(dept_name).strip() if dept_name else "—"


def normalize_eligibility(val) -> str:
    if val is None or val == "":
        return "Pending"
    s = str(val).strip()
    u = s.upper().replace("_", " ")
    if u in ("ELIGIBLE", "E"):
        return "Eligible"
    if u in ("NOT ELIGIBLE", "INELIGIBLE", "NOT ELIGIBLE."):
        return "Not Eligible"
    if s in ("Eligible", "Not Eligible", "Pending"):
        return s
    return s


def _academic_year(doc: dict):
    year = doc.get("academicYear") or doc.get("academic_year")
    if year:
        return str(year)
    dept_id = str(doc.get("dept_id") or "")
    if len(dept_id) >= 2 and dept_id[:2].isdigit():
        return dept_id[:2]
    return None


def join_candidate_details(db, candidates):
    """
    Relational Joiner: Enriches base candidate profiles with data from the segregated tables:
      - applications (entrance score, eligibility, cutoff)
      - certificate_verifications (17-point verification, sign, remarks, audit lock)
      - interview_evaluations (rubric criteria sheets, member totals, consensus score50)
      - merit_rankings (merit score, department rank, shortlist status)
    Maintains relationships via foreign key 'candidateId' (and fallback applicantId).
    """
    if not candidates:
        return candidates

    cids = []
    app_ids = []
    for c in candidates:
        cid = c.get("candidateId")
        if cid:
            cids.append(cid)
        aid = c.get("applicantId") or c.get("applicant_id") or c.get("app_id")
        if aid:
            app_ids.append(aid)

    # 1. Applications
    try:
        apps_coll = db["applications"]
        apps = {}
        for a in apps_coll.find({"$or": [{"candidateId": {"$in": cids}}, {"applicantId": {"$in": app_ids}}]}):
            if a.get("candidateId"):
                apps[a["candidateId"]] = a
            if a.get("applicantId"):
                apps[a["applicantId"]] = a
                if a.get("department"):
                    apps[f"{a['applicantId']}::{a['department']}"] = a
                if a.get("dept_code"):
                    apps[f"{a['applicantId']}::{a['dept_code']}"] = a
    except Exception:
        apps = {}

    # 2. Certificate Verifications
    try:
        certs_coll = db["certificate_verifications"]
        certs = {}
        for cv in certs_coll.find({"$or": [{"candidateId": {"$in": cids}}, {"applicantId": {"$in": app_ids}}]}):
            if cv.get("candidateId"):
                certs[cv["candidateId"]] = cv
            if cv.get("applicantId"):
                certs[cv["applicantId"]] = cv
                if cv.get("department"):
                    certs[f"{cv['applicantId']}::{cv['department']}"] = cv
                if cv.get("dept_code"):
                    certs[f"{cv['applicantId']}::{cv['dept_code']}"] = cv
    except Exception:
        certs = {}

    # 3. Interview Evaluations
    try:
        evals_coll = db["interview_evaluations"]
        evals = {}
        for ie in evals_coll.find({"$or": [{"candidateId": {"$in": cids}}, {"applicantId": {"$in": app_ids}}]}):
            if ie.get("candidateId"):
                evals[ie["candidateId"]] = ie
            if ie.get("applicantId"):
                evals[ie["applicantId"]] = ie
                if ie.get("department"):
                    evals[f"{ie['applicantId']}::{ie['department']}"] = ie
                if ie.get("dept_code"):
                    evals[f"{ie['applicantId']}::{ie['dept_code']}"] = ie
    except Exception:
        evals = {}

    # 4. Merit Rankings
    try:
        merits_coll = db["merit_rankings"]
        merits = {}
        for mr in merits_coll.find({"$or": [{"candidateId": {"$in": cids}}, {"applicantId": {"$in": app_ids}}]}):
            if mr.get("candidateId"):
                merits[mr["candidateId"]] = mr
            if mr.get("applicantId"):
                merits[mr["applicantId"]] = mr
                if mr.get("department"):
                    merits[f"{mr['applicantId']}::{mr['department']}"] = mr
                if mr.get("dept_code"):
                    merits[f"{mr['applicantId']}::{mr['dept_code']}"] = mr
    except Exception:
        merits = {}

    merged_list = []
    for cand in candidates:
        cid = cand.get("candidateId") or str(cand.get("_id"))
        aid = cand.get("applicantId") or cand.get("applicant_id") or cand.get("app_id")
        cdept = cand.get("department") or cand.get("dept_code") or ""
        merged = dict(cand)

        # Merge Application details
        app = apps.get(f"{aid}::{cdept}") or apps.get(cid) or (apps.get(aid) if aid else None)
        if app:
            for k in ("applicationId", "entranceScore", "entranceExamScore", "cutoff", "eligibilityStatus", "eligibility"):
                if k in app and app[k] is not None:
                    merged[k] = app[k]

        # Merge Certificate Verification details
        cert = certs.get(f"{aid}::{cdept}") or certs.get(cid) or (certs.get(aid) if aid else None)
        if cert:
            if "sign" in cert and cert["sign"]:
                merged["sign"] = cert["sign"]
            if "remarks" in cert and cert["remarks"] is not None:
                merged["remarks"] = cert["remarks"]
            cert_obj = {
                "overallStatus": cert.get("overallStatus", "Pending"),
                "verifiedCount": cert.get("verifiedCount", 0),
                "totalEntries": cert.get("totalEntries", 17),
                "statuses": cert.get("statuses", {}),
                "isLocked": cert.get("isLocked", False),
                "locked": cert.get("locked", False),
                "notes": cert.get("notes", ""),
                "updatedAt": cert.get("updatedAt"),
            }
            merged["certificateVerification"] = cert_obj
            merged["certificate_verification"] = cert_obj

        # Merge Interview Evaluation details
        ie = evals.get(f"{aid}::{cdept}") or evals.get(cid) or (evals.get(aid) if aid else None)
        if ie:
            for k in ("interviewStatus", "interviewDate", "interviewNotes", "interviewMarks", "maxInterviewMarks"):
                if k in ie and ie[k] is not None:
                    merged[k] = ie[k]
            eval_obj = {
                "sheets": ie.get("sheets", {}),
                "pm1": ie.get("pm1_total") if ie.get("pm1_total") is not None else ie.get("pm1"),
                "pm2": ie.get("pm2_total") if ie.get("pm2_total") is not None else ie.get("pm2"),
                "researchDirector": ie.get("research_director_total") if ie.get("research_director_total") is not None else ie.get("researchDirector"),
                "associateDean": ie.get("associate_dean_total") if ie.get("associate_dean_total") is not None else ie.get("associateDean"),
                "hod": ie.get("hod_total") if ie.get("hod_total") is not None else ie.get("hod"),
                "director": ie.get("director_total") if ie.get("director_total") is not None else ie.get("director"),
                "combined": ie.get("combined") if ie.get("combined") is not None else ie.get("total"),
                "total": ie.get("combined") if ie.get("combined") is not None else ie.get("total"),
                "average": ie.get("average"),
                "score50": ie.get("score50"),
                "completedCount": ie.get("completedCount", 0),
                "allCompleted": ie.get("allCompleted", False),
                "remarks": ie.get("remarks", ""),
                "updatedAt": ie.get("updatedAt"),
            }
            merged["internalEvaluation"] = eval_obj
            merged["internal_evaluation"] = eval_obj

        # Merge Merit Ranking details
        mr = merits.get(cid) or (merits.get(aid) if aid else None)
        if mr:
            for k in ("meritScore", "totalMeritScore", "rank", "departmentRank", "categoryRank", "stateRank", "shortlistStatus", "shortlistingStatus", "shortlistingCompleted"):
                if k in mr and mr[k] is not None:
                    merged[k] = mr[k]

        merged_list.append(merged)

    return merged_list


def format_eligible_candidate(c: dict) -> dict:
    """Map one candidates document to the UI contract."""
    applicant_id = (
        c.get("app_id")
        or c.get("applicantId")
        or c.get("applicant_id")
        or (str(c.get("candidateId") or "").split("::")[0] or None)
        or str(c.get("_id"))
    )
    application_id = c.get("dept_id") or c.get("applicationId") or c.get("application_id")
    department = map_department(c)
    caste_raw = c.get("caste") or c.get("category")
    if caste_raw in ("SC", "ST", "SC/ST"):
        caste = "SC/ST"
    elif caste_raw in ("GE", "General", "GENERAL"):
        caste = "GENERAL"
    elif caste_raw in ("OBC", "MBC", "EWS", "Other"):
        caste = caste_raw
    elif caste_raw and caste_raw not in DEPT_CODE_TO_UI:
        caste = str(caste_raw).strip()
    else:
        caste = "GENERAL"

    eligibility = normalize_eligibility(c.get("eligibility") or c.get("eligibilityStatus"))
    entrance_score = c.get("entranceExamScore")
    if entrance_score is None:
        entrance_score = c.get("entranceScore")

    return {
        "_id": str(c.get("_id", "")),
        "candidateId": applicant_id,
        "applicantId": applicant_id,
        "applicant_id": applicant_id,
        "applicationId": application_id,
        "application_id": application_id,
        "dept_id": c.get("dept_id"),
        "name": c.get("name") or "—",
        "email": c.get("mail_id") or c.get("email") or "",
        "phone": c.get("phone_no") or c.get("phone") or "",
        "department": department,
        "departmentName": c.get("dept") or "",
        "dept_code": c.get("dept_code") or department,
        "category": caste,
        "caste": caste,
        "departmentCategory": department,
        "gender": c.get("gender") or None,
        "academicYear": _academic_year(c) or "—",
        "qualification": c.get("qualification") or "—",
        "remarks": c.get("remarks") if c.get("remarks") is not None else "",
        "sign": (c.get("sign") or "P").strip().upper(),
        "entranceScore": entrance_score,
        "entranceExamScore": entrance_score,
        "eligibilityStatus": eligibility,
        "interviewStatus": c.get("interviewStatus") or "Pending",
        "interviewMarks": c.get("interviewMarks"),
        "maxInterviewMarks": c.get("maxInterviewMarks"),
        "interviewDate": c.get("interviewDate"),
        "interviewNotes": c.get("interviewNotes", ""),
        "stateCategory": c.get("stateCategory"),
        "rank": c.get("rank"),
        "departmentRank": c.get("rank") or c.get("departmentRank"),
        "cutoff": c.get("cutoff"),
        "shortlistStatus": c.get("shortlistStatus"),
        "meritScore": c.get("meritScore") if c.get("meritScore") is not None else (c.get("totalMeritScore") if c.get("totalMeritScore") is not None else c.get("total_merit_score")),
        "totalMeritScore": c.get("meritScore") if c.get("meritScore") is not None else (c.get("totalMeritScore") if c.get("totalMeritScore") is not None else c.get("total_merit_score")),
        "shortlistingCompleted": c.get("shortlistingCompleted", False),
        "certificateVerification": c.get("certificateVerification") or c.get("certificate_verification") or None,
        "internalEvaluation": c.get("internalEvaluation") or c.get("internal_evaluation") or None,
        "mode": c.get("mode") or c.get("mode_of_study") or "Full-Time",
    }


def fetch_candidates(db, query=None, sort=None):
    """Fetch candidate records joined across segregated collections."""
    coll = get_candidates_collection(db)
    cursor = coll.find(query or {})
    if sort:
        cursor = cursor.sort(sort)
    else:
        cursor = cursor.sort([("app_id", 1), ("dept_code", 1)])
    raw_list = list(cursor)
    return join_candidate_details(db, raw_list)


def fetch_eligible_candidates(db, query=None, sort=None):
    """Fetch candidate records joined across segregated collections."""
    return fetch_candidates(db, query=query, sort=sort)
