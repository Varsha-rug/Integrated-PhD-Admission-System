import uuid
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends, status
from app.models.schemas import (
    ApplicantRegisterRequest, ApplicantLoginRequest, TokenResponse, AdminLoginRequest,
    SsoCodeRequest, SsoCodeResponse
)
from app.utils.security import hash_password, verify_password, create_access_token, get_current_applicant
from app.database.connection import get_database
from app.services.id_generator import generate_applicant_id
from app.utils.sso_crypto import (
    create_sso_authorization_code,
    create_interview_sso_authorization_code,
    create_qualifying_exam_sso_authorization_code
)
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["Auth"])


@router.post("/register", response_model=TokenResponse)
def register_applicant(req: ApplicantRegisterRequest):
    if req.password != req.confirm_password:
        raise HTTPException(status_code=400, detail="Password and Confirm Password do not match.")
    
    db = get_database()
    
    clean_email = req.email.lower().strip()
    # Check if email already exists
    existing = db.applicants.find_one({"email": clean_email})
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email address is already registered.")
    
    # In-progress registration: Do NOT allocate/commit applicant_id yet.
    # Allocation occurs strictly after UG + PG validation passes.
    pwd_hash = hash_password(req.password)
    now = datetime.utcnow()
    
    # Generate the Applicant ID for display on the Profile page, but DO NOT commit it as completed applicant_id
    gen_applicant_id = generate_applicant_id(2026)
    
    # Store initial applicant document with embedded sub-structures
    applicant_doc = {
        "applicant_id": None,
        "temp_applicant_id": gen_applicant_id,
        "name": req.name.strip(),
        "email": clean_email,
        "password_hash": pwd_hash,
        "gender": "",
        "state_ut_os": "Puducherry",
        "category": "GE",
        "mobile_number": "",
        "mode_of_study": "Full-Time",
        "fn_category": False,
        "profile_completed": False,
        "registration_stage": "profile",
        "created_at": now,
        "updated_at": now,
        "academic_details": {},
        "applications": [],
        "documents": [],
        "payments": []
    }
    db.applicants.insert_one(applicant_doc)
    
    # Create token payload with email and generated display ID
    token_data = {"sub": gen_applicant_id, "email": clean_email, "name": req.name.strip()}
    token = create_access_token(token_data)
    
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        applicant_id=gen_applicant_id,
        name=req.name.strip(),
        email=clean_email
    )

