from fastapi import APIRouter, Depends, HTTPException
from app.utils.security import get_current_applicant
from app.database.connection import get_database
from app.services.verification_service import evaluate_application_level_verification

router = APIRouter(prefix="/api/verification", tags=["Verification"])

@router.get("/{application_id}")
def get_verification_status(
    application_id: str,
    current_user: dict = Depends(get_current_applicant)
):
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant record not found.")

    app_doc = None
    for a in applicant.get("applications", []):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_doc = a
            break
            
    if not app_doc:
        raise HTTPException(status_code=404, detail="Application record not found.")
        
    docs = applicant.get("documents", [])
    doc_results = []
    for d in docs:
        doc_results.append({
            "document_id": d.get("document_id", ""),
            "document_type": d.get("document_type", ""),
            "verification_status": d.get("verification_status", "DOCUMENT_MISSING"),
            "verification_confidence": d.get("verification_confidence", 0.0),
            "verification_reason": d.get("verification_reason", ""),
            "extracted_text_available": d.get("extracted_text_available", True)
        })
        
    app_eval = evaluate_application_level_verification(doc_results)
    
    return {
        "application_id": application_id,
        "application_status": app_eval["application_status"],
        "summary_message": app_eval["summary_message"],
        "documents": doc_results
    }
