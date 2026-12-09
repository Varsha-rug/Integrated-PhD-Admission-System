"""
routes/email.py
===============
FastAPI routes for sending interview call-letter emails.

POST /api/email/send-call-letter
  → Sends individual call letter to a single candidate's email.
    Schedule shows the full department table with their row highlighted.

POST /api/email/send-admin-schedule
  → Sends the full department-wise schedule to the specified admin email.
"""

from fastapi import APIRouter, HTTPException
from models.schemas import (
    SendCallLetterRequest,
    SendAdminScheduleRequest,
    SendDeptListToHodRequest,
    BroadcastDeptCandidatesRequest,
    UpdateHodRequest,
)
from services.interview_service import get_interview_candidates
from services.email_service import (
    send_candidate_call_letter,
    send_admin_schedule,
    get_all_department_hods,
    get_department_hod,
    update_department_hod,
    send_dept_eligible_list_to_hod,
    send_all_dept_lists_to_hods,
    broadcast_dept_eligible_candidates,
    get_email_status_overview,
)
from database import get_feci_db
from bson import ObjectId
from services.candidate_mapper import ELIGIBLE_COLLECTION, format_eligible_candidate

router = APIRouter()


@router.post("/send-call-letter")
def api_send_call_letter(body: SendCallLetterRequest):
    """
    Send an interview call letter to a single candidate.
    Fetches candidate + their full department list from MongoDB,
    builds the HTML (with dept-wise table and candidate row highlighted),
    generates PDF, and sends both via SMTP.
    """
    try:
        db = get_feci_db()
        coll = db[ELIGIBLE_COLLECTION]

        # Resolve candidate by MongoDB _id or candidateId / applicantId
        candidate = None
        try:
            candidate = coll.find_one({"_id": ObjectId(body.candidate_id)})
        except Exception:
            pass
        if not candidate:
            candidate = coll.find_one({"app_id": body.candidate_id})
        if not candidate:
            candidate = coll.find_one({"candidateId": body.candidate_id})
        if not candidate:
            candidate = coll.find_one({"applicantId": body.candidate_id})
        if not candidate:
            raise HTTPException(status_code=404, detail=f"Candidate '{body.candidate_id}' not found.")

        candidate = format_eligible_candidate(candidate)
        dept = candidate.get("department", "")

        dept_candidates = []
        for c in coll.find({}):
            mapped = format_eligible_candidate(c)
            if mapped.get("department") == dept and mapped.get("eligibilityStatus") == "Eligible":
                dept_candidates.append(mapped)

        result = send_candidate_call_letter(candidate, dept_candidates)
        return {
            "success": True,
            "message": f"Call letter sent to {result['sent_to']} for {result['candidate']} ({result['applicant_id']}).",
            "data": result,
        }

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except EnvironmentError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Email sending failed: {e}")


@router.post("/send-admin-schedule")
def api_send_admin_schedule(body: SendAdminScheduleRequest):
    """
    Send the full department-wise interview schedule to an admin email.
    If department == 'All', all departments are included.
    Individual candidate personal data is NOT sent to candidates via this route.
    """
    try:
        db = get_feci_db()
        coll = db[ELIGIBLE_COLLECTION]

        from config import DEPARTMENTS

        if body.department and body.department != "All":
            dept_list = [body.department]
        else:
            dept_list = DEPARTMENTS

        all_formatted = [format_eligible_candidate(r) for r in coll.find({})]
        departments_data = {}
        for dept in dept_list:
            dept_cands = [
                r for r in all_formatted
                if r.get("department") == dept and r.get("eligibilityStatus") == "Eligible"
            ]
            if dept_cands:
                departments_data[dept] = dept_cands

        if not departments_data:
            raise HTTPException(status_code=404, detail="No eligible candidates found for the selected department(s).")

        result = send_admin_schedule(body.admin_email, departments_data)
        return {
            "success": True,
            "message": f"Department-wise schedule sent to {result['sent_to']} covering {len(result['departments'])} department(s), {result['total_candidates']} candidate(s).",
            "data": result,
        }

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except EnvironmentError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Email sending failed: {e}")


