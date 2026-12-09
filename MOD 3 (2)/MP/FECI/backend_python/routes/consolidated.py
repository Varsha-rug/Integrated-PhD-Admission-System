"""
routes/consolidated.py
======================
FastAPI routes for Consolidated Collection / Consolidated Evaluation Sheet.
"""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, Response

from services.consolidated_service import (
    get_consolidated_evaluation_sheet,
    generate_consolidated_pdf,
    sync_consolidated_collection_in_db,
    is_test_candidate_doc,
    CONSOLIDATED_COLLECTION,
)

router = APIRouter()


@router.get("/")
@router.get("/data")
def get_consolidated_data(department: Optional[str] = Query(default=None)):
    """
    Returns dynamic department-wise consolidated evaluation sheet data
    including calculated totals, rankings, categories, and selection statuses.
    """
    try:
        data = get_consolidated_evaluation_sheet(department)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/sync")
def trigger_consolidated_sync(department: Optional[str] = Query(default=None)):
    """
    Synchronizes all shortlisted candidates into the consolidated_collection in MongoDB.
    """
    try:
        res = sync_consolidated_collection_in_db()
        return {"success": True, "message": "Consolidated collection synchronized successfully.", "data": res}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to synchronize consolidated collection: {e}")


@router.get("/records")
@router.get("/candidates")
def get_consolidated_records(department: Optional[str] = Query(default=None)):
    """
    Returns raw records from the consolidated_collection in MongoDB.
    """
    try:
        from database import get_feci_db
        from services.shortlisted_service import DEPT_MAP_TO_UI

        db = get_feci_db()
        coll = db[CONSOLIDATED_COLLECTION]
        if coll.count_documents({}) == 0:
            sync_consolidated_collection_in_db(db)

        query = {}
        if department and str(department).strip().upper() not in ("ALL", ""):
            ui_dept = DEPT_MAP_TO_UI.get(department, department)
            query["department"] = ui_dept

        docs = [d for d in coll.find(query) if not is_test_candidate_doc(d)]
        for d in docs:
            if "_id" in d:
                d["_id"] = str(d["_id"])
        return {"success": True, "count": len(docs), "data": docs}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch consolidated records: {e}")


@router.get("/pdf")
def get_consolidated_pdf_query(
    department: Optional[str] = Query(default="CSE"),
    download: bool = Query(default=False),
):
    """
    Streams the official Consolidated Evaluation Sheet as a PDF document.
    """
    try:
        dept_str = str(department or "CSE").strip()
        pdf_bytes = generate_consolidated_pdf(dept_str)

        safe_dept = dept_str.replace(" ", "_").replace("/", "_")
        filename = f"Consolidated_Evaluation_Sheet_{safe_dept}.pdf"
        disp = "attachment" if download else "inline"

        headers = {
            "Content-Disposition": f'{disp}; filename="{filename}"',
            "Content-Type": "application/pdf",
            "Cache-Control": "no-cache, no-store, must-revalidate",
        }
        return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate consolidated PDF: {e}")


@router.get("/department/{dept}/pdf")
def get_consolidated_pdf_path(
    dept: str,
    download: bool = Query(default=False),
):
    """
    Path-based endpoint to stream Consolidated Evaluation Sheet PDF for a given department.
    """
    return get_consolidated_pdf_query(department=dept, download=download)

