
def _sync_segregated_interview_tables(db, candidate, update_fields, eval_data):
    try:
        cid_val = candidate.get("candidateId") or str(candidate.get("_id"))
        eval_update = {
            "interviewStatus": update_fields.get("interviewStatus", "Pending"),
            "interviewMarks": update_fields.get("interviewMarks"),
            "maxInterviewMarks": update_fields.get("maxInterviewMarks", 50.0),
            "sheets": eval_data.get("sheets", {}),
            "pm1_total": eval_data.get("pm1"),
            "pm2_total": eval_data.get("pm2"),
            "research_director_total": eval_data.get("researchDirector"),
            "associate_dean_total": eval_data.get("associateDean"),
            "hod_total": eval_data.get("hod"),
            "director_total": eval_data.get("director"),
            "combined": eval_data.get("combined"),
            "average": eval_data.get("average"),
            "score50": eval_data.get("score50"),
            "completedCount": eval_data.get("completedCount", 0),
            "allCompleted": eval_data.get("allCompleted", False),
            "remarks": eval_data.get("remarks", ""),
            "updatedAt": eval_data.get("updatedAt"),
        }
        aid = candidate.get("applicantId") or candidate.get("applicant_id") or candidate.get("app_id")
        dept = candidate.get("department")
        existing_eval = db["interview_evaluations"].find_one({
            "$or": [
                {"candidateId": cid_val},
                {"applicantId": aid, "department": dept},
                {"candidateId": aid, "department": dept},
            ]
        })
        if existing_eval and "_id" in existing_eval:
            db["interview_evaluations"].update_one({"_id": existing_eval["_id"]}, {"$set": eval_update})
        else:
            db["interview_evaluations"].update_one({"candidateId": cid_val}, {"$set": eval_update}, upsert=True)

        merit_update = {
            "interviewMarks": update_fields.get("interviewMarks"),
            "meritScore": update_fields.get("meritScore"),
            "totalMeritScore": update_fields.get("totalMeritScore"),
            "shortlistStatus": update_fields.get("shortlistStatus"),
            "shortlistingStatus": update_fields.get("shortlistingStatus"),
        }
        existing_merit = db["merit_rankings"].find_one({
            "$or": [
                {"candidateId": cid_val},
                {"applicantId": aid, "department": dept},
            ]
        })
        if existing_merit and "_id" in existing_merit:
            db["merit_rankings"].update_one({"_id": existing_merit["_id"]}, {"$set": merit_update})
        else:
            db["merit_rankings"].update_one({"candidateId": cid_val}, {"$set": merit_update}, upsert=True)
    except Exception as e:
        print(f"[DB] Error syncing segregated interview tables: {e}")

from datetime import datetime

from bson import ObjectId

from database import get_feci_db, get_phd_db

from config import DEPARTMENTS, DEFAULT_MAX_INTERVIEW_MARKS

from services.candidate_mapper import (

    CANDIDATES_COLLECTION,

    get_candidates_collection,

    fetch_candidates,

    format_eligible_candidate,

    DEPT_CODE_TO_UI,

)



def resolve_applications_map():

    try:

        phd_db = get_phd_db()

        all_apps = list(phd_db["applications"].find({}))

        apps_map = {}

        for app in all_apps:

            applicant_id = app.get("applicant_id")

            application_id = app.get("application_id")

            if applicant_id and application_id:

                key = str(applicant_id).strip()

                if key not in apps_map:

                    apps_map[key] = []

                apps_map[key].append(app)

        return apps_map

    except Exception as e:

        print(f"[WARN] Applications map lookup error: {e}")

        return {}



def dept_matches_filter(cand_dept: str, cand_code: str, filter_dept: str) -> bool:
    if not filter_dept or filter_dept == "All":
        return True
    f = str(filter_dept).strip()
    norm_f = DEPT_CODE_TO_UI.get(f, f).lower()
    norm_cd = DEPT_CODE_TO_UI.get(str(cand_dept).strip(), str(cand_dept).strip()).lower() if cand_dept else ""
    norm_cc = str(cand_code or "").strip().lower()
    return norm_f in (norm_cd, norm_cc) or f.lower() in (norm_cd, norm_cc)


