from fastapi import HTTPException
import uuid
import random
import logging
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from app.models.schemas import PaymentCreateRequest, PaymentResponse
from app.utils.security import get_current_applicant
from app.database.connection import get_database
from app.config import calculate_application_fee
from app.services.email_service import send_application_confirmation_email, send_payment_success_email
from app.services.pdf_service import generate_payment_receipt_pdf

router = APIRouter(prefix="/api/payments", tags=["Payments"])

@router.post("/process", response_model=PaymentResponse)
def process_mock_payment(
    req: PaymentCreateRequest,
    current_user: dict = Depends(get_current_applicant)
):
    valid_methods = {"UPI", "DEBIT_CARD", "CREDIT_CARD", "NET_BANKING"}
    if req.payment_method not in valid_methods:
        raise HTTPException(status_code=400, detail=f"Invalid payment method. Choose from {valid_methods}")
        
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")

    # Find the target application in embedded applications
    app_idx = None
    app_doc = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == req.application_id or a.get("permanent_application_id") == req.application_id:
            app_idx = i
            app_doc = a
            break
            
    if not app_doc:
        raise HTTPException(status_code=404, detail="Application record not found.")
        
    actual_app_id = app_doc.get("application_id")
        
    # Check application eligibility status - strictly eligibility = ELIGIBLE and scrutiny_status = APPROVED
    elig_str = (app_doc.get("eligibility") or app_doc.get("system_eligibility") or ("ELIGIBLE" if app_doc.get("rule_eligible") else "")).strip().upper()
    scrutiny_str = (app_doc.get("scrutiny_status") or "").strip().upper()
    is_eligible = (elig_str == "ELIGIBLE")
    is_scrutiny_approved = scrutiny_str in ["APPROVED", "ELIGIBLE"]
    if not (is_eligible and is_scrutiny_approved):
        raise HTTPException(
            status_code=400,
            detail=f"Payment blocked: Fee payment is available ONLY after eligibility = ELIGIBLE and scrutiny_status = APPROVED. (Current for '{app_doc.get('department')}': eligibility='{elig_str or 'PENDING'}', scrutiny_status='{scrutiny_str or 'PENDING'}')"
        )
        
    # Check if already paid for this specific department application in embedded payments
    for existing_payment in applicant.get("payments", []):
        if (
            existing_payment.get("application_id") in [actual_app_id, app_doc.get("permanent_application_id")]
            and existing_payment.get("payment_type") != "ENTRANCE_EXAM"
            and existing_payment.get("payment_status") == "SUCCESSFUL"
        ):
            pay_dict = dict(existing_payment)
            pay_dict.pop("_id", None)
            return PaymentResponse(**pay_dict)
        
    now = datetime.utcnow()
    payment_id = f"PAY-{uuid.uuid4().hex[:8].upper()}"
    txn_id = f"TXN2026{random.randint(10000000, 99999999)}"
    ref_id = f"REF{random.randint(10000000, 99999999)}"
    
    # Fee is derived server-side from the applicant's stored category/gender/PwD.
    fee_amount = calculate_application_fee(
        category=applicant.get("category"),
        gender=applicant.get("gender"),
        pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
    )

    payment_doc = {
        "payment_id": payment_id,
        "applicant_id": applicant_id,
        "application_id": actual_app_id,
        "amount": fee_amount,
        "payment_method": req.payment_method,
        "transaction_id": txn_id,
        "payment_reference": ref_id,
        "payment_status": "SUCCESSFUL",
        "payment_type": "DEPARTMENT_FEE",
        "payment_type_label": "Department Application Fee",
        "receipt_title": "PH.D. APPLICATION FEE RECEIPT",
        "payment_date": now
    }
    
    # Push payment into applicant document and update the application status
    db.applicants.update_one(
        {"_id": applicant["_id"]},
        {
            "$push": {"payments": payment_doc},
            "$set": {
                f"applications.{app_idx}.status": "PAID",
                f"applications.{app_idx}.fee_status": "PAID",
                f"applications.{app_idx}.payment_status": "SUCCESSFUL",
                f"applications.{app_idx}.updated_at": now
            }
        }
    )

    # NOTE: Department ID generation is NO LONGER triggered here.
    # Per the required workflow, ID generation happens ONLY after:
    #   1. DI initial eligibility approval (di_decision = APPROVED)
    #   2. Student successful payment (fee_status = PAID)
    #   3. DI separate FINAL APPROVAL (final_approval = APPROVED)
    # The final approval endpoint (/api/admin/final-approval) handles ID generation.

    # Generate receipt PDF
    receipt_pdf_bytes = generate_payment_receipt_pdf(payment_doc, app_doc, applicant)
    receipt_filename = f"PTU_Department_Payment_Receipt_{actual_app_id}.pdf"

    # Send payment-success email with receipt attachment (graceful failure — never breaks payment)
    applicant_name = applicant.get("name", "Applicant")
    applicant_email = applicant.get("email", current_user.get("email"))
    dept_name = app_doc.get("department", "PhD Department")
    perm_app_id = app_doc.get("permanent_application_id", actual_app_id)
    payment_date_str = payment_doc.get("payment_date", datetime.utcnow()).strftime("%d-%m-%Y %H:%M:%S")

    try:
        send_payment_success_email(
            to_email=applicant_email,
            applicant_name=applicant_name,
            application_id=applicant_id,
            department_application_id=perm_app_id,
            department_name=dept_name,
            payment_method=req.payment_method,
            amount=fee_amount,
            transaction_id=txn_id,
            payment_reference=ref_id,
            payment_date=payment_date_str,
            pdf_attachment=receipt_pdf_bytes,
            pdf_filename=receipt_filename
        )
    except Exception as e:
        # Email failure must never break payment — log and continue
        logger = logging.getLogger("phd_admission")
        logger.error(f"Payment success email failed for applicant {applicant_id}: {e}")

    pay_dict = dict(payment_doc)
    return PaymentResponse(**pay_dict)

@router.post("/entrance-exam", response_model=PaymentResponse)
def process_entrance_exam_payment(
    req: PaymentCreateRequest,
    current_user: dict = Depends(get_current_applicant)
):
    """Deactivated: the entrance examination has NO separate fee.
    The department application fee (Rs.2,000 / Rs.1,000) already covers
    application and entrance processing. No new entrance transaction is
    ever created. Historical entrance-payment records are preserved.
    """
    raise HTTPException(
        status_code=400,
        detail="Entrance examination has no separate fee. The department application fee already covers application and entrance processing.",
    )

@router.get("/{application_id}", response_model=PaymentResponse)
def get_payment_details(
    application_id: str,
    current_user: dict = Depends(get_current_applicant)
):
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="No payment record found for this application.")

    for payment in applicant.get("payments", []):
        if payment.get("application_id") == application_id or payment.get("applicant_id") == applicant_id:
            # Match application_id exactly or check if application_id is associated
            if payment.get("application_id") == application_id:
                pay_dict = dict(payment)
                pay_dict.pop("_id", None)
                return PaymentResponse(**pay_dict)
                
    # Also check if application_id refers to permanent ID
    for app in applicant.get("applications", []):
        if app.get("permanent_application_id") == application_id:
            orig_id = app.get("application_id")
            for payment in applicant.get("payments", []):
                if payment.get("application_id") in [orig_id, application_id]:
                    pay_dict = dict(payment)
                    pay_dict.pop("_id", None)
                    return PaymentResponse(**pay_dict)
        
    raise HTTPException(status_code=404, detail="No payment record found for this application.")
