from datetime import datetime, date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from app.models.schemas import (
    ApplicantProfileResponse,
    ApplicantProfileUpdateRequest,
    AcademicDetailsSchema,
    AcademicMarksUpdateRequest
)
from app.utils.security import get_current_applicant
from app.database.connection import get_database

router = APIRouter(prefix="/api/applicants", tags=["Applicants"])


def calculate_pg_score(mark_type: str, mark_value: float) -> float:
    """
    Computes normalized PG score (out of 20) per PTU PhD Admission rules:
    - CGPA (10-point scale): ((CGPA * 10) - 60) / 40 * 20
    - Percentage:            ((Percentage - 55) / 45) * 20
    Clamped to range [0.0, 20.0] and rounded to 2 decimal places.
    """
    m_type = mark_type.upper().strip()
    if m_type == "CGPA":
        raw = ((float(mark_value) * 10.0) - 60.0) / 40.0 * 20.0
    else:
        raw = ((float(mark_value) - 55.0) / 45.0) * 20.0
    return round(max(0.0, min(20.0, raw)), 2)


def calculate_age_from_dob(dob_input) -> Optional[int]:
    """
    Calculates age in years accurately using current date,
    accounting for whether birthday has occurred this year.
    Supports YYYY-MM-DD string or date/datetime objects.
    """
    if not dob_input:
        return None
    try:
        if isinstance(dob_input, str):
            dob_date = datetime.strptime(dob_input.strip()[:10], "%Y-%m-%d").date()
        elif isinstance(dob_input, datetime):
            dob_date = dob_input.date()
        elif isinstance(dob_input, date):
            dob_date = dob_input
        else:
            return None
        today = date.today()
        age = today.year - dob_date.year - ((today.month, today.day) < (dob_date.month, dob_date.day))
        return age
    except Exception:
        return None


@router.get("/me", response_model=ApplicantProfileResponse)
def get_applicant_profile(current_user: dict = Depends(get_current_applicant)):
    db = get_database()
    applicant_id = current_user.get("applicant_id")
    email = current_user.get("email")
    
    applicant = None
    if email:
        applicant = db.applicants.find_one({"email": email.lower()})
    if not applicant and applicant_id:
        applicant = db.applicants.find_one({
            "$or": [{"applicant_id": applicant_id}, {"temp_applicant_id": applicant_id}]
        })
        
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")
        
    academic = applicant.get("academic_details") or {}
        
    academic_schema = AcademicDetailsSchema(
        ug_degree=academic.get("ug_degree", ""),
        ug_branch=academic.get("ug_branch", ""),
        ug_college=academic.get("ug_college", ""),
        ug_university=academic.get("ug_university", ""),
        ug_mark_type=academic.get("ug_mark_type", "PERCENTAGE"),
        ug_mark_value=academic.get("ug_mark_value"),
        ug_percentage=academic.get("ug_percentage"),
        pg_degree=academic.get("pg_degree", ""),
        pg_branch=academic.get("pg_branch", ""),
        pg_college=academic.get("pg_college", ""),
        pg_university=academic.get("pg_university", ""),
        pg_mark_type=academic.get("pg_mark_type", "PERCENTAGE"),
        pg_mark_value=academic.get("pg_mark_value"),
        pg_percentage=academic.get("pg_percentage"),
        pg_score=academic.get("pg_score")
    )

    committed_id = applicant.get("applicant_id")
    display_id = committed_id or applicant.get("temp_applicant_id")
    if not display_id:
        from app.services.id_generator import generate_applicant_id
        display_id = generate_applicant_id(2026)
        db.applicants.update_one({"_id": applicant["_id"]}, {"$set": {"temp_applicant_id": display_id}})

    dob_val = applicant.get("dob") or applicant.get("date_of_birth") or None
    if isinstance(dob_val, (datetime, date)):
        dob_str = dob_val.strftime("%Y-%m-%d")
    elif dob_val:
        dob_str = str(dob_val).strip()[:10]
    else:
        dob_str = None

    age_val = calculate_age_from_dob(dob_str) if dob_str else applicant.get("age")

    return ApplicantProfileResponse(
        applicant_id=display_id or "",
        name=applicant["name"],
        dob=dob_str,
        age=age_val,
        gender=applicant.get("gender", ""),
        state_ut_os=applicant.get("state_ut_os") or applicant.get("state_status", "Puducherry"),
        category=applicant.get("category", "General"),
        mobile_number=applicant.get("mobile_number", ""),
        mode_of_study=applicant.get("mode_of_study", "Full-Time"),
        fn_category=applicant.get("fn_category", False),
        profile_completed=applicant.get("profile_completed", False),
        registration_stage=applicant.get("registration_stage", "profile" if not applicant.get("profile_completed") else "completed"),
        email=applicant["email"],
        created_at=applicant["created_at"],
        academic_details=academic_schema
    )