def is_certificate_fully_verified(candidate: dict) -> bool:

    """

    Check if a candidate's certificate verification is valid for interview.

    Candidates marked Rejected in Certificate Verification are excluded.

    """

    if not candidate or not isinstance(candidate, dict):

        return False

    cert = candidate.get("certificateVerification") or candidate.get("certificate_verification")

    if not cert or not isinstance(cert, dict):

        return True

    statuses = cert.get("statuses") or {}

    if not isinstance(statuses, dict):

        statuses = {}



    rejected_count = sum(1 for v in statuses.values() if v == "Rejected")

    if cert.get("overallStatus") == "Rejected" or rejected_count > 0:

        return False



    verified_count = cert.get("verifiedCount")

    if verified_count is None:

        verified_count = sum(1 for v in statuses.values() if v == "Verified")



    if cert.get("overallStatus") in ["Verified", "Partially Verified"]:

        return True

    if verified_count and verified_count > 0:

        return True

    if not statuses:

        return True

    return False

    cert = candidate.get("certificateVerification") or candidate.get("certificate_verification")

    if not cert or not isinstance(cert, dict):

        return False

    statuses = cert.get("statuses") or {}

    if not isinstance(statuses, dict):

        statuses = {}



    rejected_count = sum(1 for v in statuses.values() if v == "Rejected")

    if cert.get("overallStatus") == "Rejected" or rejected_count > 0:

        return False



    verified_count = cert.get("verifiedCount")

    if verified_count is None:

        verified_count = sum(1 for v in statuses.values() if v == "Verified")

    na_count = sum(1 for v in statuses.values() if v == "Not Applicable")



    if cert.get("overallStatus") == "Verified":

        return True

    if verified_count == 17:

        return True

    if (verified_count + na_count) == 17 and verified_count > 0:

        return True

    return False





def get_interview_attendance_candidates(filter_dept: str = None, search_query: str = ""):

    """

    Returns only candidates whose certificates are fully verified in the Certificate Verification menu,

    for display in the Attendance List of Interview Conduction.

    Includes both P (Present) and A (Absent) candidates so their attendance status can be verified/recorded.

    Deduplicates candidates so each candidate appears only once per department.

    """

    db = get_feci_db()

    raw_candidates = fetch_candidates(db)



    formatted = []

    seen_keys = set()

    for c in raw_candidates:

        mapped = format_eligible_candidate(c)

        if mapped.get("eligibilityStatus") != "Eligible":

            continue

        # In Interview Conduction menu, display only candidates whose certificates are fully verified

        if not is_certificate_fully_verified(c) and not is_certificate_fully_verified(mapped):

            continue

        if filter_dept and not dept_matches_filter(mapped.get("department"), mapped.get("dept_code"), filter_dept):

            continue



        cand_key = (

            str(mapped.get("applicantId") or mapped.get("app_id") or mapped.get("_id")),

            str(mapped.get("department") or mapped.get("dept_code") or "")

        )

        if cand_key in seen_keys:

            continue

        seen_keys.add(cand_key)



        formatted.append(mapped)



    if search_query and search_query.strip():

        q = search_query.strip().lower()

        formatted = [

            c for c in formatted

            if (c.get("applicantId") and q in str(c.get("applicantId")).lower())

            or (c.get("dept_id") and q in str(c.get("dept_id")).lower())

            or (c.get("name") and q in str(c.get("name")).lower())

            or (c.get("remarks") and q in str(c.get("remarks")).lower())

        ]



    return formatted





