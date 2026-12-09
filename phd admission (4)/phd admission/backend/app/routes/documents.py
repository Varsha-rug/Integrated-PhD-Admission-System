import os
import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials
from app.utils.security import get_current_applicant, security_bearer, decode_access_token, VALID_ADMIN_ROLES
from app.database.connection import get_database
from app.services.verification_service import verify_single_document, evaluate_application_level_verification

router = APIRouter(prefix="/api/documents", tags=["Documents"])

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB

VALID_DOC_TYPES = {
    "UG_CERTIFICATE",
    "PG_DEGREE_CERTIFICATE",
    "PG_COURSE_COMPLETION_CERTIFICATE",
    "BIRTH_OR_HS_CERTIFICATE",
    "HSC_MARK_SHEET",
    "PG_MARK_SHEETS",
    "TC_CONDUCT_CERTIFICATE",
    "RESIDENCE_CERTIFICATE",
    "OBC_CERTIFICATE",
    "SC_CERTIFICATE",
    "ST_CERTIFICATE",
    "EWS_CERTIFICATE",
    "DISABILITY_CERTIFICATE",
    "COMMUNITY_CERTIFICATE",
    "RESEARCH_PROPOSAL",
    "RESEARCH_PUBLICATIONS",
    "NOC_CERTIFICATE",
    "EXPERIENCE_CERTIFICATE",
    "AICTE_AFFILIATION_PROOF",
    "OTHER_STATE_OBC_CERTIFICATE",
    "FN_SPONSORSHIP_CERTIFICATE",
    "PHOTOGRAPH",
    "SIGNATURE"
}

def get_media_type_for_file(filepath: str) -> str:
    ext = os.path.splitext(filepath)[1].lower()
    if ext == ".pdf":
        return "application/pdf"
    elif ext in [".jpg", ".jpeg"]:
        return "image/jpeg"
    elif ext == ".png":
        return "image/png"
    return "application/octet-stream"

def resolve_user_from_req(token: Optional[str], credentials: Optional[HTTPAuthorizationCredentials]):
    raw_token = None
    if credentials and credentials.credentials:
        raw_token = credentials.credentials
    elif token:
        raw_token = token
    if not raw_token:
        raise HTTPException(status_code=401, detail="Authentication token required.")
    payload = decode_access_token(raw_token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.")
    return payload

@router.get("/file/{document_id}")
def view_document_file(
    document_id: str,
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer)
):
    """
    Serves the uploaded PDF/JPG/JPEG/PNG file inline for browser preview/modal viewing.
    Strictly verifies ownership: applicants can ONLY view their own documents; Admins can view any document.
    """
    user = resolve_user_from_req(token, credentials)
    db = get_database()
    is_admin = (user.get("role") in VALID_ADMIN_ROLES)

    applicant = db.applicants.find_one({"documents.document_id": document_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Document record not found.")

    doc = None
    for d in applicant.get("documents", []):
        if d.get("document_id") == document_id:
            doc = d
            break

    if not doc:
        raise HTTPException(status_code=404, detail="Document record not found.")

    if not is_admin and applicant.get("applicant_id") != user.get("sub"):
        raise HTTPException(status_code=403, detail="Access denied. You cannot view another applicant's documents.")

    filepath = doc.get("storage_path")
    if not filepath or not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Document file does not exist on server.")
        
    media_type = get_media_type_for_file(filepath)
    orig_name = doc.get("original_filename", f"{document_id}.pdf")
    return FileResponse(
        filepath,
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{orig_name}"'}
    )

@router.get("/view/{document_type}")
def view_applicant_document_by_type(
    document_type: str,
    applicant_id: Optional[str] = Query(None),
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer)
):
    """
    View document by document type for logged-in applicant (or by applicant_id for admin).
    """
    user = resolve_user_from_req(token, credentials)
    db = get_database()
    is_admin = (user.get("role") in VALID_ADMIN_ROLES)

    target_aid = applicant_id if (is_admin and applicant_id) else user.get("sub")
    applicant = db.applicants.find_one({"applicant_id": target_aid})
    if not applicant:
        raise HTTPException(status_code=404, detail=f"Applicant '{target_aid}' not found.")

    target_dtype = document_type.strip().upper()
    doc = None
    for d in applicant.get("documents", []):
        if d.get("document_type") == target_dtype:
            doc = d
            break

    if not doc:
        raise HTTPException(status_code=404, detail=f"Document '{document_type}' not found for applicant '{target_aid}'.")
        
    filepath = doc.get("storage_path")
    if not filepath or not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="Document file does not exist on server.")
        
    media_type = get_media_type_for_file(filepath)
    orig_name = doc.get("original_filename", f"{document_type}.pdf")
    return FileResponse(
        filepath,
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{orig_name}"'}
    )