@router.put("/profile", response_model=ApplicantProfileResponse)
@router.post("/profile", response_model=ApplicantProfileResponse)
def update_applicant_profile(
    req: ApplicantProfileUpdateRequest,
    current_user: dict = Depends(get_current_applicant)
):
    """
    Saves personal and academic details from Applicant Profile form.
    Validates UG and PG degree/marks using existing validation rules.
    If UG or PG validation fails:
      - Stops registration immediately.
      - Clears/removes incomplete applicant record from backend.
      - Does NOT allocate Applicant ID.
      - Raises HTTPException with clear failure message.
    If UG + PG validation passes:
      - Allocates Applicant ID (PHD...) only after successful validation.
      - Sets registration_stage = 'documents' and profile_completed = True.
      - Continues normal registration flow.
    """
    db = get_database()
    applicant_id = current_user.get("applicant_id")
    email = current_user.get("email")
    
    applicant = None
    if email:
        applicant = db.applicants.find_one({"email": email.lower()})
    if not applicant and applicant_id:
        applicant = db.applicants.find_one({
            "$or": [{"applicant_id": applicant_id}, {"temp_applicant_id": applicant_id}]
        })
    
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant record not found.")

    def _fail_and_cleanup(reason: str):
        # Stop registration immediately.
        # Do NOT allocate Applicant ID (PHD...).
        # Do NOT create/keep a final applicant record in backend.
        # Remove/clear incomplete applicant data.
        db.applicants.delete_one({"_id": applicant["_id"]})
        raise HTTPException(status_code=400, detail=reason)

    # 0. Validate Date of Birth (DOB) and calculate Age (18 to 50 inclusive)
    dob_str = None
    age_val = None
    if req.dob and req.dob.strip():
        raw_dob = req.dob.strip()
        try:
            dob_date = datetime.strptime(raw_dob[:10], "%Y-%m-%d").date()
            dob_str = dob_date.strftime("%Y-%m-%d")
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=400,
                detail="Invalid Date of Birth format. Please provide a valid date in YYYY-MM-DD format."
            )

        today = date.today()
        if dob_date > today:
            raise HTTPException(
                status_code=400,
                detail="Date of Birth cannot be in the future."
            )

        age_val = today.year - dob_date.year - ((today.month, today.day) < (dob_date.month, dob_date.day))
        if age_val < 18 or age_val > 50:
            raise HTTPException(
                status_code=400,
                detail=f"Applicant age ({age_val} years) is outside the eligible range. Applicants must be between 18 and 50 years old inclusive."
            )
    elif applicant.get("dob") or applicant.get("date_of_birth"):
        dob_str = applicant.get("dob") or applicant.get("date_of_birth")
        age_val = calculate_age_from_dob(dob_str)

    # 1. Fetch UG and PG marks from request or existing academic details
    ug_mark_type = (req.ug_mark_type or "PERCENTAGE").upper().strip()
    ug_val = req.ug_mark_value if req.ug_mark_value is not None else req.ug_percentage
    if ug_val is None:
        academic_existing = applicant.get("academic_details") or {}
        ug_val = academic_existing.get("ug_mark_value") or academic_existing.get("ug_percentage")
        if ug_val is not None:
            ug_mark_type = academic_existing.get("ug_mark_type") or ug_mark_type

    pg_mark_type = (req.pg_mark_type or "PERCENTAGE").upper().strip()
    pg_val = req.pg_mark_value if req.pg_mark_value is not None else req.pg_percentage
    if pg_val is None:
        academic_existing = applicant.get("academic_details") or {}
        pg_val = academic_existing.get("pg_mark_value") or academic_existing.get("pg_percentage")
        if pg_val is not None:
            pg_mark_type = academic_existing.get("pg_mark_type") or pg_mark_type

    has_marks = (ug_val is not None and pg_val is not None)

    # Validate UG Marks if marks provided
    ug_pct = None
    if has_marks:
        try:
            ug_val = float(ug_val)
        except (ValueError, TypeError):
            _fail_and_cleanup("Undergraduate (UG) marks must be a valid number.")

        if ug_mark_type == "CGPA":
            if ug_val < 6.0:
                _fail_and_cleanup(f"Minimum eligibility not satisfied: UG CGPA ({ug_val}) must be at least 6.0 (or 55%).")
            if ug_val > 10.0:
                _fail_and_cleanup("UG CGPA must not exceed 10.0.")
            ug_pct = round(min(100.0, ug_val * 9.5), 2)
        else:
            if ug_val < 55.0:
                _fail_and_cleanup(f"Minimum eligibility not satisfied: UG Percentage ({ug_val}%) must be at least 55% (or 6.0 CGPA).")
            if ug_val > 100.0:
                _fail_and_cleanup("UG Percentage must not exceed 100.0%.")
            ug_pct = round(ug_val, 2)

        # Validate PG Marks
        try:
            pg_val = float(pg_val)
        except (ValueError, TypeError):
            _fail_and_cleanup("Postgraduate (PG) marks must be a valid number.")

        if pg_mark_type == "CGPA":
            if pg_val < 6.0:
                _fail_and_cleanup(f"Minimum eligibility not satisfied: PG CGPA ({pg_val}) must be at least 6.0 (or 55%).")
            if pg_val > 10.0:
                _fail_and_cleanup("PG CGPA must not exceed 10.0.")
            pg_pct = round(min(100.0, pg_val * 9.5), 2)
            pg_score = calculate_pg_score("CGPA", pg_val)
        else:
            if pg_val < 55.0:
                _fail_and_cleanup(f"Minimum eligibility not satisfied: PG Percentage ({pg_val}%) must be at least 55% (or 6.0 CGPA).")
            if pg_val > 100.0:
                _fail_and_cleanup("PG Percentage must not exceed 100.0%.")
            pg_pct = round(pg_val, 2)
            pg_score = calculate_pg_score("PERCENTAGE", pg_val)

    # 3. Validate Open University / Distance restriction per PTU rules
    from app.services.eligibility_service import is_open_university_qualification, get_applicant_department_eligibility
    if is_open_university_qualification(req.pg_university or "", req.pg_college or "", req.pg_degree or ""):
        _fail_and_cleanup("Minimum eligibility not satisfied: Master's qualification obtained through Open University / Distance Education is not eligible for Ph.D. admission as per PTU regulations.")

    # 4. Validate UG and PG Degree & Specialization Eligibility
    elig_res = get_applicant_department_eligibility(
        ug_degree=req.ug_degree.strip(),
        ug_branch=req.ug_branch.strip(),
        pg_degree=req.pg_degree.strip(),
        pg_branch=req.pg_branch.strip()
    )
    if not elig_res.get("eligible"):
        _fail_and_cleanup("Minimum eligibility not satisfied: The provided UG/PG qualifications do not satisfy PTU Ph.D. eligibility criteria for any department.")

    now = datetime.utcnow()
    allocated_id = applicant.get("applicant_id")

    if has_marks or allocated_id:
        # ALL VALIDATIONS PASSED! Allocate and confirm Applicant ID in backend
        if not allocated_id:
            allocated_id = applicant.get("temp_applicant_id")
            if allocated_id and db.applicants.find_one({"applicant_id": allocated_id, "_id": {"$ne": applicant["_id"]}}):
                allocated_id = None
            if not allocated_id:
                from app.services.id_generator import generate_applicant_id
                allocated_id = generate_applicant_id(2026)

        profile_completed = True
        stage = "documents"
    else:
        # Partial save before marks: retain uncommitted status
        allocated_id = None
        profile_completed = False
        stage = "profile"

    update_fields = {
        "gender": req.gender.strip(),
        "state_ut_os": req.state_ut_os.strip(),
        "category": (req.category or "General").strip(),
        "mobile_number": (req.mobile_number or "").strip(),
        "mode_of_study": (req.mode_of_study or "Full-Time").strip(),
        "fn_category": bool(req.fn_category),
        "profile_completed": profile_completed,
        "registration_stage": stage,
        "updated_at": now,
        "academic_details.ug_degree": req.ug_degree.strip(),
        "academic_details.ug_branch": req.ug_branch.strip(),
        "academic_details.ug_college": req.ug_college.strip(),
        "academic_details.ug_university": req.ug_university.strip(),
        "academic_details.pg_degree": req.pg_degree.strip(),
        "academic_details.pg_branch": req.pg_branch.strip(),
        "academic_details.pg_college": req.pg_college.strip(),
        "academic_details.pg_university": req.pg_university.strip(),
        "academic_details.updated_at": now
    }

    if allocated_id:
        update_fields["applicant_id"] = allocated_id

    if dob_str:
        update_fields["dob"] = dob_str
        if age_val is not None:
            update_fields["age"] = age_val

    if has_marks:
        update_fields["academic_details.ug_percentage"] = ug_pct
        update_fields["academic_details.ug_mark_type"] = ug_mark_type
        update_fields["academic_details.ug_mark_value"] = ug_val
        update_fields["academic_details.pg_percentage"] = pg_pct
        update_fields["academic_details.pg_mark_type"] = pg_mark_type
        update_fields["academic_details.pg_mark_value"] = pg_val
        update_fields["academic_details.pg_score"] = pg_score

    db.applicants.update_one(
        {"_id": applicant["_id"]},
        {"$set": update_fields, "$unset": {"temp_applicant_id": ""}}
    )

    # Synchronize name/phone changes to department-wise eligible_candidates collections
    cand_sync = {}
    if req.mobile_number:
        cand_sync["phone_no"] = req.mobile_number.strip()
    if cand_sync and allocated_id:
        from app.routes.applications import get_all_eligible_collections
        for _dc, _col in get_all_eligible_collections(db):
            _col.update_many(
                {"app_id": allocated_id},
                {"$set": cand_sync}
            )

    current_user["applicant_id"] = allocated_id
    return get_applicant_profile(current_user=current_user)


