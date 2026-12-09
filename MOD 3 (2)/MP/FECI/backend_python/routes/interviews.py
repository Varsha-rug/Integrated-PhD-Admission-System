def _trigger_shortlisted_sync():
    try:
        from services.progression_service import run_automatic_progression
        run_automatic_progression()
    except Exception as e:
        print(f"[WARN] Failed to auto-sync progression: {e}")
    try:
        from services.consolidated_service import sync_consolidated_collection_in_db
        sync_consolidated_collection_in_db()
    except Exception as e:
        print(f"[WARN] Failed to auto-sync consolidated collection: {e}")

from fastapi import APIRouter, HTTPException, Query
from models.schemas import (
    InterviewUpdate,
    BatchInterviewUpdate,
    InternalEvaluationUpdate,
    BatchInternalEvaluationUpdate,
)
from services.interview_service import (
    get_interview_candidates,
    get_interview_attendance_candidates,
    update_candidate_interview,
    batch_update_interview_marks,
    update_candidate_internal_evaluation,
    batch_update_internal_evaluation,
)

router = APIRouter()


@router.get("/")
def interviews_get(
    department: str = Query(default=None),
    search: str = Query(default=""),
):
    try:
        data = get_interview_candidates(filter_dept=department, search_query=search or "")
        return {"success": True, "data": data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to retrieve candidates from DB: {e}")


@router.get("/attendance")
def interviews_attendance_get(
    department: str = Query(default=None),
    search: str = Query(default=""),
):
    try:
        data = get_interview_attendance_candidates(filter_dept=department, search_query=search or "")
        return {"success": True, "data": data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to retrieve attendance candidates from DB: {e}")


@router.put("/{candidate_id}/marks")
def update_marks(candidate_id: str, body: InterviewUpdate):
    try:
        updated = update_candidate_interview(candidate_id, body.model_dump(exclude_none=False))
        _trigger_shortlisted_sync()
        return {
            "success": True,
            "message": "Interview details updated successfully.",
            "data": updated,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/batch-marks")
def batch_marks(body: BatchInterviewUpdate):
    try:
        updates_list = [item.model_dump() for item in body.updates]
        result = batch_update_interview_marks(updates_list)
        _trigger_shortlisted_sync()
        return {
            "success": True,
            "message": f"Updated interview details for {result['updatedCount']} candidates.",
            "data": result,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{candidate_id}/internal-evaluation")
def update_internal_evaluation(candidate_id: str, body: InternalEvaluationUpdate):
    try:
        updated = update_candidate_internal_evaluation(candidate_id, body.model_dump(exclude_none=False))
        _trigger_shortlisted_sync()
        return {
            "success": True,
            "message": "Internal evaluation marks updated successfully.",
            "data": updated,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{candidate_id}/internal-evaluation/{member}")
def update_member_internal_evaluation(candidate_id: str, member: str, body: InternalEvaluationUpdate):
    try:
        payload = body.model_dump(exclude_none=False)
        payload["member"] = member
        updated = update_candidate_internal_evaluation(candidate_id, payload)
        _trigger_shortlisted_sync()
        return {
            "success": True,
            "message": f"Internal evaluation for {member} updated successfully.",
            "data": updated,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/batch-internal-evaluation")
def batch_internal_evaluation(body: BatchInternalEvaluationUpdate):
    try:
        updates_list = [item.model_dump() for item in body.updates]
        result = batch_update_internal_evaluation(updates_list, member=body.member)
        _trigger_shortlisted_sync()
        return {
            "success": True,
            "message": f"Updated internal evaluation for {result['updatedCount']} candidates.",
            "data": result,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
