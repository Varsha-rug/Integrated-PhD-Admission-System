from bson import ObjectId
from pymongo import UpdateOne
from database import get_feci_db
from config import (
    DEPARTMENTS,
    CASTE_CATEGORIES,
    STATE_CATEGORIES,
    DEFAULT_MAX_INTERVIEW_MARKS,
    DEFAULT_ENTRANCE_WEIGHT,
    DEFAULT_INTERVIEW_WEIGHT,
    SHORTLIST_LIMIT_PER_DEPT,
    WAITLIST_LIMIT_PER_DEPT,
)
from services.candidate_mapper import CANDIDATES_COLLECTION, fetch_candidates, format_eligible_candidate
from services.interview_service import is_certificate_fully_verified

def calculate_merit_score(
    entrance_score,
    interview_marks,
    max_interview_marks=DEFAULT_MAX_INTERVIEW_MARKS,
    entrance_weight=DEFAULT_ENTRANCE_WEIGHT,
    interview_weight=DEFAULT_INTERVIEW_WEIGHT,
):
    norm_entrance = min(100.0, max(0.0, float(entrance_score or 0)))
    entrance_part = (norm_entrance / 100.0) * float(entrance_weight)

    interview_part = 0.0
    if interview_marks is not None:
        try:
            norm_interview = min(float(max_interview_marks), max(0.0, float(interview_marks)))
            interview_part = (norm_interview / float(max_interview_marks)) * float(interview_weight)
        except (ValueError, TypeError):
            pass

    return round(entrance_part + interview_part, 2)

from datetime import datetime, timezone

PROCESS_STATUS_COLL = "process_status"


def is_shortlisting_completed(db) -> bool:
    """Check if merit shortlisting process has been completed successfully."""
    meta = db[PROCESS_STATUS_COLL].find_one({"_id": "merit_shortlisting"})
    if meta is not None:
        return bool(meta.get("isCompleted", False))
    return False


def set_shortlisting_completed(db, completed: bool, config: dict = None):
    """Set merit shortlisting process completion status."""
    db[PROCESS_STATUS_COLL].update_one(
        {"_id": "merit_shortlisting"},
        {"$set": {
            "isCompleted": completed,
            "completedAt": datetime.now(timezone.utc) if completed else None,
            "config": config or {},
        }},
        upsert=True
    )


def reset_merit_shortlisting():
    """Reset merit shortlisting status in MongoDB."""
    db = get_feci_db()
    set_shortlisting_completed(db, False)
    db[CANDIDATES_COLLECTION].update_many(
        {},
        {"$set": {
            "shortlistStatus": "Pending Interview",
            "shortlistingCompleted": False,
            "rank": None,
            "departmentRank": None,
        }}
    )
    return {"success": True, "message": "Merit shortlisting reset successfully."}