@router.post("/login", response_model=TokenResponse)
def login_applicant(req: ApplicantLoginRequest):
    db = get_database()
    applicant = db.applicants.find_one({"email": req.email.lower()})
    if not applicant or not verify_password(req.password, applicant["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    
    committed_id = applicant.get("applicant_id")
    temp_id = applicant.get("temp_applicant_id")
    if not committed_id and not temp_id:
        temp_id = generate_applicant_id(2026)
        db.applicants.update_one({"_id": applicant["_id"]}, {"$set": {"temp_applicant_id": temp_id}})
    
    display_id = committed_id or temp_id or ""
    token_data = {
        "sub": display_id,
        "email": applicant["email"],
        "name": applicant["name"]
    }
    token = create_access_token(token_data)
    
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        applicant_id=display_id,
        name=applicant["name"],
        email=applicant["email"]
    )

@router.get("/me")
def get_me(current_user: dict = Depends(get_current_applicant)):
    return current_user

ROLE_PROFILES = {
    "research_director": {
        "sub": "RD-001",
        "email": "director.research@ptuniv.edu.in",
        "name": "Research Director",
        "aliases": ["director", "director@ptuniv.edu.in", "research_director"],
        "assignedDepartments": ["IT", "CSE", "CS", "ECE", "EEE", "ME", "CHE", "CE", "EIE", "PHY", "CHEM", "MATH", "ENG"]
    },
    "rd": {
        "sub": "RD-001-DIR",
        "email": "rd@ptuniv.edu.in",
        "name": "RD",
        "aliases": ["rd", "rd@ptuniv.edu.in"],
        "assignedDepartments": ["IT", "CSE", "CS", "ECE", "EEE", "ME", "CHE", "CE", "EIE", "PHY", "CHEM", "MATH", "ENG"]
    },
    "certification_incharge": {
        "sub": "CERT-001",
        "email": "certification.incharge@ptuniv.edu.in",
        "name": "Certification In-charge",
        "aliases": ["certification", "certification.incharge", "certification.incharge@ptuniv.edu.in"]
    },
    "internal_examiner_1": {
        "sub": "IE1-001",
        "email": "internal.examiner1@ptuniv.edu.in",
        "name": "Internal Examiner 1",
        "aliases": ["ie1", "internal.examiner1", "internal.examiner1@ptuniv.edu.in"]
    },
    "internal_examiner_2": {
        "sub": "IE2-001",
        "email": "internal.examiner2@ptuniv.edu.in",
        "name": "Internal Examiner 2",
        "aliases": ["ie2", "internal.examiner2", "internal.examiner2@ptuniv.edu.in"]
    },
    "external_examiner_1": {
        "sub": "EE1-001",
        "email": "external.examiner1@ptuniv.edu.in",
        "name": "External Examiner 1",
        "aliases": ["ee1", "external.examiner1", "external.examiner1@ptuniv.edu.in"]
    },
    "external_examiner_2": {
        "sub": "EE2-001",
        "email": "external.examiner2@ptuniv.edu.in",
        "name": "External Examiner 2",
        "aliases": ["ee2", "external.examiner2", "external.examiner2@ptuniv.edu.in"]
    },
    "hod": {
        "sub": "HOD-001",
        "email": "hod@ptuniv.edu.in",
        "name": "HOD",
        "aliases": ["hod", "hod@ptuniv.edu.in"],
        "department": "IT",
        "assignedDepartments": ["IT"]
    },
    "dean": {
        "sub": "DEAN-001",
        "email": "dean.research@ptuniv.edu.in",
        "name": "Dean",
        "aliases": ["dean", "dean@ptuniv.edu.in", "dean.research@ptuniv.edu.in"],
        "assignedDepartments": ["IT", "CSE", "CS", "ECE", "EEE", "ME", "CHE", "CE", "EIE", "PHY", "CHEM", "MATH", "ENG"]
    },
    "associate_dean_circuit": {
        "sub": "AD-CIR-001",
        "email": "assocdean.circuit@ptuniv.edu.in",
        "name": "Associate Dean (Circuit Branch)",
        "aliases": ["ad.circuit", "ad.circuit@ptuniv.edu.in", "dean.circuit", "dean.circuit@ptuniv.edu.in", "associate_dean_circuit"],
        "assignedDepartments": ["EEE", "EIE", "ECE"]
    },
    "associate_dean_computer": {
        "sub": "AD-CSE-001",
        "email": "assocdean.computer@ptuniv.edu.in",
        "name": "Associate Dean (Computer Branch)",
        "aliases": ["ad.computer", "ad.computer@ptuniv.edu.in", "dean.computer", "dean.computer@ptuniv.edu.in", "associate_dean_computer"],
        "assignedDepartments": ["CSE", "IT"]
    },
    "associate_dean_civil": {
        "sub": "AD-CIV-001",
        "email": "assocdean.civil@ptuniv.edu.in",
        "name": "Associate Dean (Civil Branch)",
        "aliases": ["ad.civil", "ad.civil@ptuniv.edu.in", "dean.civil", "dean.civil@ptuniv.edu.in", "associate_dean_civil"],
        "assignedDepartments": ["CE", "CHE"]
    },
    "associate_dean_mechanical": {
        "sub": "AD-ME-001",
        "email": "assocdean.mechanical@ptuniv.edu.in",
        "name": "Associate Dean (Mechanical Branch)",
        "aliases": ["ad.mechanical", "ad.mechanical@ptuniv.edu.in", "dean.mechanical", "dean.mechanical@ptuniv.edu.in", "associate_dean_mechanical"],
        "assignedDepartments": ["ME"]
    },
    "associate_dean_arts_science": {
        "sub": "AD-AS-001",
        "email": "assocdean.arts@ptuniv.edu.in",
        "name": "Associate Dean (Arts and Science)",
        "aliases": ["ad.arts", "ad.arts@ptuniv.edu.in", "dean.arts", "dean.arts@ptuniv.edu.in", "associate_dean_arts_science"],
        "assignedDepartments": ["CS", "PHY", "CHEM", "MATH", "ENG"]
    },
    "entrance_incharge": {
        "sub": "ENT-001",
        "email": "entrance.incharge@ptuniv.edu.in",
        "name": "Entrance In-charge",
        "aliases": ["entrance", "entrance.incharge", "entrance.incharge@ptuniv.edu.in"],
        "assignedDepartments": ["IT", "CSE", "CS", "ECE", "EEE", "ME", "CHE", "CE", "EIE", "PHY", "CHEM", "MATH", "ENG"]
    },
    "entrance_exam_dept_incharge": {
        "sub": "EED-001",
        "email": "entrance.exam.dept.incharge@ptuniv.edu.in",
        "name": "Entrance Exam Department In-charge",
        "aliases": ["entrance.exam.dept", "entrance.exam.dept.incharge", "entrance.exam.dept.incharge@ptuniv.edu.in"]
    },
    "phd_admission_incharge": {
        "sub": "PAI-001",
        "email": "phd.admission.incharge@ptuniv.edu.in",
        "name": "PhD Admission In-charge",
        "aliases": ["phd.admission", "phd.admission.incharge", "phd.admission.incharge@ptuniv.edu.in"]
    },
    "supervisor": {
        "sub": "SUP-001",
        "email": "supervisor@ptuniv.edu.in",
        "name": "Supervisor",
        "aliases": ["supervisor", "supervisor@ptuniv.edu.in"]
    },
    "qec_scrutinizer": {
        "sub": "QEC-001",
        "email": "qec.scrutinizer@ptuniv.edu.in",
        "name": "QEC Scrutinizer",
        "aliases": ["qec", "qec.scrutinizer", "qec.scrutinizer@ptuniv.edu.in"]
    },
    "associate_dean": {
        "sub": "AD-001",
        "email": "assocdean@ptuniv.edu.in",
        "name": "Associate Dean",
        "aliases": ["ad", "assocdean", "associate_dean", "assocdean@ptuniv.edu.in", "ad@ptuniv.edu.in"]
    },
    "department_scrutinizer": {
        "sub": "SCRUT-001",
        "email": "scrutinizer@ptuniv.edu.in",
        "name": "Department Scrutinizer",
        "aliases": ["scrutinizer", "department_scrutinizer", "scrutinizer@ptuniv.edu.in"]
    },
    "scrutinizer": {
        "sub": "SCRUT-001",
        "email": "scrutinizer@ptuniv.edu.in",
        "name": "Scrutinizer",
        "aliases": ["scrutinizer", "department_scrutinizer", "scrutinizer@ptuniv.edu.in"]
    },
    "committee": {
        "sub": "COMM-001",
        "email": "committee@ptuniv.edu.in",
        "name": "Committee Member",
        "aliases": ["committee", "committee@ptuniv.edu.in"]
    },
    "internal_expert_1": {
        "sub": "IE1-001",
        "email": "internal.expert1@ptuniv.edu.in",
        "name": "Internal Expert 1",
        "aliases": ["internal_expert_1", "ie1", "internal.examiner1", "internal.examiner1@ptuniv.edu.in"]
    },
    "internal_expert_2": {
        "sub": "IE2-001",
        "email": "internal.expert2@ptuniv.edu.in",
        "name": "Internal Expert 2",
        "aliases": ["internal_expert_2", "ie2", "internal.examiner2", "internal.examiner2@ptuniv.edu.in"]
    },
    "external_expert_1": {
        "sub": "EE1-001",
        "email": "external.expert1@ptuniv.edu.in",
        "name": "External Expert 1",
        "aliases": ["external_expert_1", "ee1", "external.examiner1", "external.examiner1@ptuniv.edu.in"]
    },
    "external_expert_2": {
        "sub": "EE2-001",
        "email": "external.expert2@ptuniv.edu.in",
        "name": "External Expert 2",
        "aliases": ["external_expert_2", "ee2", "external.examiner2", "external.examiner2@ptuniv.edu.in"]
    },
    "hod_chairman": {
        "sub": "HOD-CHAIR-001",
        "email": "hod.chairman@ptuniv.edu.in",
        "name": "HOD / Chairman",
        "aliases": ["hod_chairman", "hod.chairman", "hod.chairman@ptuniv.edu.in"]
    }
}

VALID_PASSWORDS = {"admin123", "admin@123", "director123", "dean123", "scrutiny123", "staff123", "Staff@PTU2026", "RD@123", "rd123"}

@router.post("/admin-login", response_model=TokenResponse)
def login_admin(req: AdminLoginRequest):
    uname = req.username.strip().lower()
    pwd = req.password.strip()

    # Explicit rejection of retired Admin role
    selected_role = (req.role or "").strip().lower()
    if uname in ["admin", "admin@ptuniv.edu.in"] or selected_role in ["admin", "scrutiny"]:
        raise HTTPException(
            status_code=403,
            detail="ADMIN_ROLE_RETIRED: Technical Administrator role has been completely removed. Please authenticate with your official staff role."
        )

    if pwd not in VALID_PASSWORDS:
        raise HTTPException(status_code=401, detail="Invalid staff credentials.")

    # Determine matched role
    matched_role = None
    if selected_role and selected_role in ROLE_PROFILES:
        matched_role = selected_role
    else:
        # Match based on username
        for r_key, profile in ROLE_PROFILES.items():
            if uname in profile.get("aliases", []) or uname == profile.get("email"):
                matched_role = r_key
                break

    if not matched_role:
        raise HTTPException(status_code=401, detail="Unknown or unassigned staff role.")

    profile = ROLE_PROFILES[matched_role]
    dept_val = req.department.strip() if req.department else profile.get("department")
    assigned_val = [dept_val] if dept_val else (profile.get("assignedDepartments") or [])

    token_data = {
        "sub": profile["sub"],
        "email": profile["email"],
        "name": profile["name"],
        "role": matched_role
    }
    if dept_val:
        token_data["department"] = dept_val
        token_data["departmentCode"] = dept_val
    if assigned_val:
        token_data["assignedDepartments"] = assigned_val

    token = create_access_token(token_data)

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        applicant_id=profile["sub"],
        name=profile["name"],
        email=profile["email"],
        role=matched_role
    )

