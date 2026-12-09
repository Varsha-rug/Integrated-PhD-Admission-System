from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Response, Query
from app.utils.security import get_current_applicant_optional, decode_access_token
from app.database.connection import get_database
from app.services.pdf_service import generate_payment_receipt_pdf

router = APIRouter(prefix="/api/receipts", tags=["Receipts"])

@router.get("/{application_id}")
def download_payment_receipt(
    application_id: str,
    token: Optional[str] = Query(None),
    credentials: Optional[dict] = Depends(get_current_applicant_optional)
):
    applicant_id = None
    if credentials:
        applicant_id = credentials.get("applicant_id")
    elif token:
        payload = decode_access_token(token)
        if payload:
            applicant_id = payload.get("sub")
            
    if not applicant_id:
        raise HTTPException(status_code=401, detail="Authentication token missing or invalid.")
        
    db = get_database()
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")
    
    app_doc = None
    for a in applicant.get("applications", []):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_doc = a
            break
            
    if not app_doc:
        raise HTTPException(status_code=404, detail="Application record not found.")
        
    actual_app_id = app_doc.get("application_id")
    perm_app_id = app_doc.get("permanent_application_id")
    valid_ids = [actual_app_id, perm_app_id, application_id]
    
    payment = None
    for p in applicant.get("payments", []):
        if (
            p.get("application_id") in valid_ids
            and p.get("payment_status") == "SUCCESSFUL"
            and p.get("payment_type") != "ENTRANCE_EXAM"
        ):
            payment = p
            break
            
    if not payment:
        for p in applicant.get("payments", []):
            if p.get("application_id") in valid_ids and p.get("payment_status") == "SUCCESSFUL":
                payment = p
                break
                
    if not payment:
        raise HTTPException(status_code=404, detail="No completed department application fee payment found for this application.")
        
    pdf_bytes = generate_payment_receipt_pdf(payment, app_doc, applicant)
    
    filename = f"PTU_Department_Payment_Receipt_{application_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename={filename}"
        }
    )

@router.get("/entrance-exam/{application_id}")
def download_entrance_exam_receipt(
    application_id: str,
    token: Optional[str] = Query(None),
    credentials: Optional[dict] = Depends(get_current_applicant_optional)
):
    """
    Downloads downloadable official Entrance Examination Fee Receipt in PDF format.
    """
    applicant_id = None
    if credentials:
        applicant_id = credentials.get("applicant_id")
    elif token:
        payload = decode_access_token(token)
        if payload:
            applicant_id = payload.get("sub")
            
    if not applicant_id:
        raise HTTPException(status_code=401, detail="Authentication token missing or invalid.")
        
    db = get_database()
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")
        
    app_doc = None
    for a in applicant.get("applications", []):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_doc = a
            break
            
    if not app_doc:
        raise HTTPException(status_code=404, detail="Application record not found.")
        
    valid_ids = [app_doc.get("application_id"), app_doc.get("permanent_application_id"), application_id]
    
    payment = None
    for p in applicant.get("payments", []):
        if (
            p.get("application_id") in valid_ids
            and p.get("payment_type") == "ENTRANCE_EXAM"
            and p.get("payment_status") == "SUCCESSFUL"
        ):
            payment = p
            break
            
    if not payment:
        raise HTTPException(status_code=404, detail="No completed entrance examination fee payment found for this application.")
        
    pdf_bytes = generate_payment_receipt_pdf(payment, app_doc, applicant)
    
    filename = f"PTU_Entrance_Exam_Receipt_{application_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename={filename}"
        }
    )