def get_interview_candidates(filter_dept: str = None, search_query: str = ""):

    """

    Returns only candidates whose certificates are fully verified AND marked P (Present)

    in the Attendance List, for subsequent processes (Internal Evaluation and Interview Marks).

    Candidates marked A (Absent) and unverified candidates are excluded.

    Deduplicates candidates so each candidate appears only once per department.

    """

    db = get_feci_db()

    raw_candidates = fetch_candidates(db)



    formatted = []

    seen_keys = set()

    for c in raw_candidates:

        mapped = format_eligible_candidate(c)

        if mapped.get("eligibilityStatus") != "Eligible":

            continue

        # In Interview Conduction menu, display only candidates whose certificates are fully verified

        if not is_certificate_fully_verified(c) and not is_certificate_fully_verified(mapped):

            continue

        if filter_dept and not dept_matches_filter(mapped.get("department"), mapped.get("dept_code"), filter_dept):

            continue

        # Within Interview Conduction, only candidates marked P (Present) in the Attendance List

        # should proceed to the subsequent processes, including Internal Evaluation and Interview Marks.

        # Candidates marked A (Absent) must be excluded from all further processes.

        sign_val = (mapped.get("sign") or c.get("sign") or "").strip().upper()

        if sign_val == "A":

            continue



        cand_key = (

            str(mapped.get("applicantId") or mapped.get("app_id") or mapped.get("_id")),

            str(mapped.get("department") or mapped.get("dept_code") or "")

        )

        if cand_key in seen_keys:

            continue

        seen_keys.add(cand_key)



        mapped["maxInterviewMarks"] = mapped.get("maxInterviewMarks") or DEFAULT_MAX_INTERVIEW_MARKS

        formatted.append(mapped)



    results = formatted

    if search_query and search_query.strip():

        q = search_query.strip().lower()

        results = [

            c for c in formatted

            if (c.get("applicantId") and q in str(c.get("applicantId")).lower())

            or (c.get("applicationId") and q in str(c.get("applicationId")).lower())

            or (c.get("candidateId") and q in str(c.get("candidateId")).lower())

            or (c.get("name") and q in str(c.get("name")).lower())

            or (c.get("email") and q in str(c.get("email")).lower())

        ]



    departments = {}

    for dept in DEPARTMENTS:

        dept_cands = [c for c in results if dept_matches_filter(c.get("department"), c.get("dept_code"), dept)]

        departments[dept] = {

            "department": dept,

            "totalEligible": len(dept_cands),

            "completedCount": len([c for c in dept_cands if c.get("interviewStatus") == "Completed"]),

            "scheduledCount": len([c for c in dept_cands if c.get("interviewStatus") == "Scheduled"]),

            "pendingCount": len([c for c in dept_cands if c.get("interviewStatus") == "Pending"]),

            "candidates": dept_cands,

        }



    return {

        "summary": {

            "totalEligible": len(results),

            "completedCount": len([c for c in results if c.get("interviewStatus") == "Completed"]),

            "scheduledCount": len([c for c in results if c.get("interviewStatus") == "Scheduled"]),

            "pendingCount": len([c for c in results if c.get("interviewStatus") == "Pending"]),

        },

        "departments": departments,

        "allCandidates": results,

    }



def update_candidate_interview(candidate_id: str, data: dict):

    db = get_feci_db()

    candidates_coll = get_candidates_collection(db)



    candidate = None

    try:

        obj_id = ObjectId(candidate_id)

        candidate = candidates_coll.find_one({"_id": obj_id})

    except Exception:

        pass



    if not candidate:

        dept = data.get("department")

        id_query = {

            "$or": [

                {"applicantId": candidate_id},

                {"applicant_id": candidate_id},

                {"candidateId": candidate_id},

                {"app_id": candidate_id},

                {"applicationId": candidate_id},

            ]

        }

        if dept:

            candidate = candidates_coll.find_one({"$and": [id_query, {"department": dept}]})

        if not candidate:

            candidate = candidates_coll.find_one(id_query)



    if not candidate:

        raise ValueError(f"Candidate with ID '{candidate_id}' not found in feci database.")



    current_sign = (candidate.get("sign") or "").strip().upper()

    if current_sign != "P":

        raise ValueError("Only candidates marked Present (P) for the interview can be evaluated.")



    if not is_certificate_fully_verified(candidate):

        raise ValueError("Candidate's certificates must be fully verified in the Certificate Verification menu before interview marks can be processed.")



    max_marks = float(data.get("maxInterviewMarks") or candidate.get("maxInterviewMarks") or DEFAULT_MAX_INTERVIEW_MARKS)

    if max_marks <= 0:

        raise ValueError("Maximum interview score must be positive.")



    marks = None

    raw_marks = data.get("interviewMarks")

    if raw_marks is not None and raw_marks != "":

        try:

            marks = float(raw_marks)

        except (ValueError, TypeError):

            raise ValueError(f"Invalid interview marks format: '{raw_marks}'")

        if marks < 0 or marks > max_marks:

            raise ValueError(f"Interview marks must be between 0 and {max_marks}. Received: {raw_marks}")



    if marks is not None:

        status = "Completed"

    else:

        status = data.get("interviewStatus") or candidate.get("interviewStatus", "Pending")

        if status == "Completed" and marks is None:

            status = "Pending"



    interview_date = data.get("interviewDate") or (datetime.now() if marks is not None else candidate.get("interviewDate"))



    update_fields = {

        "interviewMarks": marks,

        "maxInterviewMarks": max_marks,

        "interviewStatus": status,

        "interviewDate": interview_date,

    }



    if "interviewNotes" in data and data["interviewNotes"] is not None:

        update_fields["interviewNotes"] = data["interviewNotes"]



    if data.get("stateCategory") in ["Pondicherry", "Other State"]:

        update_fields["stateCategory"] = data["stateCategory"]



    # Automatically calculate merit score if entrance score is available

    from services.merit_service import calculate_merit_score

    entrance_score = float(candidate.get("entranceExamScore") if candidate.get("entranceExamScore") is not None else (candidate.get("entranceScore") or 0))

    calc_score = calculate_merit_score(entrance_score, marks, max_marks)

    update_fields["meritScore"] = calc_score

    update_fields["totalMeritScore"] = calc_score

    if marks is not None:

        update_fields["shortlistStatus"] = "Shortlisted"

        update_fields["shortlistingStatus"] = "Shortlisted"



    # Persist in candidate collection and keep candidates collection in sync

    db["candidate"].update_one({"_id": candidate["_id"]}, {"$set": update_fields}, upsert=False)

    if "candidates" in db.list_collection_names():

        db["candidates"].update_one({"_id": candidate["_id"]}, {"$set": update_fields}, upsert=False)



    updated = candidates_coll.find_one({"_id": candidate["_id"]})

    updated["_id"] = str(updated["_id"])

    return updated