@router.post("/sso-code", response_model=SsoCodeResponse)
def get_sso_code(req: SsoCodeRequest, current_user: dict = Depends(get_current_applicant)):
    """
    Issues an RS256-signed, short-lived (60s) single-use authorization code
    for single-sign-on navigation into Module 2 (POE-RP).
    """
    req_role = (req.role or "").strip().lower()
    token_role = (current_user.get("role") or "").strip().lower()
    if req_role and (token_role == "committee" or not token_role):
        user_role = req_role
    else:
        user_role = token_role or req_role

    if not user_role and current_user.get("email"):
        for r_key, prof in ROLE_PROFILES.items():
            if prof.get("email") == current_user.get("email") or current_user.get("email") in prof.get("aliases", []):
                user_role = r_key
                break
    if not user_role and current_user.get("sub"):
        for r_key, prof in ROLE_PROFILES.items():
            if prof.get("sub") == current_user.get("sub"):
                user_role = r_key
                break

    if not user_role:
        raise HTTPException(status_code=403, detail="Only authenticated staff members can access the examination portal.")
    
    if user_role in ["admin", "scrutiny"]:
        raise HTTPException(status_code=403, detail="ADMIN_ROLE_RETIRED: Admin access is disabled.")

    # Map Module 1 role to POE-RP operational role
    poe_role = user_role
    if user_role.startswith("associate_dean"):
        poe_role = "associate_dean"
    elif user_role == "entrance_incharge":
        poe_role = "entrance_exam_incharge"
    elif user_role in ["entrance_exam_dept_incharge", "phd_admission_incharge"]:
        poe_role = "dept_exam_incharge"
    elif user_role == "dean":
        poe_role = "dean"
    elif user_role == "research_director":
        poe_role = "research_director"
    elif user_role == "hod":
        poe_role = "hod"

    dept = req.department or current_user.get("department") or current_user.get("departmentCode")
    profile = ROLE_PROFILES.get(user_role, {})
    assigned = current_user.get("assignedDepartments") or profile.get("assignedDepartments") or []
    if not assigned and dept:
        assigned = [dept.strip().upper()]
    elif not assigned and poe_role == "hod":
        dept = dept or "IT"
        assigned = ["IT"]

    staff_data = {
        "sub": current_user.get("sub", profile.get("sub", user_role)),
        "username": current_user.get("sub", profile.get("sub", user_role)),
        "role": poe_role,
        "name": current_user.get("name", profile.get("name", "Staff Member")),
        "email": current_user.get("email", profile.get("email", "")),
        "department": dept,
        "departmentCode": dept,
        "assignedDepartments": assigned
    }

    exam_id = req.exam_id or getattr(settings, 'ACTIVE_ENTRANCE_EXAM_ID', 'PHD_ENTRANCE_2026_27')
    auth_code = create_sso_authorization_code(staff_data, exam_id=exam_id)
    target_url = f"{settings.POE_RP_FRONTEND_URL}/sso#code={auth_code}"

    return SsoCodeResponse(
        authorization_code=auth_code,
        target_url=target_url,
        exam_id=exam_id,
        role=poe_role
    )