def generate_merit_rankings(config: dict = None, persist: bool = False):
    if config is None:
        config = {}

    entrance_weight = float(config.get("entranceWeight") if config.get("entranceWeight") is not None else DEFAULT_ENTRANCE_WEIGHT)
    interview_weight = float(config.get("interviewWeight") if config.get("interviewWeight") is not None else DEFAULT_INTERVIEW_WEIGHT)
    shortlist_limit = int(config.get("shortlistLimit") if config.get("shortlistLimit") is not None else SHORTLIST_LIMIT_PER_DEPT)
    waitlist_limit = int(config.get("waitlistLimit") if config.get("waitlistLimit") is not None else WAITLIST_LIMIT_PER_DEPT)

    db = get_feci_db()
    candidates_coll = db[CANDIDATES_COLLECTION]

    raw_candidates = fetch_candidates(db)
    is_completed_in_db = is_shortlisting_completed(db)
    is_completed = persist or is_completed_in_db

    processed = []
    for c in raw_candidates:
        mapped = format_eligible_candidate(c)
        if mapped.get("eligibilityStatus") != "Eligible":
            continue
        if not is_certificate_fully_verified(c) and not is_certificate_fully_verified(mapped):
            continue
        # Candidates marked Absent (A) must not proceed to any further admission process
        sign_val = (mapped.get("sign") or c.get("sign") or "").strip().upper()
        if sign_val == "A":
            continue
        entrance_score = mapped.get("entranceExamScore") if mapped.get("entranceExamScore") is not None else 0
        interview_marks = mapped.get("interviewMarks")
        max_interview_marks = mapped.get("maxInterviewMarks") or DEFAULT_MAX_INTERVIEW_MARKS

        merit_score = calculate_merit_score(
            entrance_score,
            interview_marks,
            max_interview_marks,
            entrance_weight,
            interview_weight,
        )

        processed.append({
            **mapped,
            "entranceExamScore": entrance_score,
            "maxInterviewMarks": max_interview_marks,
            "stateCategory": mapped.get("stateCategory") or "Pondicherry",
            "meritScore": merit_score,
        })

    department_rankings = {}
    updates_to_db = []
    total_shortlisted = 0
    total_waitlisted = 0
    total_pending_interview = 0
    total_not_shortlisted = 0

    for dept in DEPARTMENTS:
        dept_candidates = [c for c in processed if c.get("department") == dept]

        # Tie-breaker sort:
        # 1. Merit Score desc
        # 2. Entrance Exam Score desc
        # 3. Interview Marks desc
        # 4. Application ID asc
        def sort_key(cand):
            return (
                -float(cand.get("meritScore") or 0),
                -float(cand.get("entranceExamScore") or 0),
                -float(cand.get("interviewMarks") or 0),
                str(cand.get("applicationId") or cand.get("candidateId")),
            )

        sorted_dept = sorted(dept_candidates, key=sort_key)

        completed_rank_count = 0
        ranked_dept_candidates = []

        for c in sorted_dept:
            status = "Pending Interview"
            dept_rank = None

            has_interview = (c.get("interviewStatus") == "Completed" or c.get("interviewMarks") is not None)

            if has_interview:
                completed_rank_count += 1
                dept_rank = completed_rank_count

                if is_completed:
                    if dept_rank <= shortlist_limit:
                        status = "Shortlisted"
                        total_shortlisted += 1
                    elif dept_rank <= shortlist_limit + waitlist_limit:
                        status = "Waiting List"
                        total_waitlisted += 1
                    else:
                        status = "Not Shortlisted"
                        total_not_shortlisted += 1
                else:
                    # Not yet completed: do not automatically shortlist
                    status = "Pending Shortlisting"
            else:
                total_pending_interview += 1
                status = "Pending Interview"

            updated_c = dict(c)
            updated_c["departmentRank"] = dept_rank
            updated_c["rank"] = dept_rank
            updated_c["shortlistStatus"] = status
            ranked_dept_candidates.append(updated_c)

            if persist:
                updates_to_db.append(UpdateOne(
                    {"_id": ObjectId(c["_id"])},
                    {"$set": {
                        "meritScore": c["meritScore"],
                        "rank": dept_rank,
                        "departmentRank": dept_rank,
                        "shortlistStatus": status,
                        "shortlistingCompleted": True,
                    }}
                ))

        # Caste-wise sub-rankings
        caste_breakdown = {}
        for caste in CASTE_CATEGORIES:
            caste_candidates = [c for c in ranked_dept_candidates if c.get("caste") == caste]
            for idx, cand in enumerate(caste_candidates):
                cand["casteRank"] = (idx + 1) if cand.get("interviewMarks") is not None else None
            caste_breakdown[caste] = {
                "caste": caste,
                "totalCandidates": len(caste_candidates),
                "shortlistedCount": len([c for c in caste_candidates if c.get("shortlistStatus") == "Shortlisted"]),
                "candidates": caste_candidates,
            }

        # State-wise sub-rankings
        state_breakdown = {}
        for state_cat in STATE_CATEGORIES:
            state_candidates = [c for c in ranked_dept_candidates if c.get("stateCategory") == state_cat]
            for idx, cand in enumerate(state_candidates):
                cand["stateRank"] = (idx + 1) if cand.get("interviewMarks") is not None else None
            state_breakdown[state_cat] = {
                "stateCategory": state_cat,
                "totalCandidates": len(state_candidates),
                "shortlistedCount": len([c for c in state_candidates if c.get("shortlistStatus") == "Shortlisted"]),
                "candidates": state_candidates,
            }

        department_rankings[dept] = {
            "department": dept,
            "totalEligible": len(dept_candidates),
            "completedInterviews": len([c for c in dept_candidates if c.get("interviewMarks") is not None or c.get("interviewStatus") == "Completed"]),
            "pendingInterviews": len([c for c in dept_candidates if c.get("interviewMarks") is None and c.get("interviewStatus") != "Completed"]),
            "shortlistedCount": len([c for c in ranked_dept_candidates if c.get("shortlistStatus") == "Shortlisted"]),
            "waitingListCount": len([c for c in ranked_dept_candidates if c.get("shortlistStatus") == "Waiting List"]),
            "notShortlistedCount": len([c for c in ranked_dept_candidates if c.get("shortlistStatus") == "Not Shortlisted"]),
            "candidates": ranked_dept_candidates,
            "casteBreakdown": caste_breakdown,
            "stateBreakdown": state_breakdown,
        }

    if persist and updates_to_db:
        try:
            candidates_coll.bulk_write(updates_to_db)
            try:
                db["merit_rankings"].bulk_write(updates_to_db)
            except Exception as ex:
                print(f"[DB] Error updating merit_rankings: {ex}")
            set_shortlisting_completed(db, True, config)
        except Exception as e:
            print(f"[DB ERROR] Failed to persist merit rankings: {e}")

    # All candidates list with updated status
    all_updated_candidates = []
    for dept in DEPARTMENTS:
        all_updated_candidates.extend(department_rankings[dept]["candidates"])

    return {
        "summary": {
            "totalCandidates": len(processed),
            "shortlistedCount": total_shortlisted,
            "waitingListCount": total_waitlisted,
            "pendingInterviewCount": total_pending_interview,
            "notShortlistedCount": total_not_shortlisted,
            "shortlistingCompleted": is_completed,
            "weights": {
                "entranceWeight": entrance_weight,
                "interviewWeight": interview_weight,
            },
            "limits": {
                "shortlistLimit": shortlist_limit,
                "waitlistLimit": waitlist_limit,
            },
        },
        "departmentRankings": department_rankings,
        "allCandidates": all_updated_candidates,
    }