@router.post("/upload")
async def upload_qualification_document(
    application_id: str = Form(...),
    document_type: str = Form(...),
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_applicant)
):
    doc_type_clean = document_type.strip().upper()
    if doc_type_clean not in VALID_DOC_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid document type '{document_type}'.")
        
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported file format. Allowed formats: PDF, JPG, JPEG, PNG.")

    contents = await file.read()

    # Document-type-specific validation: Photograph and Signature are JPEG/JPG only with strict size limits
    if doc_type_clean == "PHOTOGRAPH":
        if ext not in (".jpg", ".jpeg"):
            raise HTTPException(status_code=400, detail="Photograph must be a JPEG/JPG image (.jpg or .jpeg).")
        max_photo_size = 100 * 1024  # 100 KB
        if len(contents) > max_photo_size:
            raise HTTPException(status_code=400, detail="Photograph file size exceeds maximum allowed limit of 100 KB.")
    elif doc_type_clean == "SIGNATURE":
        if ext not in (".jpg", ".jpeg"):
            raise HTTPException(status_code=400, detail="Specimen Signature must be a JPEG/JPG image (.jpg or .jpeg).")
        max_sig_size = 50 * 1024  # 50 KB
        if len(contents) > max_sig_size:
            raise HTTPException(status_code=400, detail="Specimen Signature file size exceeds maximum allowed limit of 50 KB.")
    elif len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="File size exceeds maximum allowed limit of 10MB.")
        
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    # Save file securely inside applicant-specific folder
    student_folder = os.path.join(UPLOAD_DIR, applicant_id)
    os.makedirs(student_folder, exist_ok=True)
    random_filename = f"{uuid.uuid4().hex}{ext}"
    filepath = os.path.join(student_folder, random_filename)
    with open(filepath, "wb") as f:
        f.write(contents)
        
    # Run Level 1 Document Verification
    single_res = verify_single_document(filepath, doc_type_clean)
    
    doc_id = f"DOC-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.utcnow()
    
    # Build new document record
    doc_entry = {
        "document_id": doc_id,
        "applicant_id": applicant_id,
        "application_id": application_id,
        "document_type": doc_type_clean,
        "original_filename": file.filename,
        "storage_path": filepath,
        "verification_status": single_res["verification_status"],
        "verification_reason": single_res["verification_reason"],
        "verification_confidence": single_res["verification_confidence"],
        "uploaded_at": now
    }

    # Remove existing doc with same document_type if present, then add new doc
    db.applicants.update_one(
        {"applicant_id": applicant_id},
        {"$pull": {"documents": {"document_type": doc_type_clean}}}
    )
    db.applicants.update_one(
        {"applicant_id": applicant_id},
        {"$push": {"documents": doc_entry}}
    )

    # Re-fetch applicant to evaluate overall document verification status
    applicant = db.applicants.find_one({"applicant_id": applicant_id}) or {}
    all_docs = applicant.get("documents", [])
    doc_results = [
        {
            "document_type": d.get("document_type"),
            "verification_status": d.get("verification_status", "VERIFIED")
        }
        for d in all_docs
    ]

    app_eval = evaluate_application_level_verification(doc_results)
    new_app_status = app_eval["application_status"]

    # Update all applications embedded inside this applicant
    for i, app in enumerate(applicant.get("applications", [])):
        db.applicants.update_one(
            {"applicant_id": applicant_id},
            {"$set": {
                f"applications.{i}.status": new_app_status,
                f"applications.{i}.updated_at": now
            }}
        )
    
    return {
        "document_id": doc_id,
        "application_id": application_id,
        "document_type": doc_type_clean,
        "original_filename": file.filename,
        "verification_status": single_res["verification_status"],
        "verification_reason": single_res["verification_reason"],
        "verification_confidence": single_res["verification_confidence"],
        "application_status": new_app_status,
        "summary_message": app_eval["summary_message"]
    }