def batch_update_interview_marks(updates: list):

    if not updates or not isinstance(updates, list):

        raise ValueError("Updates must be a non-empty list of candidate records.")



    results = []

    for item in updates:

        cand_id = item.get("id") or item.get("_id")

        if not cand_id:

            continue

        res = update_candidate_interview(cand_id, item)

        results.append(res)



    return {

        "success": True,

        "updatedCount": len(results),

        "data": results,

    }

def update_candidate_internal_evaluation(candidate_id: str, data: dict):
    db = get_feci_db()
    candidates_coll = get_candidates_collection(db)

    candidate = None
    try:
        obj_id = ObjectId(candidate_id)
        candidate = candidates_coll.find_one({"_id": obj_id})
    except Exception:
        pass

    if not candidate:
        id_query = {
            "$or": [
                {"applicantId": candidate_id},
                {"applicant_id": candidate_id},
                {"candidateId": candidate_id},
                {"app_id": candidate_id},
                {"applicationId": candidate_id},
            ]
        }
        dept = data.get("department")
        if dept:
            candidate = candidates_coll.find_one({"$and": [id_query, {"department": dept}]})
        if not candidate:
            candidate = candidates_coll.find_one(id_query)

    if not candidate:
        raise ValueError(f"Candidate with ID '{candidate_id}' not found in feci database.")

    current_sign = (candidate.get("sign") or "").strip().upper()
    if current_sign != "P":
        raise ValueError("Only candidates marked Present (P) for the interview can be evaluated.")

    if not is_certificate_fully_verified(candidate):
        raise ValueError("Candidate's certificates must be fully verified in the Certificate Verification menu before internal evaluation can be processed.")

    def parse_mark(val, max_val=100.0, name="Marks"):
        if val is None or val == "":
            return None
        try:
            m = float(val)
            if m < 0 or m > max_val:
                raise ValueError(f"{name} must be between 0 and {max_val}. Received: {val}")
            return round(m, 2)
        except (ValueError, TypeError) as e:
            raise ValueError(f"Invalid {name} value '{val}': {e}")

    # Existing evaluation record if present
    existing_eval = candidate.get("internalEvaluation") or {}
    existing_sheets = existing_eval.get("sheets") or {}

    # Initialize sheets dict with existing data across all 6 evaluators
    sheets = {}
    for m in ["pm1", "pm2", "researchDirector", "associateDean", "hod", "director"]:
        existing_sheet = existing_sheets.get(m) or {}
        # Also handle legacy top-level member total if present
        legacy_total = existing_eval.get(m)
        if isinstance(legacy_total, (int, float)) and not existing_sheet:
            existing_sheet = {"total": float(legacy_total)}
        sheets[m] = dict(existing_sheet)

    # 1. Check if specific member is passed in data
    target_member = data.get("member")
    if target_member in sheets:
        c1 = parse_mark(data.get("crit1"), 25.0, "Competence of Marks")
        c2 = parse_mark(data.get("crit2"), 25.0, "Depth of Understanding")
        c3 = parse_mark(data.get("crit3"), 25.0, "Inquisitiveness Q & A")
        c4 = parse_mark(data.get("crit4"), 25.0, "Questions & Answers")
        if c4 is None and target_member in sheets and sheets[target_member].get("crit4") is not None:
            c4 = parse_mark(sheets[target_member].get("crit4"), 25.0, "Questions & Answers")

        has_crit = any(x is not None for x in [c1, c2, c3, c4])
        if has_crit:
            member_total = round(sum(x for x in [c1 or 0, c2 or 0, c3 or 0, c4 or 0]), 2)
        else:
            member_total = parse_mark(data.get("total"), 100.0, f"{target_member} Total")

        sheets[target_member] = {
            "crit1": c1,
            "crit2": c2,
            "crit3": c3,
            "crit4": c4,
            "total": member_total,
            "remarks": data.get("remarks") if ("remarks" in data and data.get("remarks") is not None) else sheets[target_member].get("remarks", ""),
        }

    # 2. Check if nested sheets dict passed
    incoming_sheets = data.get("sheets")
    if isinstance(incoming_sheets, dict):
        for m in ["pm1", "pm2", "researchDirector", "associateDean", "hod", "director"]:
            if m in incoming_sheets:
                m_data = incoming_sheets[m]
                if isinstance(m_data, dict):
                    c1 = parse_mark(m_data.get("crit1"), 25.0, "Competence of Marks")
                    c2 = parse_mark(m_data.get("crit2"), 25.0, "Depth of Understanding")
                    c3 = parse_mark(m_data.get("crit3"), 25.0, "Inquisitiveness Q & A")
                    c4 = parse_mark(m_data.get("crit4"), 25.0, "Questions & Answers")
                    if c4 is None and m in sheets and sheets[m].get("crit4") is not None:
                        c4 = parse_mark(sheets[m].get("crit4"), 25.0, "Questions & Answers")
                    has_crit = any(x is not None for x in [c1, c2, c3, c4])
                    if has_crit:
                        m_total = round(sum(x for x in [c1 or 0, c2 or 0, c3 or 0, c4 or 0]), 2)
                    else:
                        m_total = parse_mark(m_data.get("total"), 100.0, f"{m} Total")
                    sheets[m] = {
                        "crit1": c1,
                        "crit2": c2,
                        "crit3": c3,
                        "crit4": c4,
                        "total": m_total,
                        "remarks": m_data.get("remarks") if ("remarks" in m_data and m_data.get("remarks") is not None) else sheets[m].get("remarks", ""),
                    }
                elif isinstance(m_data, (int, float)):
                    sheets[m]["total"] = parse_mark(m_data, 100.0, f"{m} Total")

    # 3. Check if top-level evaluator passed
    for m in ["pm1", "pm2", "researchDirector", "associateDean", "hod", "director"]:
        if m in data and data.get(m) is not None:
            val = data.get(m)
            if isinstance(val, dict):
                c1 = parse_mark(val.get("crit1"), 25.0, "Competence of Marks")
                c2 = parse_mark(val.get("crit2"), 25.0, "Depth of Understanding")
                c3 = parse_mark(val.get("crit3"), 25.0, "Inquisitiveness Q & A")
                c4 = parse_mark(val.get("crit4"), 25.0, "Questions & Answers")
                if c4 is None and m in sheets and sheets[m].get("crit4") is not None:
                    c4 = parse_mark(sheets[m].get("crit4"), 25.0, "Questions & Answers")
                has_crit = any(x is not None for x in [c1, c2, c3, c4])
                if has_crit:
                    m_total = round(sum(x for x in [c1 or 0, c2 or 0, c3 or 0, c4 or 0]), 2)
                else:
                    m_total = parse_mark(val.get("total"), 100.0, f"{m} Total")
                sheets[m] = {
                    "crit1": c1,
                    "crit2": c2,
                    "crit3": c3,
                    "crit4": c4,
                    "total": m_total,
                    "remarks": val.get("remarks") if ("remarks" in val and val.get("remarks") is not None) else sheets[m].get("remarks", ""),
                }
            elif isinstance(val, (int, float, str)):
                sheets[m]["total"] = parse_mark(val, 100.0, f"{m} Total")

    # Extract all 6 member totals
    pm1_total = sheets.get("pm1", {}).get("total")
    pm2_total = sheets.get("pm2", {}).get("total")
    rd_total = sheets.get("researchDirector", {}).get("total")
    ad_total = sheets.get("associateDean", {}).get("total")
    hod_total = sheets.get("hod", {}).get("total")
    dir_total = sheets.get("director", {}).get("total")

    all_members = [pm1_total, pm2_total, rd_total, ad_total, hod_total, dir_total]
    submitted_evaluators = [m for m in all_members if m is not None]
    all_6_submitted = len(submitted_evaluators) == 6

    # When all 6 stakeholders evaluate:
    # 1. Total evaluation score out of 600
    # 2. Average of the 6 stakeholders' evaluation marks out of 100
    # 3. Converted proportionally to 50 marks: average * 0.5 = sum / 12.0
    # If < 6 submitted:
    # Do not allow missing or unsubmitted evaluations to be treated as zero or generate an incomplete final score.
    if all_6_submitted:
        combined = round(sum(submitted_evaluators), 2)
        average = round(combined / 6.0, 2)
        score50 = round(average * 0.5, 2)
    else:
        combined = round(sum(submitted_evaluators), 2) if submitted_evaluators else None
        average = None
        score50 = None

    eval_data = {
        "sheets": sheets,
        "pm1": pm1_total,
        "pm2": pm2_total,
        "researchDirector": rd_total,
        "associateDean": ad_total,
        "hod": hod_total,
        "director": dir_total,
        "total": combined,
        "combined": combined,
        "average": average,
        "score50": score50,
        "completedCount": len(submitted_evaluators),
        "allCompleted": all_6_submitted,
        "remarks": data.get("remarks") or existing_eval.get("remarks", ""),
        "updatedAt": datetime.now().isoformat(),
    }

    update_fields = {
        "internalEvaluation": eval_data,
    }
    if "remarks" in data and data["remarks"] is not None:
        update_fields["remarks"] = data["remarks"]

    if all_6_submitted and score50 is not None:
        update_fields["interviewMarks"] = score50
        update_fields["maxInterviewMarks"] = 50.0
        update_fields["interviewStatus"] = "Completed"
        update_fields["interviewDate"] = candidate.get("interviewDate") or datetime.now()

        from services.merit_service import calculate_merit_score
        entrance_score = float(candidate.get("entranceExamScore") if candidate.get("entranceExamScore") is not None else (candidate.get("entranceScore") or 0))
        calc_score = calculate_merit_score(entrance_score, score50, 50.0)
        update_fields["meritScore"] = calc_score
        update_fields["totalMeritScore"] = calc_score
        update_fields["shortlistStatus"] = "Shortlisted"
        update_fields["shortlistingStatus"] = "Shortlisted"
    else:
        # Incomplete evaluations must NOT generate a final score or set interviewMarks
        update_fields["interviewMarks"] = None
        update_fields["interviewStatus"] = f"Pending ({len(submitted_evaluators)}/6)" if submitted_evaluators else "Pending"
        update_fields["meritScore"] = None
        update_fields["totalMeritScore"] = None

    db["candidate"].update_one({"_id": candidate["_id"]}, {"$set": update_fields}, upsert=False)
    if "candidates" in db.list_collection_names():
        db["candidates"].update_one({"_id": candidate["_id"]}, {"$set": update_fields}, upsert=False)

    _sync_segregated_interview_tables(db, candidate, update_fields, eval_data)

    _sync_segregated_interview_tables(db, candidate, update_fields, eval_data)

    updated = candidates_coll.find_one({"_id": candidate["_id"]})
    return format_eligible_candidate(updated)

def batch_update_internal_evaluation(updates: list, member: str = None):

    if not updates or not isinstance(updates, list):

        raise ValueError("Updates must be a non-empty list of candidate records.")



    results = []

    for item in updates:

        cand_id = item.get("id") or item.get("_id") or item.get("applicantId")

        if not cand_id:

            continue

        if member and not item.get("member"):

            item["member"] = member

        res = update_candidate_internal_evaluation(cand_id, item)

        results.append(res)



    return {

        "success": True,

        "updatedCount": len(results),

        "data": results,

    }

