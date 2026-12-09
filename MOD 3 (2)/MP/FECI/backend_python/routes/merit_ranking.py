from fastapi import APIRouter, HTTPException, Query
from models.schemas import MeritRecalculateRequest
from services.merit_service import (
    generate_merit_rankings,
    reset_merit_shortlisting,
    is_shortlisting_completed,
)
from database import get_feci_db
from config import (
    DEFAULT_ENTRANCE_WEIGHT,
    DEFAULT_INTERVIEW_WEIGHT,
    SHORTLIST_LIMIT_PER_DEPT,
    WAITLIST_LIMIT_PER_DEPT,
)

router = APIRouter()

# In-memory config state (per process lifetime)
_config = {
    "entranceWeight": DEFAULT_ENTRANCE_WEIGHT,
    "interviewWeight": DEFAULT_INTERVIEW_WEIGHT,
    "shortlistLimit": SHORTLIST_LIMIT_PER_DEPT,
    "waitlistLimit": WAITLIST_LIMIT_PER_DEPT,
}


@router.get("/config")
def get_config():
    db = get_feci_db()
    is_completed = is_shortlisting_completed(db)
    return {
        "success": True,
        "data": {
            **_config,
            "shortlistingCompleted": is_completed,
        },
    }


@router.get("/")
def get_merit_ranking(
    entranceWeight: float = Query(default=None),
    interviewWeight: float = Query(default=None),
    shortlistLimit: int = Query(default=None),
    waitlistLimit: int = Query(default=None),
):
    try:
        cfg = {
            "entranceWeight": entranceWeight if isinstance(entranceWeight, (int, float)) else _config["entranceWeight"],
            "interviewWeight": interviewWeight if isinstance(interviewWeight, (int, float)) else _config["interviewWeight"],
            "shortlistLimit": shortlistLimit if isinstance(shortlistLimit, int) else _config["shortlistLimit"],
            "waitlistLimit": waitlistLimit if isinstance(waitlistLimit, int) else _config["waitlistLimit"],
        }
        # Read-only query: do NOT persist or auto-shortlist
        data = generate_merit_rankings(cfg, persist=False)
        return {"success": True, "data": data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/recalculate")
def recalculate(body: MeritRecalculateRequest):
    try:
        if body.entranceWeight is not None:
            _config["entranceWeight"] = body.entranceWeight
        if body.interviewWeight is not None:
            _config["interviewWeight"] = body.interviewWeight
        if body.shortlistLimit is not None:
            _config["shortlistLimit"] = body.shortlistLimit
        if body.waitlistLimit is not None:
            _config["waitlistLimit"] = body.waitlistLimit

        # Persist final shortlisting results to MongoDB feci.candidates
        from services.progression_service import run_automatic_progression
        run_automatic_progression()
        data = generate_merit_rankings(_config, persist=True)
        try:
            from services.consolidated_service import sync_consolidated_collection_in_db
            sync_consolidated_collection_in_db()
        except Exception as e:
            print(f"[WARN] Failed to auto-sync consolidated collection in recalculate: {e}")
        return {
            "success": True,
            "message": "Merit rankings and shortlists recalculated and persisted successfully to MongoDB.",
            "data": data,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/finalize")
def finalize():
    try:
        # Finalize and persist shortlists to MongoDB feci.candidates
        from services.progression_service import run_automatic_progression
        run_automatic_progression()
        data = generate_merit_rankings(_config, persist=True)
        try:
            from services.consolidated_service import sync_consolidated_collection_in_db
            sync_consolidated_collection_in_db()
        except Exception as e:
            print(f"[WARN] Failed to auto-sync consolidated collection in finalize: {e}")
        return {
            "success": True,
            "message": "Merit shortlisting finalized successfully and saved to MongoDB.",
            "data": data,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/reset")
def reset_shortlisting():
    try:
        result = reset_merit_shortlisting()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