@router.post("/stage")
def update_registration_stage(req: dict, current_user: dict = Depends(get_current_applicant)):
    stage = req.get("stage")
    if stage in ["profile", "documents", "departments", "completed"]:
        db = get_database()
        applicant_id = current_user.get("applicant_id")
        email = current_user.get("email")
        query = {}
        if applicant_id:
            query = {"$or": [{"applicant_id": applicant_id}, {"temp_applicant_id": applicant_id}]}
        elif email:
            query = {"email": email.lower()}
        if query:
            db.applicants.update_one(query, {"$set": {"registration_stage": stage}})
    return {"status": "ok"}


@router.post("/academic-marks", response_model=AcademicDetailsSchema)
def update_academic_marks(
    req: AcademicMarksUpdateRequest,
    current_user: dict = Depends(get_current_applicant)
):
    db = get_database()
    applicant_id = current_user.get("applicant_id")
    email = current_user.get("email")
    query = {}
    if applicant_id:
        query = {"$or": [{"applicant_id": applicant_id}, {"temp_applicant_id": applicant_id}]}
    elif email:
        query = {"email": email.lower()}
    
    ug_type = req.ug_mark_type.upper().strip()
    pg_type = req.pg_mark_type.upper().strip()
    if ug_type not in ["PERCENTAGE", "CGPA"]:
        raise HTTPException(status_code=400, detail="UG Mark Type must be 'PERCENTAGE' or 'CGPA'.")
    if pg_type not in ["PERCENTAGE", "CGPA"]:
        raise HTTPException(status_code=400, detail="PG Mark Type must be 'PERCENTAGE' or 'CGPA'.")
        
    if ug_type == "PERCENTAGE":
        if not (0.0 <= req.ug_mark_value <= 100.0):
            raise HTTPException(status_code=400, detail="UG Percentage must be between 0.0 and 100.0.")
        ug_std = round(req.ug_mark_value, 2)
    else:
        if not (0.0 <= req.ug_mark_value <= 10.0):
            raise HTTPException(status_code=400, detail="UG CGPA must be between 0.0 and 10.0.")
        ug_std = min(100.0, round(req.ug_mark_value * 9.5, 2))
        
    if pg_type == "PERCENTAGE":
        if not (0.0 <= req.pg_mark_value <= 100.0):
            raise HTTPException(status_code=400, detail="PG Percentage must be between 0.0 and 100.0.")
        pg_std = round(req.pg_mark_value, 2)
    else:
        if not (0.0 <= req.pg_mark_value <= 10.0):
            raise HTTPException(status_code=400, detail="PG CGPA must be between 0.0 and 10.0.")
        pg_std = min(100.0, round(req.pg_mark_value * 9.5, 2))
        

    # Minimum eligibility threshold check -- same rules as update_applicant_profile.
    # If below minimum, delete the stub record (applicant_id=None) and raise 400.
    def _delete_stub_and_fail(detail: str):
        stub = db.applicants.find_one(query) if query else None
        if stub and not stub.get("applicant_id"):
            db.applicants.delete_one({"_id": stub["_id"]})
        raise HTTPException(status_code=400, detail=detail)

    if ug_type == "CGPA":
        if req.ug_mark_value < 6.0:
            _delete_stub_and_fail(
                f"Minimum eligibility not satisfied: UG CGPA ({req.ug_mark_value}) must be at least 6.0 (or 55%)."
            )
    else:
        if req.ug_mark_value < 55.0:
            _delete_stub_and_fail(
                f"Minimum eligibility not satisfied: UG Percentage ({req.ug_mark_value}%) must be at least 55% (or 6.0 CGPA)."
            )

    if pg_type == "CGPA":
        if req.pg_mark_value < 6.0:
            _delete_stub_and_fail(
                f"Minimum eligibility not satisfied: PG CGPA ({req.pg_mark_value}) must be at least 6.0 (or 55%)."
            )
    else:
        if req.pg_mark_value < 55.0:
            _delete_stub_and_fail(
                f"Minimum eligibility not satisfied: PG Percentage ({req.pg_mark_value}%) must be at least 55% (or 6.0 CGPA)."
            )

    pg_score = calculate_pg_score(pg_type, req.pg_mark_value)
        
    update_data = {
        "academic_details.ug_mark_type": ug_type,
        "academic_details.ug_mark_value": round(req.ug_mark_value, 2),
        "academic_details.ug_percentage": ug_std,
        "academic_details.pg_mark_type": pg_type,
        "academic_details.pg_mark_value": round(req.pg_mark_value, 2),
        "academic_details.pg_percentage": pg_std,
        "academic_details.pg_score": pg_score,
        "academic_details.marks_updated_at": datetime.utcnow()
    }
    
    if query:
        target_app = db.applicants.find_one(query)
        if target_app and not target_app.get("applicant_id"):
            from app.services.id_generator import generate_applicant_id
            alloc = target_app.get("temp_applicant_id")
            if alloc and db.applicants.find_one({"applicant_id": alloc, "_id": {"$ne": target_app["_id"]}}):
                alloc = None
            if not alloc:
                alloc = generate_applicant_id(2026)
            update_data["applicant_id"] = alloc
            update_data["profile_completed"] = True
            update_data["registration_stage"] = "documents"

        db.applicants.update_one(query, {"$set": update_data, "$unset": {"temp_applicant_id": ""}})
        applicant = db.applicants.find_one(query)
    else:
        applicant = None
    academic = (applicant or {}).get("academic_details") or {}
    return AcademicDetailsSchema(
        ug_degree=academic.get("ug_degree", ""),
        ug_branch=academic.get("ug_branch", ""),
        ug_college=academic.get("ug_college", ""),
        ug_university=academic.get("ug_university", ""),
        ug_mark_type=academic.get("ug_mark_type", ug_type),
        ug_mark_value=academic.get("ug_mark_value", req.ug_mark_value),
        ug_percentage=academic.get("ug_percentage", ug_std),
        pg_degree=academic.get("pg_degree", ""),
        pg_branch=academic.get("pg_branch", ""),
        pg_college=academic.get("pg_college", ""),
        pg_university=academic.get("pg_university", ""),
        pg_mark_type=academic.get("pg_mark_type", pg_type),
        pg_mark_value=academic.get("pg_mark_value", req.pg_mark_value),
        pg_percentage=academic.get("pg_percentage", pg_std),
        pg_score=academic.get("pg_score", pg_score)
    )