@router.post("/interview-sso-code", response_model=SsoCodeResponse)
def get_interview_sso_code(req: SsoCodeRequest, current_user: dict = Depends(get_current_applicant)):
    """
    Issues an RS256-signed, short-lived (60s) single-use authorization code
    for single-sign-on navigation into Module 3 (Interview and DRC Evaluation).
    """
    req_role = (req.role or "").strip().lower()
    token_role = (current_user.get("role") or "").strip().lower()
    if req_role and (token_role == "committee" or not token_role):
        user_role = req_role
    else:
        user_role = token_role or req_role

    if not user_role and current_user.get("email"):
        for r_key, prof in ROLE_PROFILES.items():
            if prof.get("email") == current_user.get("email") or current_user.get("email") in prof.get("aliases", []):
                user_role = r_key
                break
    if not user_role and current_user.get("sub"):
        for r_key, prof in ROLE_PROFILES.items():
            if prof.get("sub") == current_user.get("sub"):
                user_role = r_key
                break

    if not user_role:
        raise HTTPException(status_code=403, detail="Only authenticated staff members can access the interview portal.")
    
    if user_role in ["admin", "scrutiny"]:
        raise HTTPException(status_code=403, detail="ADMIN_ROLE_RETIRED: Admin access is disabled.")

    # Strictly verify authorized roles for Module 3 Interview & DRC
    AUTHORIZED_INTERVIEW_ROLES = {
        "certification_incharge",
        "rd",
        "internal_examiner_1",
        "internal_examiner_2",
        "external_examiner_1",
        "external_examiner_2",
        "hod",
        "research_director"
    }
    if user_role not in AUTHORIZED_INTERVIEW_ROLES:
        raise HTTPException(status_code=403, detail=f"Role '{user_role}' is not authorized to access the interview portal.")

    dept = req.department or current_user.get("department") or current_user.get("departmentCode")
    profile = ROLE_PROFILES.get(user_role, {})
    assigned = current_user.get("assignedDepartments") or profile.get("assignedDepartments") or []
    if not assigned and dept:
        assigned = [dept.strip().upper()]
    elif not assigned and user_role == "hod":
        dept = dept or "IT"
        assigned = ["IT"]

    staff_data = {
        "sub": current_user.get("sub", profile.get("sub", user_role)),
        "username": current_user.get("sub", profile.get("sub", user_role)),
        "role": user_role,
        "name": current_user.get("name", profile.get("name", "Staff Member")),
        "email": current_user.get("email", profile.get("email", "")),
        "department": dept,
        "departmentCode": dept,
        "assignedDepartments": assigned
    }

    cycle_id = getattr(settings, 'ACTIVE_INTERVIEW_CYCLE_ID', 'PHD_INTERVIEW_2026_27')
    academic_year = getattr(settings, 'ACTIVE_ACADEMIC_YEAR', '2026-27')
    auth_code = create_interview_sso_authorization_code(
        staff_data, cycle_id=cycle_id, academic_year=academic_year
    )
    target_url = f"{settings.MODULE3_FRONTEND_URL}/sso#code={auth_code}"

    return SsoCodeResponse(
        authorization_code=auth_code,
        target_url=target_url,
        exam_id=cycle_id,
        role=user_role
    )


