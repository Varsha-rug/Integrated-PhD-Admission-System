from fastapi import APIRouter, HTTPException
from services.progression_service import run_automatic_progression
from services.processing_service import process_candidates

router = APIRouter()


@router.post("")
@router.post("/")
def run_process():
    try:
        prog_result = run_automatic_progression()
        legacy_result = process_candidates()
        return {
            "success": True,
            "message": "Candidate progression and department-wise ranking completed successfully.",
            "data": {**legacy_result, "progression": prog_result},
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