@router.get("/config")
def api_get_email_config():
    """Check current email service configuration."""
    from services.email_service import get_smtp_config, verify_email_service_configuration
    cfg = get_smtp_config()
    is_configured, status_message = verify_email_service_configuration()
    return {
        "configured": is_configured,
        "status": status_message,
        "host": cfg["host"],
        "port": cfg["port"],
        "user": cfg["user"] if cfg["is_configured"] else "(unconfigured/placeholder)",
        "sender": cfg["sender_name"],
    }


@router.post("/send-all-eligible")
def api_send_all_eligible():
    """
    Send interview call letters to all eligible candidates across all departments.
    Fetches each eligible candidate from MongoDB, generates dynamic call letters
    including certificate verification, interview schedule, research proposal guidelines,
    and required documents checklist, and sends to their registered email addresses.
    """
    try:
        from services.email_service import send_all_eligible_call_letters
        result = send_all_eligible_call_letters()
        return {
            "success": result.get("success", False),
            "message": result.get("message", "Processed email dispatch."),
            "data": result,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Bulk call letter sending failed: {e}")


# ── Director & HOD Workflow Endpoints ─────────────────────────────────────────

@router.get("/hods")
def api_get_hods():
    """Get all configured department HODs with delivery status."""
    try:
        data = get_email_status_overview()
        return {
            "success": True,
            "data": data,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch HODs: {e}")


@router.put("/hods/{department}")
def api_update_hod(department: str, body: UpdateHodRequest):
    """Update an HOD's email and details."""
    try:
        updated = update_department_hod(
            department=department,
            email=body.email,
            name=body.name,
            designation=body.designation,
        )
        return {
            "success": True,
            "message": f"Updated HOD details for {department}.",
            "data": updated,
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update HOD: {e}")


@router.post("/director/send-dept-list-to-hod")
def api_send_dept_list_to_hod(body: SendDeptListToHodRequest):
    """
    Director Action: Sends each department's eligible candidates list
    to the respective HOD's email address. Ensures the HOD receives ONLY their department's list.
    """
    try:
        result = send_dept_eligible_list_to_hod(
            department=body.department,
            hod_email=body.hod_email,
            hod_name=body.hod_name,
            notes=body.notes,
        )
        return {
            "success": result.get("success", False),
            "message": result.get("message", "Processed dispatch to HOD."),
            "data": result,
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to dispatch list to HOD: {e}")


@router.post("/director/send-all-lists-to-hods")
def api_send_all_lists_to_hods():
    """
    Director Bulk Action: Sends each department's eligible candidates list
    to all respective HODs. Each HOD receives only their own department's list.
    """
    try:
        result = send_all_dept_lists_to_hods()
        return {
            "success": result.get("success", False),
            "message": result.get("message", "Processed dispatch to all HODs."),
            "data": result,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to dispatch lists to all HODs: {e}")


@router.post("/hod/broadcast-dept-candidates")
def api_broadcast_dept_candidates(body: BroadcastDeptCandidatesRequest):
    """
    HOD Action: Broadcast interview call letters to all eligible candidates in the specified department.
    Sends to registered student emails and reports detailed delivery status.
    """
    try:
        result = broadcast_dept_eligible_candidates(department=body.department)
        return {
            "success": result.get("success", False),
            "message": result.get("message", f"Processed broadcast for {body.department}."),
            "data": result,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Broadcast failed for {body.department}: {e}")


@router.get("/status-overview")
def api_get_status_overview():
    """Get complete status overview of Director-to-HOD and HOD broadcast dispatches."""
    try:
        overview = get_email_status_overview()
        return {
            "success": True,
            "data": overview,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch status overview: {e}")