@router.post("/qualifying-exam-sso-code", response_model=SsoCodeResponse)
def get_qualifying_exam_sso_code(req: SsoCodeRequest, current_user: dict = Depends(get_current_applicant)):
    """
    Issues an RS256-signed, short-lived (60s) single-use authorization code
    for single-sign-on navigation into Module 4 (Scholar Management & Qualifying Examination).
    """
    req_role = (req.role or "").strip().lower()
    token_role = (current_user.get("role") or "").strip().lower()
    if req_role and (token_role == "committee" or not token_role):
        user_role = req_role
    else:
        user_role = token_role or req_role

    if not user_role and current_user.get("email"):
        for r_key, prof in ROLE_PROFILES.items():
            if prof.get("email") == current_user.get("email") or current_user.get("email") in prof.get("aliases", []):
                user_role = r_key
                break
    if not user_role and current_user.get("sub"):
        for r_key, prof in ROLE_PROFILES.items():
            if prof.get("sub") == current_user.get("sub"):
                user_role = r_key
                break

    if not user_role:
        raise HTTPException(status_code=403, detail="Only authenticated staff members can access the Qualifying Examination portal.")
    
    if user_role in ["admin", "scrutiny"]:
        raise HTTPException(status_code=403, detail="ADMIN_ROLE_RETIRED: Admin access is disabled.")

    AUTHORIZED_QE_ROLES = {
        "research_director",
        "dean",
        "associate_dean",
        "associate_dean_circuit",
        "associate_dean_computer",
        "associate_dean_civil",
        "associate_dean_mechanical",
        "associate_dean_arts_science",
        "hod",
        "supervisor",
        "qec_scrutinizer",
        "department_scrutinizer",
        "scrutinizer",
        "committee",
        "internal_examiner_1",
        "internal_examiner_2",
        "external_examiner_1",
        "external_examiner_2",
        "internal_expert_1",
        "internal_expert_2",
        "external_expert_1",
        "external_expert_2",
        "hod_chairman"
    }
    if user_role not in AUTHORIZED_QE_ROLES:
        raise HTTPException(status_code=403, detail=f"Role '{user_role}' is not authorized to access the Qualifying Examination portal.")

    dept = req.department or current_user.get("department") or current_user.get("departmentCode")
    profile = ROLE_PROFILES.get(user_role, {})
    assigned = current_user.get("assignedDepartments") or profile.get("assignedDepartments") or []
    if not assigned and dept:
        assigned = [dept.strip().upper()]
    elif not assigned and user_role == "hod":
        dept = dept or "IT"
        assigned = ["IT"]

    staff_data = {
        "sub": current_user.get("sub", profile.get("sub", user_role)),
        "username": current_user.get("sub", profile.get("sub", user_role)),
        "role": user_role,
        "name": current_user.get("name", profile.get("name", "Staff Member")),
        "email": current_user.get("email", profile.get("email", "")),
        "department": dept,
        "departmentCode": dept,
        "assignedDepartments": assigned
    }

    auth_code = create_qualifying_exam_sso_authorization_code(staff_data)
    target_url = f"{settings.MODULE4_FRONTEND_URL}/sso#code={auth_code}"

    return SsoCodeResponse(
        authorization_code=auth_code,
        target_url=target_url,
        exam_id="PHD_QE_2026_27",
        role=user_role
    )