@router.get("/checklist/{application_id}")
def get_dynamic_document_checklist(
    application_id: str,
    current_user: dict = Depends(get_current_applicant)
):
    """
    Returns the full PTU Certificate Verification Checklist dynamically evaluated
    for the candidate's profile (16 items per official PTU checklist).
    """
    db = get_database()
    applicant_id = current_user["applicant_id"]

    applicant = db.applicants.find_one({"applicant_id": applicant_id}) or {}
    academic = applicant.get("academic_details") or {}

    # Check if applicant has this application (or default)
    app_doc = None
    for a in applicant.get("applications", []):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_doc = a
            break
    if not app_doc:
        app_doc = {"application_id": application_id, "applicant_id": applicant_id}

    # --- Candidate Profile Flags ---
    state_str = str(applicant.get("state_ut_os", "")).lower()
    category_str = str(applicant.get("category", "GE")).upper().strip()
    mode_str = str(applicant.get("mode_of_study", "Full-Time")).upper().strip()
    fn_cat = bool(applicant.get("fn_category", False))
    mobile = applicant.get("mobile_number", "")

    is_puducherry = (
        "puducherry" in state_str or
        state_str.strip() in ["py", "pondy", "puducherry (ut)", "puducherry state (ut)"]
    )
    is_other_state = not is_puducherry
    is_part_time = ("PART" in mode_str)
    is_full_time = not is_part_time

    # Category checks
    obc_cats = {"OBC", "OBC-NCL", "OS-OBC"}
    sc_cats = {"SC", "OS-SC/ST"}
    st_cats = {"ST", "OS-SC/ST"}
    ph_cats = {"PH", "PWD", "DIVYANG"}
    ff_cats = {"FF", "FREEDOM FIGHTER"}
    ex_cats = {"EX-SERVICEMAN", "EX-SERVICEMEN", "ESM"}
    sports_cats = {"SPORTS"}
    ews_cats = {"EWS"}
    community_cats = {"BCM", "MBC", "EBC", "BT", "OS-MBC"}

    is_obc = category_str in obc_cats
    is_sc = category_str in sc_cats
    is_st = category_str in st_cats
    is_ph = category_str in ph_cats
    is_ews = category_str in ews_cats
    is_ff = category_str in ff_cats
    is_ex = category_str in ex_cats
    is_sports = category_str in sports_cats
    is_community_cert_needed = (category_str in community_cats or is_obc or is_sc or is_st or is_ph or is_ews or is_ff or is_ex or is_sports) and category_str not in {"GE", "GENERAL", "OPEN"}
    other_state_obc = is_other_state and is_obc

    # AICTE affiliation: Part-Time candidates only, and only if from AICTE-affiliated institute
    # We don't have the institute type stored, so we show it as conditional for part-time
    aicte_applicable = is_part_time

    # UG/PG qualifications
    ug_degree = str(academic.get("ug_degree", "UG Degree")).strip()
    pg_degree = str(academic.get("pg_degree", "PG Degree")).strip()

    # Uploaded documents lookup - strictly isolated to current authenticated applicant_id
    uploaded_docs = {d.get("document_type"): d for d in applicant.get("documents", [])}

    checklist = []

    def make_item(doc_type, title, description, requirement_level, condition_description=None,
                  ptu_constraints=None, section="GENERAL"):
        doc = uploaded_docs.get(doc_type)
        doc_id = doc.get("document_id") if doc else None
        return {
            "document_type": doc_type,
            "title": title,
            "description": description,
            "requirement_level": requirement_level,      # REQUIRED / OPTIONAL / NOT_APPLICABLE
            "condition_description": condition_description,
            "ptu_constraints": ptu_constraints,
            "section": section,
            "is_required": (requirement_level == "REQUIRED"),
            "is_uploaded": bool(doc),
            "document_id": doc_id,
            "filename": doc.get("original_filename") if doc else None,
            "file_url": f"/api/documents/file/{doc_id}" if doc_id else None,
            "verification_status": doc.get("verification_status") if doc else None,
            "verification_reason": doc.get("verification_reason") if doc else None,
            "uploaded_at": str(doc.get("uploaded_at")) if (doc and doc.get("uploaded_at")) else None
        }

    # =========================================================
    # SECTION 1: PERSONAL / BASIC DOCUMENTS
    # =========================================================

    # Item 1: High School / H.S. Certificate / Birth Certificate
    checklist.append(make_item(
        doc_type="BIRTH_OR_HS_CERTIFICATE",
        title="High School / Higher Secondary Certificate / Birth Certificate",
        description="Required for verification of Date of Birth. Upload your 10th Standard certificate or official birth certificate.",
        requirement_level="REQUIRED",
        condition_description="Applicable to all candidates",
        ptu_constraints="PTU Item 1: High School/Higher Secondary Certificate/Birth Certificate for verification of Date of Birth",
        section="PERSONAL"
    ))

    # Item 1a: Passport-size Photograph
    checklist.append(make_item(
        doc_type="PHOTOGRAPH",
        title="Passport-size Photograph",
        description="Recent passport-size color photograph in JPEG/JPG format. Maximum file size: 100 KB.",
        requirement_level="REQUIRED",
        condition_description="REQUIRED — All candidates must upload a passport-size photograph (JPEG/JPG, max 100 KB)",
        ptu_constraints="Photograph: JPEG/JPG only, maximum 100 KB",
        section="PERSONAL"
    ))

    # Item 1b: Specimen Signature
    checklist.append(make_item(
        doc_type="SIGNATURE",
        title="Specimen Signature",
        description="Candidate's specimen signature in JPEG/JPG format. Maximum file size: 50 KB.",
        requirement_level="REQUIRED",
        condition_description="REQUIRED — All candidates must upload a specimen signature (JPEG/JPG, max 50 KB)",
        ptu_constraints="Signature: JPEG/JPG only, maximum 50 KB",
        section="PERSONAL"
    ))

    # =========================================================
    # SECTION 2: ACADEMIC DOCUMENTS
    # =========================================================

    # Item 2: H.Sc. Mark Sheet
    checklist.append(make_item(
        doc_type="HSC_MARK_SHEET",
        title="H.Sc. Mark Sheet (10+2 / Intermediate)",
        description="Higher Secondary Certificate / 10+2 consolidated mark statement.",
        requirement_level="REQUIRED",
        condition_description="Required for all candidates",
        ptu_constraints="PTU Item 2: H.Sc. Mark Sheet",
        section="ACADEMIC"
    ))

    # Item 3: UG Degree Certificate
    checklist.append(make_item(
        doc_type="UG_CERTIFICATE",
        title=f"{ug_degree} Degree Certificate (B.E. / B.Tech / B.Sc / B.A)",
        description=f"Your UG qualifying degree convocation certificate: {ug_degree}.",
        requirement_level="REQUIRED",
        condition_description="Required according to candidate's UG qualification",
        ptu_constraints=f"PTU Item 3: B.E./B.Tech/B.Sc/B.A Degree Certificate — upload your {ug_degree} certificate",
        section="ACADEMIC"
    ))

    # Item 4: PG Degree Certificate
    pg_doc = uploaded_docs.get("PG_DEGREE_CERTIFICATE") or uploaded_docs.get("PG_COURSE_COMPLETION_CERTIFICATE")
    pg_doc_id = pg_doc.get("document_id") if pg_doc else None
    checklist.append({
        "document_type": "PG_DEGREE_CERTIFICATE",
        "title": f"{pg_degree} Degree Certificate (M.E. / M.Tech / M.Sc / M.C.A / M.A)",
        "description": f"Your PG qualifying degree certificate: {pg_degree}. If final degree is pending, upload Course Completion Certificate.",
        "requirement_level": "REQUIRED",
        "condition_description": "Required according to candidate's PG qualification",
        "ptu_constraints": f"PTU Item 4: M.E./M.Tech./M.Sc/MCA/M.A Degree Certificate — upload your {pg_degree} certificate or provisional certificate",
        "section": "ACADEMIC",
        "is_required": True,
        "is_uploaded": bool(pg_doc),
        "document_id": pg_doc_id,
        "filename": pg_doc.get("original_filename") if pg_doc else None,
        "file_url": f"/api/documents/file/{pg_doc_id}" if pg_doc_id else None,
        "verification_status": pg_doc.get("verification_status") if pg_doc else None,
        "verification_reason": pg_doc.get("verification_reason") if pg_doc else None,
        "uploaded_at": str(pg_doc.get("uploaded_at")) if (pg_doc and pg_doc.get("uploaded_at")) else None
    })

    # Item 5: PG Mark Sheets
    checklist.append(make_item(
        doc_type="PG_MARK_SHEETS",
        title="PG Mark Sheets (All Semesters / Consolidated Statement)",
        description="All semester-wise PG mark statements or consolidated PG mark sheet.",
        requirement_level="REQUIRED",
        condition_description="Required for all candidates",
        ptu_constraints="PTU Item 5: PG Mark Sheets",
        section="ACADEMIC"
    ))

    # Item 6: Transfer Certificate & Conduct Certificate
    checklist.append(make_item(
        doc_type="TC_CONDUCT_CERTIFICATE",
        title="Transfer Certificate & Conduct Certificate",
        description="TC and Conduct Certificate from the last institution attended. If issued as separate documents, combine and upload as one file or upload the TC (conduct certificate will be cross-verified).",
        requirement_level="REQUIRED",
        condition_description="Required for all candidates",
        ptu_constraints="PTU Item 6: Transfer Certificate & Conduct Certificate",
        section="ACADEMIC"
    ))

    # =========================================================
    # SECTION 3: OTHER REQUIRED DOCUMENTS
    # =========================================================

    # Item 7: Residence Certificate (Puducherry UT claim)
    if is_puducherry:
        res_level = "REQUIRED"
        res_condition = "REQUIRED — Candidate has claimed Puducherry U.T. regional status"
        res_constraint = "PTU Item 7: Residence Certificate to claim Puducherry U.T. — must be endorsed/obtained on or after 24.08.2021"
    else:
        res_level = "NOT_APPLICABLE"
        res_condition = "NOT APPLICABLE — Candidate has not claimed Puducherry U.T. regional status"
        res_constraint = "PTU Item 7: Residence Certificate is only required for candidates claiming Puducherry U.T. regional status"

    checklist.append(make_item(
        doc_type="RESIDENCE_CERTIFICATE",
        title="Residence Certificate (Puducherry U.T. Claim)",
        description="Residence Certificate for Puducherry U.T. regional quota claim. Must be endorsed/obtained on or after 24.08.2021.",
        requirement_level=res_level,
        condition_description=res_condition,
        ptu_constraints=res_constraint,
        section="CONDITIONAL"
    ))

    # Item 8: Community / Freedom Fighter / Ex-Serviceman / PH / Sports Certificates
    if is_community_cert_needed:
        comm_level = "REQUIRED"
        if is_ph:
            comm_title = "Person with Disabilities (PH/PWD) Certificate"
            comm_desc = "Disability certificate issued by certified District Medical Board."
            comm_condition = "REQUIRED — Candidate has claimed PH/Person with Disabilities category"
            comm_dtype = "DISABILITY_CERTIFICATE"
        elif is_obc:
            comm_title = "OBC Community Certificate"
            comm_desc = "OBC Non-Creamy Layer certificate issued by competent revenue authority."
            comm_condition = "REQUIRED — Candidate has claimed OBC category"
            comm_dtype = "OBC_CERTIFICATE"
        elif is_sc:
            comm_title = "SC Community Certificate"
            comm_desc = "Scheduled Caste certificate issued by competent revenue authority."
            comm_condition = "REQUIRED — Candidate has claimed SC category"
            comm_dtype = "SC_CERTIFICATE"
        elif is_st:
            comm_title = "ST Community Certificate"
            comm_desc = "Scheduled Tribe certificate issued by competent revenue authority."
            comm_condition = "REQUIRED — Candidate has claimed ST category"
            comm_dtype = "ST_CERTIFICATE"
        elif is_ews:
            comm_title = "EWS Income and Asset Certificate"
            comm_desc = "EWS certificate valid for current financial year from competent authority."
            comm_condition = "REQUIRED — Candidate has claimed EWS category"
            comm_dtype = "EWS_CERTIFICATE"
        elif is_ff:
            comm_title = "Freedom Fighter Certificate"
            comm_desc = "Freedom Fighter dependent certificate from competent authority."
            comm_condition = "REQUIRED — Candidate has claimed Freedom Fighter category"
            comm_dtype = "COMMUNITY_CERTIFICATE"
        elif is_ex:
            comm_title = "Ex-Serviceman Certificate"
            comm_desc = "Ex-Serviceman / Defence certificate from competent authority."
            comm_condition = "REQUIRED — Candidate has claimed Ex-Serviceman category"
            comm_dtype = "COMMUNITY_CERTIFICATE"
        elif is_sports:
            comm_title = "Sports Certificate"
            comm_desc = "Sports achievement certificate from recognized sports body."
            comm_condition = "REQUIRED — Candidate has claimed Sports category"
            comm_dtype = "COMMUNITY_CERTIFICATE"
        else:
            comm_title = f"{category_str} Category / Community Certificate"
            comm_desc = f"Proof of {category_str} reserved category claim issued by competent authority."
            comm_condition = f"REQUIRED — Candidate has claimed {category_str} category"
            comm_dtype = "COMMUNITY_CERTIFICATE"

        checklist.append(make_item(
            doc_type=comm_dtype,
            title=comm_title,
            description=comm_desc,
            requirement_level=comm_level,
            condition_description=comm_condition,
            ptu_constraints="PTU Item 8: Community / Freedom Fighter / Ex-Serviceman / Person with Disabilities / Sports Certificates — if applicable",
            section="CONDITIONAL"
        ))
    else:
        checklist.append(make_item(
            doc_type="COMMUNITY_CERTIFICATE",
            title="Community / Freedom Fighter / Ex-Serviceman / PH / Sports Certificate",
            description="Not required for your registered category (General/Open).",
            requirement_level="NOT_APPLICABLE",
            condition_description="NOT APPLICABLE — Candidate category is General/Open; no special category certificate required",
            ptu_constraints="PTU Item 8: Community / Freedom Fighter / Ex-Serviceman / Person with Disabilities / Sports Certificates — if applicable",
            section="CONDITIONAL"
        ))

    # Item 9: Research Proposal
    checklist.append(make_item(
        doc_type="RESEARCH_PROPOSAL",
        title="Research Proposal",
        description="Upload your Research Proposal as a PDF. The proposal must not exceed 2 pages. PTU regulations require 8 physical copies at the time of interview.",
        requirement_level="REQUIRED",
        condition_description="Required for all candidates",
        ptu_constraints="PTU Item 9: Research proposal not exceeding 2 pages (8 copies required physically). Upload PDF only. Maximum 2 pages — system will warn if exceeded.",
        section="OTHER"
    ))

    # Item 10: Reprint of Research Publications (Optional)
    checklist.append(make_item(
        doc_type="RESEARCH_PUBLICATIONS",
        title="Reprint of Research Publications (if any)",
        description="Upload reprints of research papers, journal articles, or conference publications if available. This is NOT mandatory.",
        requirement_level="OPTIONAL",
        condition_description="OPTIONAL — Upload if you have research publications",
        ptu_constraints="PTU Item 10: Reprint of Research Publications (if any) — optional, will not block application submission",
        section="OTHER"
    ))

    # =========================================================
    # SECTION 4: PART-TIME CANDIDATE DOCUMENTS
    # Items 11, 12, 13, 14 are for Part-Time candidates only
    # =========================================================

    # Items 12-14 (Part-Time Only)
    if is_part_time:
        # Item 12: No Objection Certificate (Part-Time only)
        checklist.append(make_item(
            doc_type="NOC_CERTIFICATE",
            title="No Objection Certificate (NOC) — Form (i)",
            description="NOC from your current employer as per PTU Form (i) attached with the application kit. Required for Part-Time Ph.D. candidates.",
            requirement_level="REQUIRED",
            condition_description="REQUIRED — Applicable to Part-Time candidates only",
            ptu_constraints="PTU Item 12: No Objection Certificate as given in Form(i) (attached) — Part-Time candidates only",
            section="PARTTIME"
        ))

        # Item 13: Experience Certificate (Part-Time only)
        checklist.append(make_item(
            doc_type="EXPERIENCE_CERTIFICATE",
            title="Experience Certificate — Form (ii)",
            description="Experience Certificate as per PTU Form (ii). Experience is counted only after obtaining the qualifying PG degree. Upload work experience certificate from current employer.",
            requirement_level="REQUIRED",
            condition_description="REQUIRED — Part-Time candidates only. Experience counted after obtaining qualifying PG degree.",
            ptu_constraints="PTU Item 13: Experience Certificate as given in Form(ii) — Experience will be counted after obtaining qualifying degree (PG) — Part-Time candidates only",
            section="PARTTIME"
        ))

        # Item 14: AICTE Affiliation Proof (Part-Time / applicable institutes)
        if aicte_applicable:
            checklist.append(make_item(
                doc_type="AICTE_AFFILIATION_PROOF",
                title="Proof of AICTE Affiliation of Institute / Centrally Funded Research Institute",
                description="Document proving AICTE affiliation or recognition of your institute / centrally funded research institute. Required for Part-Time candidates from such institutes.",
                requirement_level="REQUIRED",
                condition_description="REQUIRED — Part-Time candidates from AICTE-affiliated or Centrally Funded Research Institutes",
                ptu_constraints="PTU Item 14: Proof of AICTE affiliation of Institute / Centrally Funded Research Institute candidates — Part-Time only",
                section="PARTTIME"
            ))
    else:
        # Full-Time: Show Part-Time docs as NOT APPLICABLE
        checklist.append(make_item(
            doc_type="NOC_CERTIFICATE",
            title="No Objection Certificate (NOC) — Form (i) [Part-Time Only]",
            description="Not required. This document is only for Part-Time Ph.D. candidates.",
            requirement_level="NOT_APPLICABLE",
            condition_description="NOT APPLICABLE — This document is required for Part-Time candidates only",
            ptu_constraints="PTU Item 12: NOC — Part-Time candidates only",
            section="PARTTIME"
        ))
        checklist.append(make_item(
            doc_type="EXPERIENCE_CERTIFICATE",
            title="Experience Certificate — Form (ii) [Part-Time Only]",
            description="Not required. This document is only for Part-Time Ph.D. candidates.",
            requirement_level="NOT_APPLICABLE",
            condition_description="NOT APPLICABLE — This document is required for Part-Time candidates only",
            ptu_constraints="PTU Item 13: Experience Certificate — Part-Time candidates only",
            section="PARTTIME"
        ))
        checklist.append(make_item(
            doc_type="AICTE_AFFILIATION_PROOF",
            title="Proof of AICTE Affiliation / Centrally Funded Research Institute [Part-Time Only]",
            description="Not required. This document is only for Part-Time candidates from AICTE-affiliated or centrally funded institutes.",
            requirement_level="NOT_APPLICABLE",
            condition_description="NOT APPLICABLE — Required for Part-Time candidates from AICTE-affiliated or Centrally Funded Research Institutes only",
            ptu_constraints="PTU Item 14: AICTE Affiliation Proof — Part-Time only",
            section="PARTTIME"
        ))

    # =========================================================
    # SECTION 5: OTHER STATE OBC DOCUMENT
    # Item 15: Additional Documents for Other State OBC
    # =========================================================
    if other_state_obc:
        checklist.append(make_item(
            doc_type="OTHER_STATE_OBC_CERTIFICATE",
            title="Other State OBC Non-Creamy Layer Certificate",
            description="Non-creamy layer OBC certificate dated on or after 24.08.2022, issued by competent authority in your home state. Required since you are an Other State candidate claiming OBC status.",
            requirement_level="REQUIRED",
            condition_description="REQUIRED — Other State candidate claiming OBC status. Certificate must be dated on or after 24.08.2022.",
            ptu_constraints="PTU Item 15: Additional Documents For Other State candidates who claim OBC — To claim OBC status (if applicable) non-creamy layer OBC certificate dated on or after 24.08.2022 is to be produced",
            section="CONDITIONAL_OBC"
        ))
    else:
        checklist.append(make_item(
            doc_type="OTHER_STATE_OBC_CERTIFICATE",
            title="Other State OBC Certificate [Not Applicable]",
            description="Not required for your profile.",
            requirement_level="NOT_APPLICABLE",
            condition_description="NOT APPLICABLE — Only required for Other State candidates who claim OBC status",
            ptu_constraints="PTU Item 15: Other State OBC certificate dated on or after 24.08.2022 — only for Other State + OBC candidates",
            section="CONDITIONAL_OBC"
        ))

    # =========================================================
    # SECTION 6: FN DOCUMENT
    # Item 16: FN Sponsorship Certificate
    # =========================================================
    if fn_cat:
        checklist.append(make_item(
            doc_type="FN_SPONSORSHIP_CERTIFICATE",
            title="FN Sponsorship Certificate",
            description="Sponsorship certificate by Government of India or your respective Government for any exchange programme, or proof of admission under the FN category.",
            requirement_level="REQUIRED",
            condition_description="REQUIRED — Candidate has applied under the Foreign National (FN) category",
            ptu_constraints="PTU Item 16: Sponsorship certificate by Government of India or their respective Government on any exchange programme or admitted in this category — FN candidates only",
            section="FN"
        ))
    else:
        checklist.append(make_item(
            doc_type="FN_SPONSORSHIP_CERTIFICATE",
            title="FN Sponsorship Certificate [Not Applicable]",
            description="Not required. This document is only for candidates who applied under the Foreign National (FN) category.",
            requirement_level="NOT_APPLICABLE",
            condition_description="NOT APPLICABLE — Only for candidates who applied under the Foreign National (FN) category",
            ptu_constraints="PTU Item 16: FN Sponsorship Certificate — FN candidates only",
            section="FN"
        ))

    # Filter out NOT_APPLICABLE items
    filtered_checklist = [i for i in checklist if i["requirement_level"] != "NOT_APPLICABLE"]

    # Build summary counts based on filtered checklist
    required_count = sum(1 for i in filtered_checklist if i["requirement_level"] == "REQUIRED")
    uploaded_count = sum(1 for i in filtered_checklist if i["is_uploaded"])
    pending_count = sum(1 for i in filtered_checklist if i["requirement_level"] == "REQUIRED" and not i["is_uploaded"])
    verified_count = sum(1 for i in filtered_checklist if i.get("verification_status") == "VERIFIED")
    optional_count = sum(1 for i in filtered_checklist if i["requirement_level"] == "OPTIONAL")

    return {
        "application_id": application_id,
        "applicant_id": applicant_id,
        "applicant_name": applicant.get("name", ""),
        "applicant_category": category_str,
        "applicant_region": applicant.get("state_ut_os", ""),
        "mode_of_study": mode_str,
        "is_puducherry": is_puducherry,
        "is_part_time": is_part_time,
        "fn_category": fn_cat,
        "summary": {
            "required": required_count,
            "uploaded": uploaded_count,
            "pending": pending_count,
            "verified": verified_count,
            "optional": optional_count,
            "not_applicable": 0
        },
        "checklist": filtered_checklist
    }


