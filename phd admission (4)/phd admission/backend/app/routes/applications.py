import logging
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response, Query
from fastapi.security import HTTPAuthorizationCredentials
from app.models.schemas import (
    ApplicationCreateRequest,
    ApplicationResponse,
    EntranceInterviewSummary,
    EntranceInterviewUpdateRequest,
    ScrutinyDecisionRequest,
    BatchInterestedDepartmentsRequest,
    PublishEligibleListRequest,
    EligibleCandidateUpdateRequest,
    ForwardToAdRequest,
    ForwardAllToAdRequest,
    ForwardToDiRequest,
    ForwardAllToDiRequest,
    DepartmentInchargeDecisionRequest,
    FinalApprovalRequest
)
from app.utils.security import (
    get_current_applicant,
    get_current_applicant_optional,
    decode_access_token,
    get_current_admin,
    security_bearer,
    VALID_ADMIN_ROLES,
)
from app.database.connection import get_database
from app.services.id_generator import generate_department_permanent_id, get_or_create_display_application_id
from app.services.admission_form_pdf_service import generate_ptu_admission_form_pdf
from app.services.pdf_service import generate_department_eligible_candidates_pdf
from app.config import settings, calculate_application_fee

from app.services.eligibility_service import is_department_eligible, evaluate_department_eligibility

router = APIRouter(prefix="/api/applications", tags=["Applications"])
admin_router = APIRouter(prefix="/api/admin", tags=["Admin"])
logger = logging.getLogger("phd_admission")


# =========================================================
# HELPER: find an application sub-doc inside an applicant
# =========================================================

def _find_applicant_app(db, applicant_id, dept_code=None, application_id=None):
    """Find an applicant and a specific embedded application."""
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        return None, None
    for app in applicant.get("applications", []):
        if application_id and app.get("application_id") == application_id:
            return applicant, app
        if application_id and app.get("permanent_application_id") == application_id:
            return applicant, app
        if dept_code and app.get("department_code") == dept_code:
            return applicant, app
    return applicant, None


def normalize_dept_code(code: Optional[str]) -> str:
    if not code:
        return ""
    c = str(code).strip()
    c_upper = c.upper()
    if c_upper in ["CHEMISTRY", "CHY", "CHEM"]:
        return "Chemistry"
    if c_upper == "CIV":
        return "CE"
    if c_upper == "EI":
        return "EIE"
    return c_upper


def resolve_department_id(applicant: dict, app: dict, db=None) -> str:
    """
    Returns the Department ID for an application.

    The Department ID is ONLY available when the specific department application
    has completed final approval (final_approval == "APPROVED").
    The ID is read exclusively from permanent_application_id, which is the
    authoritative field generated during the final approval step.
    No fallback to display_application_id, dept_id, or other legacy fields.
    Returns the Department ID string (e.g. 26CSE1001) or empty string.
    """
    if not app:
        return ""

    final_approval = (app.get("final_approval") or "").strip().upper()
    if final_approval != "APPROVED":
        return ""

    perm_id = app.get("permanent_application_id")
    if perm_id and isinstance(perm_id, str) and perm_id.strip().startswith("26"):
        return perm_id.strip()

    return ""


# =========================================================
# DEPARTMENT-WISE ELIGIBLE CANDIDATES COLLECTIONS
# =========================================================
DEPT_CODE_TO_ELIGIBLE_COLLECTION = {
    "CSE": "eligible_candidates_cse",
    "CS": "eligible_candidates_cs",
    "IT": "eligible_candidates_it",
    "ECE": "eligible_candidates_ece",
    "EEE": "eligible_candidates_eee",
    "EIE": "eligible_candidates_eie",
    "PHY": "eligible_candidates_phy",
    "Chemistry": "eligible_candidates_chemistry",
    "ENG": "eligible_candidates_eng",
    "CE": "eligible_candidates_ce",
    "ME": "eligible_candidates_me",
    "CHE": "eligible_candidates_che",
    "MAT": "eligible_candidates_mat",
}


def get_eligible_collection(db, dept_code: str):
    """Returns the department-specific eligible_candidates collection for the given dept_code."""
    normalized = normalize_dept_code(dept_code)
    col_name = DEPT_CODE_TO_ELIGIBLE_COLLECTION.get(normalized)
    if not col_name:
        # Fallback: try case-insensitive match
        for k, v in DEPT_CODE_TO_ELIGIBLE_COLLECTION.items():
            if k.upper() == normalized.upper():
                col_name = v
                break
    if not col_name:
        col_name = f"eligible_candidates_{normalized.lower()}"
    return db[col_name]


def get_all_eligible_collections(db):
    """Returns a list of (dept_code, collection) tuples for all 13 departments."""
    return [(code, db[col_name]) for code, col_name in DEPT_CODE_TO_ELIGIBLE_COLLECTION.items()]



def get_poe_entrance_score(
    applicant_id: Optional[str] = None,
    application_id: Optional[str] = None,
    permanent_application_id: Optional[str] = None,
    department_code: Optional[str] = None,
    department_name: Optional[str] = None
) -> Optional[float]:
    """
    Fetches the applicant's entrance examination score from poe_rp_db.
    Authoritative resolution across can_exam_marks, cleared_exam_can_<dept>,
    not_cleared_exam_can_<dept>, and candidate_evaluations.
    """
    try:
        poe_db = get_database("poe_rp_db")
    except Exception:
        return None

    def _extract_score(doc):
        if not doc:
            return None
        score_val = doc.get("exam_score")
        if score_val is None:
            score_val = doc.get("convertedScore30")
        if score_val is None and doc.get("totalScore") is not None:
            score_val = round((float(doc["totalScore"]) / 150.0) * 30.0, 2)
        if score_val is not None:
            try:
                score = float(score_val)
                return int(score) if int(score) == score else round(score, 2)
            except (ValueError, TypeError):
                return score_val
        return None

    identifiers = []
    if permanent_application_id:
        identifiers.append(str(permanent_application_id).strip())
    if application_id:
        identifiers.append(str(application_id).strip())
    if applicant_id:
        identifiers.append(str(applicant_id).strip())

    # 1. Match from can_exam_marks
    try:
        for ident in identifiers:
            d = poe_db.can_exam_marks.find_one({"$or": [{"dept_id": ident}, {"app_id": ident}]})
            s = _extract_score(d)
            if s is not None:
                return s
    except Exception:
        pass

    # 2. Match from department-specific clearance collections
    dept_codes = []
    if department_code:
        dept_codes.append(str(department_code).strip().lower())
    else:
        dept_codes = ['cse', 'it', 'ece', 'eee', 'eie', 'ce', 'me', 'che', 'phy', 'chem', 'math', 'eng', 'cs']

    for dc in dept_codes:
        try:
            for coll_name in [f"cleared_exam_can_{dc}", f"not_cleared_exam_can_{dc}"]:
                for ident in identifiers:
                    d = poe_db[coll_name].find_one({"$or": [{"dept_id": ident}, {"app_id": ident}]})
                    s = _extract_score(d)
                    if s is not None:
                        return s
        except Exception:
            pass

    # 3. Match from candidate_evaluations
    try:
        for ident in identifiers:
            d = poe_db.candidate_evaluations.find_one({"candidateAppId": ident})
            s = _extract_score(d)
            if s is not None:
                return s
    except Exception:
        pass

    return None

# =========================================================
# APPLICANT ENDPOINTS
# =========================================================

@router.post("")
def create_department_application(
    req: ApplicationCreateRequest,
    current_user: dict = Depends(get_current_applicant)
):
    dept_code = normalize_dept_code(req.department_code)
    if dept_code not in settings.DEPARTMENTS:
        raise HTTPException(status_code=400, detail=f"Unsupported department code '{dept_code}'.")
        
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")

    academic = applicant.get("academic_details") or {}

    # Check system eligibility per PTU 2026-27 criteria
    eval_res = evaluate_department_eligibility(
        ug_degree=academic.get("ug_degree", ""),
        ug_branch=academic.get("ug_branch", ""),
        pg_degree=academic.get("pg_degree", ""),
        pg_branch=academic.get("pg_branch", ""),
        dept_code=dept_code,
        pg_mark_type=academic.get("pg_mark_type"),
        pg_mark_value=academic.get("pg_mark_value"),
        pg_percentage=academic.get("pg_percentage"),
        pg_university=academic.get("pg_university"),
        pg_college=academic.get("pg_college"),
        category=applicant.get("category", "General"),
        is_pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
        ug_mark_type=academic.get("ug_mark_type"),
        ug_mark_value=academic.get("ug_mark_value"),
        ug_percentage=academic.get("ug_percentage")
    )
    is_elig = eval_res["eligible"]
    sys_elig = eval_res["system_eligibility"]
    reason = eval_res["reason"]

    # Duplicate prevention: Same applicant + Same department
    for existing_app in applicant.get("applications", []):
        if existing_app.get("department_code") == dept_code:
            app_dict = dict(existing_app)
            return app_dict

    # Enforce department limit: Maximum 3 departments per applicant
    existing_depts = {a.get("department_code") for a in applicant.get("applications", []) if a.get("department_code")}
    if len(existing_depts) >= 3:
        raise HTTPException(
            status_code=400,
            detail="Department limit reached: An applicant can opt for a maximum of 3 departments."
        )

    now = datetime.utcnow()
    # Before publication, use temporary ID: PHD... + dept code
    temp_app_id = f"{applicant_id}-{dept_code}"
    
    app_doc = {
        "application_id": temp_app_id,
        "permanent_application_id": None,
        "applicant_id": applicant_id,
        "year": datetime.now().year,
        "department": settings.DEPARTMENTS[dept_code],
        "department_code": dept_code,
        "gender": applicant.get("gender", ""),
        "status": "PENDING",
        "system_eligibility": sys_elig,
        "eligibility_reason": reason,
        "scrutiny_status": "PENDING",
        "scrutiny_verification": "PENDING",
        "scrutiny_result": "PENDING",
        "scrutiny_remarks": "",
        "rule_eligible": is_elig,
        "fee_status": "PENDING",
        "is_published": False,
        "publication_status": "UNPUBLISHED",
        "published_eligibility_result": "",
        "di_decision": "",
        "di_remarks": "",
        "di_verified_by": "",
        "di_verified_at": None,
        "final_approval": "",
        "final_approval_by": "",
        "final_approval_at": None,
        "forwarded_to_ad": False,
        "forwarded_to_di": False,
        "created_at": now,
        "updated_at": now
    }
    
    # Atomic push: only insert if no application with this department_code already exists.
    # Prevents duplicates from concurrent requests (repeated submission, refresh, double-click, retry).
    # Uniqueness condition: PHD applicant ID + department code → exactly one department application.
    result = db.applicants.update_one(
        {
            "applicant_id": applicant_id,
            "$expr": {
                "$eq": [
                    {"$size": {
                        "$filter": {
                            "input": "$applications",
                            "as": "app",
                            "cond": {"$eq": ["$$app.department_code", dept_code]}
                        }
                    }},
                    0
                ]
            }
        },
        {"$push": {"applications": app_doc}}
    )

    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")
    if result.modified_count == 0:
        # Department already exists for this applicant — return existing app (no new ID generated)
        existing = db.applicants.find_one({"applicant_id": applicant_id})
        if existing:
            for app in existing.get("applications", []):
                if app.get("department_code") == dept_code:
                    return dict(app)
        raise HTTPException(status_code=500, detail="Unexpected error while creating application.")

    return app_doc

@router.post("/interested")
def apply_batch_interested_departments(
    req: BatchInterestedDepartmentsRequest,
    current_user: dict = Depends(get_current_applicant)
):
    """
    Saves multiple interested departments selected by the applicant.
    """
    db = get_database()
    applicant_id = current_user["applicant_id"]
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant profile not found.")

    academic = applicant.get("academic_details") or {}
    existing_depts = {a.get("department_code") for a in applicant.get("applications", []) if a.get("department_code")}
    
    # Check department limit (maximum 3 departments per applicant)
    valid_new_codes = []
    for raw_code in req.department_codes:
        code = normalize_dept_code(raw_code)
        if code in settings.DEPARTMENTS and code not in existing_depts and code not in valid_new_codes:
            valid_new_codes.append(code)

    if len(existing_depts) >= 3 and valid_new_codes:
        raise HTTPException(
            status_code=400,
            detail="Department limit reached: You have already applied for the maximum allowed 3 departments."
        )

    if len(existing_depts) + len(valid_new_codes) > 3:
        remaining = max(0, 3 - len(existing_depts))
        raise HTTPException(
            status_code=400,
            detail=f"Cannot apply: Adding {len(valid_new_codes)} department(s) exceeds the maximum limit of 3 departments per applicant. You can opt for at most {remaining} more department(s)."
        )

    now = datetime.utcnow()
    created_list = []
    for raw_code in req.department_codes:
        dept_code = normalize_dept_code(raw_code)
        if dept_code not in settings.DEPARTMENTS:
            continue
        if dept_code in existing_depts:
            # Already exists
            for a in applicant.get("applications", []):
                if a.get("department_code") == dept_code:
                    created_list.append(a.get("application_id"))
            continue
            
        eval_res = evaluate_department_eligibility(
            ug_degree=academic.get("ug_degree", ""),
            ug_branch=academic.get("ug_branch", ""),
            pg_degree=academic.get("pg_degree", ""),
            pg_branch=academic.get("pg_branch", ""),
            dept_code=dept_code,
            pg_mark_type=academic.get("pg_mark_type"),
            pg_mark_value=academic.get("pg_mark_value"),
            pg_percentage=academic.get("pg_percentage"),
            pg_university=academic.get("pg_university"),
            pg_college=academic.get("pg_college"),
            category=applicant.get("category", "General"),
            is_pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
            ug_mark_type=academic.get("ug_mark_type"),
            ug_mark_value=academic.get("ug_mark_value"),
            ug_percentage=academic.get("ug_percentage")
        )
        
        temp_app_id = f"{applicant_id}-{dept_code}"
        app_doc = {
            "application_id": temp_app_id,
            "permanent_application_id": None,
            "applicant_id": applicant_id,
            "year": datetime.now().year,
            "department": settings.DEPARTMENTS[dept_code],
            "department_code": dept_code,
            "gender": applicant.get("gender", ""),
            "status": "PENDING",
            "system_eligibility": eval_res["system_eligibility"],
            "eligibility_reason": eval_res["reason"],
            "scrutiny_status": "PENDING",
            "scrutiny_verification": "PENDING",
            "scrutiny_result": "PENDING",
            "scrutiny_remarks": "",
            "rule_eligible": eval_res["eligible"],
            "fee_status": "PENDING",
            "is_published": False,
            "publication_status": "UNPUBLISHED",
            "published_eligibility_result": "",
            "created_at": now,
            "updated_at": now
        }
        # Atomic push: only insert if no application with this department_code already exists
        result = db.applicants.update_one(
            {
                "applicant_id": applicant_id,
                "$expr": {
                    "$eq": [
                        {"$size": {
                            "$filter": {
                                "input": "$applications",
                                "as": "app",
                                "cond": {"$eq": ["$$app.department_code", dept_code]}
                            }
                        }},
                        0
                    ]
                }
            },
            {"$push": {"applications": app_doc}}
        )
        
        if result.modified_count > 0:
            created_list.append(temp_app_id)
            existing_depts.add(dept_code)
        else:
            # Department already exists — return existing app ID (no new ID generated)
            existing = db.applicants.find_one({"applicant_id": applicant_id})
            if existing:
                for app in existing.get("applications", []):
                    if app.get("department_code") == dept_code:
                        existing_app_id = app.get("application_id")
                        if existing_app_id not in created_list:
                            created_list.append(existing_app_id)
                        break
        
    return {
        "status": "success",
        "message": f"Saved {len(created_list)} interested department application(s).",
        "applications": created_list
    }

@router.get("")
def get_applicant_applications(current_user: dict = Depends(get_current_applicant)):
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        return []
    
    apps_list = []
    for app_doc in applicant.get("applications", []):
        app_dict = dict(app_doc)
        display_id = get_or_create_display_application_id(app_dict)
        app_dict["application_id"] = display_id
        
        # Resolve the permanent Department ID for this specific department application
        dept_id = resolve_department_id(applicant, app_dict, db)
        if dept_id:
            app_dict["department_id"] = dept_id
            app_dict["dept_id"] = dept_id
            app_dict["permanent_application_id"] = dept_id
        else:
            app_dict["department_id"] = ""
            app_dict["dept_id"] = ""
            app_dict["permanent_application_id"] = ""
        
        # Check payments embedded in applicant
        for pay_doc in applicant.get("payments", []):
            original_app_id = app_doc.get("application_id")
            perm_id = app_doc.get("permanent_application_id")
            pay_app_id = pay_doc.get("application_id")
            if pay_app_id in [original_app_id, perm_id, display_id] and pay_doc.get("payment_status") == "SUCCESSFUL":
                if pay_doc.get("payment_type") == "ENTRANCE_EXAM":
                    app_dict["entrance_exam_applied"] = True
                    app_dict["entrance_fee_status"] = "PAID"
                    app_dict["entrance_transaction_id"] = pay_doc.get("transaction_id")
                    app_dict["entrance_payment_date"] = str(pay_doc.get("payment_date", ""))
                else:
                    app_dict["payment"] = {
                        "payment_id": pay_doc.get("payment_id"),
                        "amount": float(pay_doc.get("amount", 2000.0)),
                        "payment_method": pay_doc.get("payment_method", "UPI"),
                        "transaction_id": pay_doc.get("transaction_id", "-"),
                        "status": pay_doc.get("payment_status", "SUCCESSFUL"),
                        "payment_date": str(pay_doc.get("payment_date", ""))
                    }

        if app_dict.get("payment") and app_dict["payment"].get("amount") is not None:
            app_dict["fee_amount"] = float(app_dict["payment"]["amount"])
        else:
            app_dict["fee_amount"] = calculate_application_fee(
                category=applicant.get("category"),
                gender=applicant.get("gender"),
                pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
            )

        # Fetch entrance exam score from poe_rp_db.can_exam_marks if available
        poe_score = get_poe_entrance_score(
            applicant_id=applicant_id,
            application_id=app_doc.get("application_id"),
            permanent_application_id=app_doc.get("permanent_application_id"),
            department_code=app_doc.get("department_code"),
            department_name=app_doc.get("department")
        )
        if poe_score is not None:
            app_dict["entrance_marks"] = poe_score
            if not app_dict.get("entrance_status") or app_dict.get("entrance_status") == "PENDING":
                app_dict["entrance_status"] = "COMPLETED"

        # If candidate is marked as final approved by in-charge after fees paid, show eligible
        final_appr = (app_dict.get("final_approval") or "").strip().upper()
        di_dec = (app_dict.get("di_decision") or "").strip().upper()
        fee_st = (app_dict.get("fee_status") or "").strip().upper()
        is_paid = (fee_st == "PAID" or "payment" in app_dict or (app_dict.get("status") or "").strip().upper() == "PAID")
        if (final_appr == "APPROVED" or di_dec == "APPROVED") and is_paid:
            app_dict["system_eligibility"] = "ELIGIBLE"
            app_dict["scrutiny_status"] = "ELIGIBLE"
            app_dict["status"] = "APPROVED"

        apps_list.append(app_dict)
    return apps_list


@router.get("/published-departments")
@admin_router.get("/published-departments")
def get_published_departments():
    """Returns list of department codes that have published eligible lists."""
    db = get_database()
    pipeline = [
        {"$unwind": "$applications"},
        {"$match": {"applications.is_published": True}},
        {"$group": {"_id": "$applications.department_code"}}
    ]
    results = list(db.applicants.aggregate(pipeline))
    return [r["_id"] for r in results if r.get("_id") and r.get("_id") in settings.DEPARTMENTS]


def _build_eligible_candidates_rows(department_code: Optional[str], published_only: bool):
    """
    Builds department-wise eligible candidate rows using department-wise eligible-candidates
    collections as the reference/source of truth. Ensures every candidate present in a
    department-wise eligible table is also present in the common eligible_candidates table.
    """
    db = get_database()
    
    # Get the set of published departments
    pub_pipeline = [
        {"$unwind": "$applications"},
        {"$match": {"applications.is_published": True}},
        {"$group": {"_id": "$applications.department_code"}}
    ]
    pub_depts = set(r["_id"] for r in db.applicants.aggregate(pub_pipeline) if r.get("_id") and r.get("_id") in settings.DEPARTMENTS)

    # Pre-cache applicant extra info (category, pg_score, state_ut_os, gender, mobile_number, payments, applications)
    applicants_map = {
        a.get("applicant_id"): a
        for a in db.applicants.find({}, {
            "applicant_id": 1,
            "category": 1,
            "gender": 1,
            "state_ut_os": 1,
            "mobile_number": 1,
            "academic_details.pg_score": 1,
            "academic_details.pg_mark_type": 1,
            "academic_details.pg_mark_value": 1,
            "academic_details.pg_percentage": 1,
            "payments": 1,
            "applications": 1
        })
    }

    results = []
    # Query from department-specific collections (reference/source of truth)
    all_docs = []
    if department_code and department_code.strip():
        d_norm = normalize_dept_code(department_code.strip())
        col = get_eligible_collection(db, d_norm)
        elig_query = {"eligibility": "ELIGIBLE"}
        all_docs = list(col.find(elig_query).sort("dept_id", 1))
    else:
        # Query ALL department collections
        for _dc, col in get_all_eligible_collections(db):
            elig_query = {"eligibility": "ELIGIBLE"}
            all_docs.extend(list(col.find(elig_query)))
        all_docs.sort(key=lambda d: d.get("dept_id", ""))

    # Sync missing candidates from department-wise tables to common eligible_candidates table
    for doc in all_docs:
        dept_id = doc.get("dept_id", "")
        if not dept_id:
            continue
        # Check if candidate already exists in common table (prevent duplicates)
        existing_common = db.eligible_candidates.find_one({"dept_id": dept_id})
        if not existing_common:
            # Insert into common table using dept_id as unique key
            db.eligible_candidates.replace_one(
                {"dept_id": dept_id},
                dict(doc),
                upsert=True
            )

    for doc in all_docs:
        d_code = doc.get("dept_code") or ""
        dept_name = doc.get("dept") or settings.DEPARTMENTS.get(d_code, d_code)
        
        # Check publication status if required
        is_pub = (d_code in pub_depts)
        if published_only and not is_pub:
            continue

        app_id = doc.get("app_id", "")
        dept_id = doc.get("dept_id", "")
        name = doc.get("name", "N/A")
        email = doc.get("mail_id", "")
        phone = doc.get("phone_no", "-")
        remarks = doc.get("remarks", "")
        eligibility = doc.get("eligibility", "ELIGIBLE")

        app_info = applicants_map.get(app_id, {})
        category = app_info.get("category", "General")
        gender = app_info.get("gender", "")
        state_ut = app_info.get("state_ut_os") or "Other State"
        if not phone or phone == "-":
            phone = app_info.get("mobile_number") or "-"

        acad = app_info.get("academic_details") or {}
        pg_score = acad.get("pg_score")
        if pg_score is None:
            if acad.get("pg_mark_value") is not None:
                from app.routes.applicants import calculate_pg_score
                pg_score = calculate_pg_score(
                    acad.get("pg_mark_type", "PERCENTAGE"),
                    acad.get("pg_mark_value", 0.0)
                )
            elif acad.get("pg_percentage") is not None:
                from app.routes.applicants import calculate_pg_score
                pg_score = calculate_pg_score(
                    "PERCENTAGE",
                    acad.get("pg_percentage", 0.0)
                )

        poe_score = get_poe_entrance_score(
            applicant_id=app_id,
            application_id=dept_id,
            permanent_application_id=dept_id,
            department_code=d_code,
            department_name=dept_name
        )

        # Determine real fee_status from the applicant's embedded payment records.
        # Find the internal application_id for this dept (before permanent ID was assigned)
        # by matching the embedded application whose permanent_application_id == dept_id.
        real_fee_status = "PENDING"
        app_info_full = app_info  # already fetched above
        internal_app_id = None
        for emb_app in app_info_full.get("applications", []):
            if (
                emb_app.get("permanent_application_id") == dept_id
                or emb_app.get("application_id") == dept_id
                or normalize_dept_code(emb_app.get("department_code", "")) == normalize_dept_code(d_code)
            ):
                internal_app_id = emb_app.get("application_id")
                # Use the stored fee_status as a first hint
                real_fee_status = emb_app.get("fee_status", "PENDING")
                break

        # Verify against actual payment records (source of truth)
        fee_confirmed = any(
            p.get("payment_status") == "SUCCESSFUL"
            and p.get("payment_type") != "ENTRANCE_EXAM"
            and p.get("application_id") in [internal_app_id, dept_id]
            for p in app_info_full.get("payments", [])
        )
        if fee_confirmed:
            real_fee_status = "PAID"
        elif real_fee_status not in ("PAID",):
            real_fee_status = "PENDING"

        # Check scrutiny status - skip only if explicitly REJECTED or INELIGIBLE
        scrutiny_status = None
        for emb_app in app_info_full.get("applications", []):
            if (
                emb_app.get("permanent_application_id") == dept_id
                or emb_app.get("application_id") == dept_id
                or normalize_dept_code(emb_app.get("department_code", "")) == normalize_dept_code(d_code)
            ):
                scrutiny_status = emb_app.get("scrutiny_status", "APPROVED")
                break
        if scrutiny_status in ("REJECTED", "INELIGIBLE"):
            continue

        results.append({
            "applicant_id": app_id,
            "app_id": app_id,
            "dept_id": dept_id,
            "department_id": dept_id,
            "permanent_application_id": dept_id,
            "application_id": dept_id,
            "internal_application_id": dept_id,
            "scholar_name": name,
            "name": name,
            "email": email,
            "mail_id": email,
            "phone_no": phone,
            "mobile_number": phone,
            "department": dept_name,
            "dept": dept_name,
            "department_code": d_code,
            "dept_code": d_code,
            "pg_marks_20": doc.get("pg_marks_20", pg_score),
            "category": category,
            "gender": gender,
            "state_ut_os": state_ut,
            "pg_score": pg_score,
            "eligibility": eligibility,
            "status": eligibility,
            "remarks": remarks,
            "fee_status": real_fee_status,
            "is_published": is_pub,
            "entrance_marks": poe_score,
            "exam_score": poe_score
        })

    def _dept_seq_key(row):
        d_id = str(row.get("dept_id") or "")
        import re
        m = re.search(r'(\d+)$', d_id)
        if m:
            s = m.group(1)
            last3 = s[-3:] if len(s) >= 3 else s
            try:
                return int(last3)
            except ValueError:
                return 999999
        return 999999

    results.sort(key=_dept_seq_key)
    return results


@router.get("/eligible-candidates")
def get_published_eligible_candidates(department_code: Optional[str] = Query(None)):
    """
    PUBLIC / Student-facing endpoint.
    Returns only candidates from PUBLISHED departments.
    """
    return _build_eligible_candidates_rows(department_code, published_only=True)


@admin_router.get("/eligible-candidates")
def get_department_eligible_candidates(
    department_code: Optional[str] = Query(None),
    admin_user: dict = Depends(get_current_admin)
):
    """
    ADMIN-only endpoint for Publish Eligible List workflow.
    Returns ALL ELIGIBLE candidates (with publication flags).
    """
    return _build_eligible_candidates_rows(department_code, published_only=False)


@admin_router.put("/eligible-candidates/{dept_id}")
@admin_router.post("/eligible-candidates/{dept_id}")
def update_eligible_candidate(
    dept_id: str,
    req: EligibleCandidateUpdateRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Updates an eligible candidate record in eligible_candidates collection,
    and synchronizes changes to the corresponding applicant document.
    """
    db = get_database()
    # Search across all department collections to find the record
    doc = None
    found_col = None
    for _dc, col in get_all_eligible_collections(db):
        doc = col.find_one({"dept_id": dept_id})
        if doc:
            found_col = col
            break
    
    if not doc:
        raise HTTPException(status_code=404, detail=f"Eligible candidate '{dept_id}' not found.")
    
    update_fields = {}
    if req.name is not None:
        update_fields["name"] = req.name.strip()
    if req.mail_id is not None:
        update_fields["mail_id"] = req.mail_id.strip()
    if req.phone_no is not None:
        update_fields["phone_no"] = req.phone_no.strip()
    if req.remarks is not None:
        update_fields["remarks"] = req.remarks.strip()
    if req.eligibility is not None:
        update_fields["eligibility"] = req.eligibility.strip()
        
    if update_fields:
        found_col.update_one({"dept_id": dept_id}, {"$set": update_fields})
        
        # Also sync to common eligible_candidates collection
        db.eligible_candidates.update_one({"dept_id": dept_id}, {"$set": update_fields})
        
        # Also sync to applicant doc if relevant
        app_id = doc.get("app_id")
        if app_id:
            app_update = {}
            if "name" in update_fields:
                app_update["name"] = update_fields["name"]
            if "phone_no" in update_fields:
                app_update["mobile_number"] = update_fields["phone_no"]
            if app_update:
                db.applicants.update_one({"applicant_id": app_id}, {"$set": app_update})
            if "remarks" in update_fields:
                db.applicants.update_one(
                    {"applicant_id": app_id, "applications.permanent_application_id": dept_id},
                    {"$set": {"applications.$.scrutiny_remarks": update_fields["remarks"]}}
                )
                
    updated = found_col.find_one({"dept_id": dept_id}) if found_col else None
    if updated and "_id" in updated:
        updated["_id"] = str(updated["_id"])
    return {"status": "success", "candidate": updated}


@admin_router.get("/eligible-candidates/pdf")
def admin_download_eligible_candidates_pdf(
    department_code: str = Query(...),
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer)
):
    payload = None
    if credentials and credentials.credentials:
        payload = decode_access_token(credentials.credentials)
    elif token:
        payload = decode_access_token(token)
    if not payload or payload.get("role") not in VALID_ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Admin authorization required.")

    d_code = normalize_dept_code(department_code)
    if d_code not in settings.DEPARTMENTS:
        raise HTTPException(status_code=400, detail=f"Unsupported department code '{d_code}'.")
    dept_name = settings.DEPARTMENTS[d_code]
    candidates = _build_eligible_candidates_rows(d_code, published_only=False)
    pdf_bytes = generate_department_eligible_candidates_pdf(dept_name, d_code, candidates)
    filename = f"PTU_PhD_Eligible_Candidates_{d_code}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/eligible-candidates/pdf")
def candidate_download_eligible_candidates_pdf(
    department_code: str = Query(...),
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
    d_code = normalize_dept_code(department_code)
    
    # Check if department is published
    pub_pipeline = [
        {"$unwind": "$applications"},
        {"$match": {"applications.department_code": d_code, "applications.is_published": True}},
        {"$limit": 1}
    ]
    pub_check = list(db.applicants.aggregate(pub_pipeline))
    if not pub_check:
        raise HTTPException(status_code=403, detail="The eligible list for this department has not been published yet.")
    
    dept_name = settings.DEPARTMENTS.get(d_code, d_code)
    candidates = _build_eligible_candidates_rows(d_code, published_only=True)
    pdf_bytes = generate_department_eligible_candidates_pdf(dept_name, d_code, candidates)
    filename = f"PTU_PhD_Eligible_Candidates_{d_code}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


# =========================================================
# CANDIDATE'S OWN ENTRANCE & INTERVIEW DETAILS
# =========================================================

ALL_DEPT_CODES = ["cse", "it", "ece", "eee", "eie", "ce", "me", "che", "phy", "chem", "math", "eng", "cs"]


def _candidate_identifiers(current_user: dict):
    """Collect every ID used across poe_rp_db and feci for this logged-in candidate."""
    applicant_id = str(current_user.get("applicant_id") or "").strip()
    email = str(current_user.get("email") or "").strip().lower()
    ids = set()
    emails = set()
    if applicant_id:
        ids.add(applicant_id)
    if email:
        emails.add(email)

    try:
        adm_db = get_database()
        query = {"$or": []}
        if applicant_id:
            query["$or"].extend([
                {"applicant_id": applicant_id},
                {"temp_applicant_id": applicant_id},
            ])
        if email:
            query["$or"].append({"email": email})
        applicant = adm_db.applicants.find_one(query) if query["$or"] else None
        if applicant:
            for val in [applicant.get("applicant_id"), applicant.get("temp_applicant_id")]:
                if val:
                    ids.add(str(val).strip())
            if applicant.get("email"):
                emails.add(str(applicant["email"]).strip().lower())
            for app in applicant.get("applications") or []:
                for val in [
                    app.get("application_id"),
                    app.get("permanent_application_id"),
                    app.get("dept_id"),
                    app.get("applicant_id"),
                ]:
                    if val:
                        ids.add(str(val).strip())
    except Exception:
        pass

    id_list = [i for i in ids if i]
    email_list = [e for e in emails if e]
    return applicant_id, id_list, email_list


def _poe_candidate_filter(id_list, email_list):
    clauses = []
    if id_list:
        clauses.extend([
            {"app_id": {"$in": id_list}},
            {"applicantId": {"$in": id_list}},
            {"applicant_id": {"$in": id_list}},
            {"candidateAppId": {"$in": id_list}},
            {"dept_id": {"$in": id_list}},
            {"regNo": {"$in": id_list}},
        ])
    if email_list:
        clauses.extend([
            {"email": {"$in": email_list}},
            {"mail_id": {"$in": email_list}},
        ])
    return {"$or": clauses} if clauses else {"_id": None}


def _feci_candidate_filter(id_list, email_list):
    clauses = []
    if id_list:
        clauses.extend([
            {"applicantId": {"$in": id_list}},
            {"regNo": {"$in": id_list}},
            {"app_id": {"$in": id_list}},
            {"candidateAppId": {"$in": id_list}},
            {"dept_id": {"$in": id_list}},
        ])
        for ident in id_list:
            if ident.upper().startswith("PHD"):
                clauses.append({"candidateId": {"$regex": f"^{ident}::"}})
    if email_list:
        clauses.append({"email": {"$in": email_list}})
    return {"$or": clauses} if clauses else {"_id": None}


def _merge_entrance_record(results_map, key, rec, priority):
    existing = results_map.get(key)
    if existing is None or priority >= existing.get("_priority", 0):
        rec["_priority"] = priority
        if existing:
            if rec.get("marks_scored") in ["-", "Not Evaluated", "Absent"] and existing.get("marks_scored") not in ["-", "Not Evaluated", None, ""]:
                rec["marks_scored"] = existing["marks_scored"]
            if not rec.get("dept_id") and existing.get("dept_id"):
                rec["dept_id"] = existing["dept_id"]
            if not rec.get("date_attended") and existing.get("date_attended"):
                rec["date_attended"] = existing["date_attended"]
        results_map[key] = rec


@router.get("/my-entrance-exam")
def get_my_entrance_exam(current_user: dict = Depends(get_current_applicant)):
    """
    Returns the logged-in candidate's entrance exam details from poe_rp_db.

    Source-of-truth (highest last):
      1. candidates_wirtten / can_exam_marks  (attendance & marks)
      2. exam_notcleared_can / cleared_exam_can_dept  (master tables)
      3. not_cleared_exam_can_<dept> / cleared_exam_can_<dept>  (department tables)
    """
    applicant_id, id_list, email_list = _candidate_identifiers(current_user)
    if not id_list and not email_list:
        return []

    try:
        poe_db = get_database("poe_rp_db")
        match = _poe_candidate_filter(id_list, email_list)

        session_map = {}
        try:
            for s in poe_db.exam_sessions.find({}):
                d_code = str(s.get("departmentShortName") or s.get("departmentCode") or "").upper().strip()
                d_name = str(s.get("departmentName") or "").upper().strip()
                d_date = s.get("displayDate") or s.get("date") or ""
                if d_code and d_date:
                    session_map[d_code] = d_date
                if d_name and d_date:
                    session_map[d_name] = d_date
        except Exception:
            pass

        results_map = {}

        def _process_doc(doc, force_cleared=None):
            d_code = str(doc.get("dept_code") or doc.get("departmentCode") or "").upper().strip()
            d_name = doc.get("departmentName") or doc.get("dept") or doc.get("department") or ""
            dept_id = doc.get("dept_id") or ""
            app_key = str(doc.get("app_id") or doc.get("applicantId") or doc.get("candidateAppId") or applicant_id or "")
            key = f"{app_key}::{d_code}" if d_code else (dept_id or app_key)

            att = doc.get("attendance") or doc.get("attendanceStatus") or "Present"
            is_present = str(att).upper() in ["PRESENT", "ATTENDED"]
            date_att = session_map.get(d_code) or session_map.get(str(d_name).upper()) or ""
            if not is_present:
                date_att = "-"

            score_150 = doc.get("examinationScore150") or doc.get("totalScore")
            score_30 = doc.get("exam_score") or doc.get("convertedScore30")
            if score_150 is not None:
                marks_scored = f"{score_150} / 150"
            elif score_30 is not None:
                marks_scored = f"{score_30} / 30"
            else:
                marks_scored = "Absent" if not is_present else "Not Evaluated"

            if force_cleared is not None:
                is_cleared = force_cleared
            else:
                status_txt = str(doc.get("resultStatus") or doc.get("resultOutcome") or "").upper().replace("_", " ")
                is_cleared = bool(
                    doc.get("isCleared") is True or status_txt == "CLEARED"
                )

            return key, {
                "dept_id": dept_id,
                "department": d_name or d_code,
                "dept_code": d_code,
                "date_attended": date_att,
                "attendance": "Present" if is_present else "Absent",
                "marks_scored": marks_scored,
                "is_cleared": is_cleared,
                "result_status": "CLEARED" if is_cleared else "NOT CLEARED"
            }

        # Priority 1: attendance/marks base tables (not authoritative for cleared flag)
        for coll_name in ["candidates_wirtten", "can_exam_marks"]:
            try:
                for doc in poe_db[coll_name].find(match):
                    key, rec = _process_doc(doc)
                    _merge_entrance_record(results_map, key, rec, 1)
            except Exception:
                pass

        # Priority 2: master cleared / not-cleared tables
        try:
            for doc in poe_db.exam_notcleared_can.find(match):
                key, rec = _process_doc(doc, force_cleared=False)
                _merge_entrance_record(results_map, key, rec, 2)
        except Exception:
            pass
        try:
            for doc in poe_db.cleared_exam_can_dept.find(match):
                key, rec = _process_doc(doc, force_cleared=True)
                _merge_entrance_record(results_map, key, rec, 2)
        except Exception:
            pass

        # Priority 3: department-specific collections are the source of truth
        for dc in ALL_DEPT_CODES:
            try:
                for doc in poe_db[f"not_cleared_exam_can_{dc}"].find(match):
                    key, rec = _process_doc(doc, force_cleared=False)
                    rec["dept_code"] = rec.get("dept_code") or dc.upper()
                    _merge_entrance_record(results_map, key, rec, 3)
            except Exception:
                pass
            try:
                for doc in poe_db[f"cleared_exam_can_{dc}"].find(match):
                    key, rec = _process_doc(doc, force_cleared=True)
                    rec["dept_code"] = rec.get("dept_code") or dc.upper()
                    _merge_entrance_record(results_map, key, rec, 3)
            except Exception:
                pass

        results = []
        for rec in results_map.values():
            rec.pop("_priority", None)
            results.append(rec)
        results.sort(key=lambda x: (x.get("dept_code", ""), x.get("dept_id", "")))
        return results

    except Exception as e:
        logger.error(f"Error fetching candidate entrance exam details for {applicant_id}: {e}")
        return []


def _interview_row_from_doc(doc):
    im = doc.get("interviewMarks") if doc.get("interviewMarks") is not None else \
         (doc.get("score50") if doc.get("score50") is not None else doc.get("marksC"))
    im_display = f"{im} / 50" if im is not None else "Not Evaluated"

    tot = doc.get("totalMeritScore") if doc.get("totalMeritScore") is not None else \
          (doc.get("totalMarks") if doc.get("totalMarks") is not None else doc.get("combined"))
    tot_display = f"{tot}" if tot is not None else "-"

    rank_val = doc.get("rank") or doc.get("rankLabel") or \
               (f"Rank {doc.get('departmentRank')}" if doc.get("departmentRank") else "-")
    status_val = doc.get("status") or doc.get("interviewStatus") or "-"

    att = doc.get("attendance") or "Present"
    att_remarks = doc.get("remarks") or ""
    pg_marks = doc.get("marksA") or doc.get("pg_marks_20")
    entrance_marks = doc.get("marksB") or doc.get("entranceExamScore") or doc.get("entranceScore")
    d_code = str(doc.get("dept_code") or "").upper().strip()
    app_key = str(doc.get("applicantId") or doc.get("regNo") or doc.get("app_id") or "")
    key = f"{app_key}::{d_code}" if d_code else (doc.get("candidateId") or app_key)

    return key, {
        "dept_id": doc.get("dept_id") or doc.get("applicationId") or "",
        "department": doc.get("departmentName") or doc.get("department") or d_code,
        "dept_code": d_code,
        "attendance": att,
        "attendance_remarks": att_remarks,
        "pg_marks": f"{pg_marks} / 20" if pg_marks is not None else "-",
        "entrance_exam_score": f"{entrance_marks} / 30" if entrance_marks is not None else "-",
        "interview_marks": im_display,
        "total_merit_score": tot_display,
        "status": status_val,
        "rank": rank_val
    }


@router.get("/my-interview")
def get_my_interview(current_user: dict = Depends(get_current_applicant)):
    """
    Interview details for the logged-in candidate.

    Cleared candidates: feci.consolidated_collection, then interview_evaluations + merit_rankings.
    Not-cleared candidates: shown as not eligible for interview (from poe_rp_db not-cleared tables).
    """
    applicant_id, id_list, email_list = _candidate_identifiers(current_user)
    if not id_list and not email_list:
        return []

    try:
        feci_db = get_database("feci")
        feci_match = _feci_candidate_filter(id_list, email_list)
        rows = {}

        try:
            for doc in feci_db.consolidated_collection.find(feci_match):
                key, rec = _interview_row_from_doc(doc)
                rows[key] = rec
        except Exception:
            pass

        if not rows:
            try:
                for doc in feci_db.interview_evaluations.find(feci_match):
                    key, rec = _interview_row_from_doc(doc)
                    rows[key] = rec
            except Exception:
                pass
            try:
                for doc in feci_db.merit_rankings.find(feci_match):
                    key, rec = _interview_row_from_doc(doc)
                    if key not in rows:
                        rows[key] = rec
                    else:
                        if rec.get("rank") and rec["rank"] != "-":
                            rows[key]["rank"] = rec["rank"]
                        if rec.get("total_merit_score") and rec["total_merit_score"] != "-":
                            rows[key]["total_merit_score"] = rec["total_merit_score"]
                        if rec.get("status") and rec["status"] != "-":
                            rows[key]["status"] = rec["status"]
            except Exception:
                pass

        # Not-cleared entrance candidates do not go to interview — still surface a row
        try:
            entrance_rows = get_my_entrance_exam(current_user)
            for ent in entrance_rows or []:
                if ent.get("is_cleared"):
                    continue
                d_code = str(ent.get("dept_code") or "").upper()
                key = f"{applicant_id}::{d_code}"
                already = any(
                    str(r.get("dept_code") or "").upper() == d_code for r in rows.values()
                )
                if already:
                    continue
                rows[key] = {
                    "dept_id": ent.get("dept_id") or "",
                    "department": ent.get("department") or d_code,
                    "dept_code": d_code,
                    "attendance": "—",
                    "attendance_remarks": "Entrance not cleared",
                    "pg_marks": "-",
                    "entrance_exam_score": ent.get("marks_scored") or "-",
                    "interview_marks": "Not Eligible",
                    "total_merit_score": "-",
                    "status": "NOT ELIGIBLE (Entrance not cleared)",
                    "rank": "—"
                }
        except Exception:
            pass

        results = list(rows.values())
        results.sort(key=lambda x: (x.get("dept_code", ""), x.get("dept_id", "")))
        return results

    except Exception as e:
        logger.error(f"Error fetching candidate interview details for {applicant_id}: {e}")
        return []


@router.get("/{application_id}")
def get_application_by_id(
    application_id: str,
    current_user: dict = Depends(get_current_applicant)
):
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Application record not found.")

    for app_doc in applicant.get("applications", []):
        if app_doc.get("application_id") == application_id or app_doc.get("permanent_application_id") == application_id:
            app_dict = dict(app_doc)
            display_id = get_or_create_display_application_id(app_dict)
            app_dict["application_id"] = display_id
            
            for pay_doc in applicant.get("payments", []):
                original_app_id = app_doc.get("application_id")
                perm_id = app_doc.get("permanent_application_id")
                pay_app_id = pay_doc.get("application_id")
                if pay_app_id in [original_app_id, perm_id, display_id] and pay_doc.get("payment_status") == "SUCCESSFUL":
                    if pay_doc.get("payment_type") == "ENTRANCE_EXAM":
                        app_dict["entrance_exam_applied"] = True
                        app_dict["entrance_fee_status"] = "PAID"
                        app_dict["entrance_transaction_id"] = pay_doc.get("transaction_id")
                        app_dict["entrance_payment_date"] = str(pay_doc.get("payment_date", ""))
                    else:
                        app_dict["payment"] = {
                            "payment_id": pay_doc.get("payment_id"),
                            "amount": float(pay_doc.get("amount", 2000.0)),
                            "payment_method": pay_doc.get("payment_method", "UPI"),
                            "transaction_id": pay_doc.get("transaction_id", "-"),
                            "status": pay_doc.get("payment_status", "SUCCESSFUL"),
                            "payment_date": str(pay_doc.get("payment_date", ""))
                        }
            if app_dict.get("payment") and app_dict["payment"].get("amount") is not None:
                app_dict["fee_amount"] = float(app_dict["payment"]["amount"])
            else:
                app_dict["fee_amount"] = calculate_application_fee(
                    category=applicant.get("category"),
                    gender=applicant.get("gender"),
                    pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
                )
            return app_dict
    
    raise HTTPException(status_code=404, detail="Application record not found.")

@router.get("/{application_id}/admission-form")
def download_ptu_admission_form(
    application_id: str,
    token: Optional[str] = Query(None),
    credentials: Optional[dict] = Depends(get_current_applicant_optional)
):
    """
    Downloads official PTU Ph.D. Admission Form in PDF format.
    CRITICAL RULE: Form is locked until BOTH entrance.status == 'COMPLETED' AND interview.status == 'COMPLETED'.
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
        
    # Strict Backend Enforcement: BOTH entrance and interview must be COMPLETED
    ent_status = str(app_doc.get("entrance_status", "")).upper().strip()
    int_status = str(app_doc.get("interview_status", "")).upper().strip()
    
    if not (ent_status == "COMPLETED" and int_status == "COMPLETED"):
        raise HTTPException(
            status_code=403, 
            detail="The official Ph.D Admission Form is locked and will be generated only after BOTH Entrance Examination and Interview are COMPLETED."
        )
        
    academic = applicant.get("academic_details") or {}
    
    # Find payment for this application
    payment = None
    for p in applicant.get("payments", []):
        if p.get("application_id") in [app_doc.get("application_id"), app_doc.get("permanent_application_id")]:
            payment = p
            break
    
    pdf_bytes = generate_ptu_admission_form_pdf(
        applicant_data=applicant,
        academic_data=academic,
        application_data=app_doc,
        payment_data=payment
    )
    
    filename = f"PTU_PhD_Admission_Form_{application_id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.get("/{application_id}/entrance-interview", response_model=EntranceInterviewSummary)
def get_entrance_interview_summary(
    application_id: str,
    current_user: dict = Depends(get_current_applicant)
):
    db = get_database()
    applicant_id = current_user["applicant_id"]
    
    applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant:
        raise HTTPException(status_code=404, detail="Application record not found.")
    
    app_doc = None
    for a in applicant.get("applications", []):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_doc = a
            break
    if not app_doc:
        raise HTTPException(status_code=404, detail="Application record not found.")

    # Fetch entrance exam score from poe_rp_db.can_exam_marks if available
    poe_score = get_poe_entrance_score(
        applicant_id=applicant_id,
        application_id=app_doc.get("application_id"),
        permanent_application_id=app_doc.get("permanent_application_id"),
        department_code=app_doc.get("department_code"),
        department_name=app_doc.get("department")
    )
    ent_marks = poe_score if poe_score is not None else app_doc.get("entrance_marks")
    ent_status = app_doc.get("entrance_status", "PENDING")
    if ent_marks is not None and ent_status == "PENDING":
        ent_status = "COMPLETED"

    # Strict check: Candidate must be ELIGIBLE + APPROVED by scrutiny + PUBLISHED
    is_sys_elig = (app_doc.get("system_eligibility") == "ELIGIBLE")
    is_approved = app_doc.get("scrutiny_status") in ["APPROVED", "ELIGIBLE"]
    is_published = app_doc.get("is_published") is True or app_doc.get("publication_status") == "PUBLISHED"
    
    if not (is_sys_elig and is_approved and is_published):
        return EntranceInterviewSummary(
            application_id=application_id,
            department=app_doc.get("department", ""),
            entrance_status=ent_status,
            entrance_marks=ent_marks,
            entrance_message="Entrance examination is scheduled only for candidates verified as ELIGIBLE, APPROVED by the Scrutiny Committee, and published.",
            interview_status="PENDING",
            interview_message="Interview evaluation is scheduled only for candidates verified as ELIGIBLE, APPROVED by the Scrutiny Committee, and published."
        )
        
    return EntranceInterviewSummary(
        application_id=application_id,
        department=app_doc.get("department", ""),
        entrance_status=ent_status,
        entrance_date=app_doc.get("entrance_date"),
        entrance_time=app_doc.get("entrance_time"),
        entrance_venue=app_doc.get("entrance_venue"),
        entrance_marks=ent_marks,
        entrance_rank=app_doc.get("entrance_rank"),
        entrance_result=app_doc.get("entrance_result"),
        entrance_message=app_doc.get("entrance_message", "Entrance examination details will be updated by the university."),
        interview_status=app_doc.get("interview_status", "PENDING"),
        interview_date=app_doc.get("interview_date"),
        interview_time=app_doc.get("interview_time"),
        interview_venue=app_doc.get("interview_venue"),
        interview_marks=app_doc.get("interview_marks"),
        interview_rank=app_doc.get("interview_rank"),
        interview_result=app_doc.get("interview_result"),
        interview_message=app_doc.get("interview_message", "Interview details will be updated by the university.")
    )

# =========================================================
# ADMIN ROUTER ENDPOINTS
# =========================================================

@admin_router.get("/applications")
def admin_list_applications(admin_user: dict = Depends(get_current_admin)):
    """
    Returns list of applications for Admin selection and evaluation (Entrance & Interview).
    STRICT FILTER: ONLY candidates who are ELIGIBLE for that department AND APPROVED by scrutiny.
    Ineligible, rejected, or unapproved applications are NOT included.
    """
    db = get_database()
    apps_list = []
    for applicant in db.applicants.find({}).sort("created_at", -1):
        state_val = applicant.get("state_ut_os") or applicant.get("state_status") or "Puducherry"
        is_ut = str(state_val).strip().lower() in ["puducherry", "ut", "union territory"]
        academic = applicant.get("academic_details") or {}

        for app in applicant.get("applications", []):
            d_code = app.get("department_code")
            is_sys_elig = (app.get("system_eligibility") == "ELIGIBLE")
            is_approved = app.get("scrutiny_status") in ["APPROVED", "ELIGIBLE"]
            
            # Recalculate if sys_elig is None
            if app.get("system_eligibility") is None:
                eval_res = evaluate_department_eligibility(
                    ug_degree=academic.get("ug_degree", ""),
                    ug_branch=academic.get("ug_branch", ""),
                    pg_degree=academic.get("pg_degree", ""),
                    pg_branch=academic.get("pg_branch", ""),
                    dept_code=d_code,
                    pg_mark_type=academic.get("pg_mark_type"),
                    pg_mark_value=academic.get("pg_mark_value"),
                    pg_percentage=academic.get("pg_percentage"),
                    pg_university=academic.get("pg_university"),
                    pg_college=academic.get("pg_college"),
                    category=applicant.get("category", "General"),
                    is_pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
                    ug_mark_type=academic.get("ug_mark_type"),
                    ug_mark_value=academic.get("ug_mark_value"),
                    ug_percentage=academic.get("ug_percentage")
                )
                is_sys_elig = eval_res["eligible"]
                is_approved = app.get("scrutiny_status") in ["APPROVED", "ELIGIBLE"]

            # Filter: MUST be ELIGIBLE + APPROVED + PUBLISHED
            is_published = app.get("is_published") is True or app.get("publication_status") == "PUBLISHED"
            if not (is_sys_elig and is_approved and is_published):
                continue

            doc = dict(app)
            display_id = get_or_create_display_application_id(doc)
            doc["application_id"] = display_id
            doc["internal_application_id"] = app.get("application_id")
            doc["applicant_name"] = applicant.get("name", "N/A")
            doc["applicant_email"] = applicant.get("email", "N/A")
            doc["mode_of_study"] = applicant.get("mode_of_study", "Full-Time")
            doc["category"] = applicant.get("category", "General")
            doc["state_ut_os"] = state_val
            doc["region"] = "UT" if is_ut else "OS"
            apps_list.append(doc)
    return apps_list

@admin_router.get("/applications/{application_id}")
def admin_get_application(application_id: str, admin_user: dict = Depends(get_current_admin)):
    db = get_database()
    
    # Find the applicant that contains this application
    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": application_id},
            {"applications.permanent_application_id": application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail="Application not found.")
    
    app_doc = None
    for a in applicant.get("applications", []):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_doc = dict(a)
            break
    if not app_doc:
        raise HTTPException(status_code=404, detail="Application not found.")

    # Validate that application is eligible and approved
    is_sys_elig = (app_doc.get("system_eligibility") == "ELIGIBLE")
    is_approved = app_doc.get("scrutiny_status") in ["APPROVED", "ELIGIBLE"]
    if not (is_sys_elig and is_approved):
        raise HTTPException(
            status_code=403,
            detail="Access restricted: Only candidates who are ELIGIBLE and APPROVED by scrutiny can be evaluated for Entrance & Interview."
        )

    display_id = get_or_create_display_application_id(app_doc)
    app_doc["display_application_id"] = display_id
    
    academic = applicant.get("academic_details") or {}
    state_val = applicant.get("state_ut_os") or applicant.get("state_status") or "Puducherry"
    is_ut = str(state_val).strip().lower() in ["puducherry", "ut", "union territory"]
    app_doc["applicant"] = {
        "name": applicant.get("name"),
        "email": applicant.get("email"),
        "gender": applicant.get("gender"),
        "category": applicant.get("category", "General"),
        "state_ut_os": state_val,
        "region": "UT" if is_ut else "OS",
        "mobile_number": applicant.get("mobile_number"),
        "mode_of_study": applicant.get("mode_of_study"),
        "fn_category": applicant.get("fn_category", False),
        "created_at": str(applicant.get("created_at")) if applicant.get("created_at") else None
    }
    app_doc["academic"] = {
        "ug_degree": academic.get("ug_degree"),
        "ug_branch": academic.get("ug_branch"),
        "ug_college": academic.get("ug_college"),
        "ug_university": academic.get("ug_university"),
        "ug_mark_type": academic.get("ug_mark_type"),
        "ug_mark_value": academic.get("ug_mark_value"),
        "ug_percentage": academic.get("ug_percentage"),
        "pg_degree": academic.get("pg_degree"),
        "pg_branch": academic.get("pg_branch"),
        "pg_college": academic.get("pg_college"),
        "pg_university": academic.get("pg_university"),
        "pg_mark_type": academic.get("pg_mark_type"),
        "pg_mark_value": academic.get("pg_mark_value"),
        "pg_percentage": academic.get("pg_percentage")
    }
    return app_doc

@admin_router.get("/rd/candidate/{identifier}")
def admin_get_rd_candidate_details(identifier: str, admin_user: dict = Depends(get_current_admin)):
    """
    READ-ONLY candidate details endpoint for Research Director.
    Returns full candidate profile, UG/PG details, applied departments,
    scrutiny/publication status, and entrance/interview scores.
    """
    db = get_database()
    clean_id = identifier.strip()

    applicant = db.applicants.find_one({
        "$or": [
            {"applicant_id": clean_id},
            {"applications.application_id": clean_id},
            {"applications.permanent_application_id": clean_id}
        ]
    })

    if not applicant:
        elig_doc = None
        for _dc, _col in get_all_eligible_collections(db):
            elig_doc = _col.find_one({"$or": [{"dept_id": clean_id}, {"app_id": clean_id}]})
            if elig_doc:
                break
        if elig_doc and elig_doc.get("app_id"):
            applicant = db.applicants.find_one({"applicant_id": elig_doc["app_id"]})

    if not applicant:
        raise HTTPException(status_code=404, detail=f"Candidate record '{identifier}' not found.")

    academic = applicant.get("academic_details") or {}
    state_val = applicant.get("state_ut_os") or applicant.get("state_status") or "Other State"
    is_ut = str(state_val).strip().lower() in ["puducherry", "ut", "union territory"]

    pg_score = academic.get("pg_score")
    if pg_score is None:
        if academic.get("pg_mark_value") is not None:
            from app.routes.applicants import calculate_pg_score
            pg_score = calculate_pg_score(
                academic.get("pg_mark_type", "PERCENTAGE"),
                academic.get("pg_mark_value", 0.0)
            )
        elif academic.get("pg_percentage") is not None:
            from app.routes.applicants import calculate_pg_score
            pg_score = calculate_pg_score(
                "PERCENTAGE",
                academic.get("pg_percentage", 0.0)
            )

    apps_list = []
    for a in applicant.get("applications", []):
        d_code = a.get("department_code") or ""
        dept_name = a.get("department") or settings.DEPARTMENTS.get(d_code, d_code)
        display_id = get_or_create_display_application_id(a)
        dept_id = resolve_department_id(applicant, a, db)
        if not display_id or not display_id.startswith("26"):
            if dept_id:
                display_id = dept_id

        poe_score = get_poe_entrance_score(
            applicant_id=applicant.get("applicant_id"),
            application_id=a.get("application_id"),
            permanent_application_id=dept_id or a.get("permanent_application_id"),
            department_code=d_code,
            department_name=dept_name
        )
        ent_marks = poe_score if poe_score is not None else a.get("entrance_marks")
        ent_status = a.get("entrance_status") or ("COMPLETED" if ent_marks is not None else "PENDING")

        entrance_info = {
            "status": ent_status,
            "date": a.get("entrance_date"),
            "time": a.get("entrance_time"),
            "venue": a.get("entrance_venue"),
            "mode": a.get("entrance_mode"),
            "marks": ent_marks,
            "rank": a.get("entrance_rank"),
            "result": a.get("entrance_result"),
            "message": a.get("entrance_message")
        }

        interview_info = {
            "status": a.get("interview_status"),
            "date": a.get("interview_date"),
            "time": a.get("interview_time"),
            "venue": a.get("interview_venue"),
            "mode": a.get("interview_mode"),
            "marks": a.get("interview_marks"),
            "rank": a.get("interview_rank"),
            "result": a.get("interview_result"),
            "message": a.get("interview_message")
        }

        apps_list.append({
            "application_id": display_id,
            "internal_application_id": a.get("application_id"),
            "department_id": dept_id or "",
            "dept_id": dept_id or "",
            "permanent_application_id": dept_id or "",
            "department_code": d_code,
            "department_name": dept_name,
            "fee_status": a.get("fee_status", "PENDING"),
            "system_eligibility": a.get("system_eligibility") or "",
            "eligibility_reason": a.get("eligibility_reason"),
            "scrutiny_status": a.get("scrutiny_status") or "PENDING",
            "scrutiny_remarks": a.get("scrutiny_remarks", ""),
            "is_published": a.get("is_published", False),
            "forwarded_to_ad": bool(a.get("forwarded_to_ad")),
            "forwarded_ad_at": str(a.get("forwarded_ad_at", "")),
            "forwarded_to_di": bool(a.get("forwarded_to_di")),
            "di_decision": a.get("di_decision", ""),
            "di_remarks": a.get("di_remarks", ""),
            "rejection_reason": a.get("rejection_reason") or a.get("di_remarks", ""),
            "entrance": entrance_info,
            "interview": interview_info
        })

    if not apps_list:
        _all_ec = []
        for _dc, _col in get_all_eligible_collections(db):
            _all_ec.extend(list(_col.find({"app_id": applicant.get("applicant_id")})))
        for ec in _all_ec:
            d_code = ec.get("dept_code") or ""
            dept_id = ec.get("dept_id")
            poe_score = get_poe_entrance_score(
                applicant_id=applicant.get("applicant_id"),
                application_id=dept_id,
                permanent_application_id=dept_id,
                department_code=d_code,
                department_name=ec.get("dept")
            )
            # Verify fee status from actual payment records
            ec_fee_confirmed = any(
                p.get("payment_status") == "SUCCESSFUL"
                and p.get("payment_type") != "ENTRANCE_EXAM"
                and p.get("application_id") == dept_id
                for p in applicant.get("payments", [])
            )
            apps_list.append({
                "application_id": dept_id,
                "internal_application_id": dept_id,
                "department_code": d_code,
                "department_name": ec.get("dept") or settings.DEPARTMENTS.get(d_code, d_code),
                "fee_status": "PAID" if ec_fee_confirmed else "PENDING",
                "system_eligibility": ec.get("eligibility", "ELIGIBLE"),
                "eligibility_reason": ec.get("remarks", ""),
                "scrutiny_status": "APPROVED",
                "scrutiny_remarks": ec.get("remarks", ""),
                "is_published": True,
                "entrance": {
                    "status": "COMPLETED" if poe_score is not None else "PENDING",
                    "marks": poe_score
                },
                "interview": {}
            })

    # Build documents list from embedded applicant.documents[] array
    # (Documents are stored embedded in the applicant document, not in a separate collection)
    docs_list = [
        {
            "document_id": d.get("document_id"),
            "document_type": d.get("document_type"),
            "original_filename": d.get("original_filename"),
            "file_url": f"/api/documents/file/{d.get('document_id')}" if d.get("document_id") else None,
            "verification_status": d.get("verification_status", "VERIFIED"),
            "uploaded_at": str(d.get("uploaded_at", ""))
        }
        for d in applicant.get("documents", [])
        if d.get("document_id")
    ]

    return {
        "applicant_id": applicant.get("applicant_id"),
        "name": applicant.get("name", "N/A"),
        "email": applicant.get("email", "N/A"),
        "dob": applicant.get("dob") or applicant.get("date_of_birth"),
        "age": applicant.get("age"),
        "phone": applicant.get("mobile_number") or applicant.get("phone", "N/A"),
        "gender": applicant.get("gender", "N/A"),
        "category": applicant.get("category", "General"),
        "state_ut_os": state_val,
        "region": "UT" if is_ut else "OS",
        "mode_of_study": applicant.get("mode_of_study", "Full-Time"),
        "fn_category": applicant.get("fn_category", False),
        "ug": {
            "degree": academic.get("ug_degree", "N/A"),
            "branch": academic.get("ug_branch", "N/A"),
            "college": academic.get("ug_college", "N/A"),
            "university": academic.get("ug_university", "N/A"),
            "mark_type": academic.get("ug_mark_type", "PERCENTAGE"),
            "mark_value": academic.get("ug_mark_value"),
            "percentage": academic.get("ug_percentage")
        },
        "pg": {
            "degree": academic.get("pg_degree", "N/A"),
            "branch": academic.get("pg_branch", "N/A"),
            "college": academic.get("pg_college", "N/A"),
            "university": academic.get("pg_university", "N/A"),
            "mark_type": academic.get("pg_mark_type", "PERCENTAGE"),
            "mark_value": academic.get("pg_mark_value"),
            "percentage": academic.get("pg_percentage"),
            "pg_score": pg_score
        },
        "applications": apps_list,
        "documents": docs_list
    }

@admin_router.put("/applications/{application_id}/entrance-interview")
def admin_update_entrance_interview(
    application_id: str,
    req: EntranceInterviewUpdateRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Updates Entrance Examination and Interview marks, status, venue, date, time, and rank.
    STRICT CHECK: Candidate must be ELIGIBLE and APPROVED by scrutiny for that department.
    """
    db = get_database()
    
    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": application_id},
            {"applications.permanent_application_id": application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail="Application record not found.")

    # Find the index of the application in the array
    app_idx = None
    target_app = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == application_id or a.get("permanent_application_id") == application_id:
            app_idx = i
            target_app = a
            break
    if app_idx is None:
        raise HTTPException(status_code=404, detail="Application record not found.")

    # Strict check: ELIGIBLE and APPROVED
    is_sys_elig = (target_app.get("system_eligibility") == "ELIGIBLE")
    is_approved = target_app.get("scrutiny_status") in ["APPROVED", "ELIGIBLE"]
    if not (is_sys_elig and is_approved):
        raise HTTPException(
            status_code=400,
            detail="Cannot update Entrance or Interview evaluation: candidate must be ELIGIBLE and APPROVED by scrutiny for this department."
        )

    update_fields = {f"applications.{app_idx}.updated_at": datetime.utcnow()}
    
    # Entrance Exam fields
    if req.entrance_status is not None:
        update_fields[f"applications.{app_idx}.entrance_status"] = req.entrance_status.strip().upper()
    if req.entrance_date is not None:
        update_fields[f"applications.{app_idx}.entrance_date"] = req.entrance_date.strip()
    if req.entrance_time is not None:
        update_fields[f"applications.{app_idx}.entrance_time"] = req.entrance_time.strip()
    if req.entrance_venue is not None:
        update_fields[f"applications.{app_idx}.entrance_venue"] = req.entrance_venue.strip()
    if req.entrance_mode is not None:
        update_fields[f"applications.{app_idx}.entrance_mode"] = req.entrance_mode.strip()
    if req.entrance_marks is not None:
        update_fields[f"applications.{app_idx}.entrance_marks"] = float(req.entrance_marks)
    if req.entrance_rank is not None:
        update_fields[f"applications.{app_idx}.entrance_rank"] = req.entrance_rank.strip()
    if req.entrance_result is not None:
        update_fields[f"applications.{app_idx}.entrance_result"] = req.entrance_result.strip().upper()
    if req.entrance_message is not None:
        update_fields[f"applications.{app_idx}.entrance_message"] = req.entrance_message.strip()

    # Interview fields
    if req.interview_status is not None:
        update_fields[f"applications.{app_idx}.interview_status"] = req.interview_status.strip().upper()
    if req.interview_date is not None:
        update_fields[f"applications.{app_idx}.interview_date"] = req.interview_date.strip()
    if req.interview_time is not None:
        update_fields[f"applications.{app_idx}.interview_time"] = req.interview_time.strip()
    if req.interview_venue is not None:
        update_fields[f"applications.{app_idx}.interview_venue"] = req.interview_venue.strip()
    if req.interview_mode is not None:
        update_fields[f"applications.{app_idx}.interview_mode"] = req.interview_mode.strip()
    if req.interview_marks is not None:
        update_fields[f"applications.{app_idx}.interview_marks"] = float(req.interview_marks)
    if req.interview_rank is not None:
        update_fields[f"applications.{app_idx}.interview_rank"] = req.interview_rank.strip()
    if req.interview_result is not None:
        update_fields[f"applications.{app_idx}.interview_result"] = req.interview_result.strip().upper()
    if req.interview_message is not None:
        update_fields[f"applications.{app_idx}.interview_message"] = req.interview_message.strip()

    db.applicants.update_one(
        {"_id": applicant["_id"]},
        {"$set": update_fields}
    )

    updated = db.applicants.find_one({"_id": applicant["_id"]})
    updated_app = updated["applications"][app_idx]
    return {
        "status": "success",
        "message": f"Entrance and Interview details updated successfully for Application {application_id}.",
        "application_id": application_id,
        "entrance_status": updated_app.get("entrance_status"),
        "entrance_marks": updated_app.get("entrance_marks"),
        "entrance_rank": updated_app.get("entrance_rank"),
        "interview_status": updated_app.get("interview_status"),
        "interview_marks": updated_app.get("interview_marks"),
        "interview_rank": updated_app.get("interview_rank")
    }


# =========================================================
# SCRUTINY DASHBOARD & ELIGIBILITY ENDPOINTS
# =========================================================

@admin_router.get("/scrutiny")
def admin_get_scrutiny_candidates(admin_user: dict = Depends(get_current_admin)):
    """
    Returns list of all candidates for Scrutiny Dashboard.
    Reads ONLY live data from applicants collection.
    Shows every applicant currently registered — no hardcoded count.
    """
    db = get_database()
    
    rows = []
    for applicant in db.applicants.find({}).sort("created_at", -1):
        applicant_id = applicant.get("applicant_id")
        academic = applicant.get("academic_details") or {}
        
        pg_score = academic.get("pg_score")
        if pg_score is None and academic.get("pg_mark_value") is not None:
            from app.routes.applicants import calculate_pg_score
            pg_score = calculate_pg_score(
                academic.get("pg_mark_type", "PERCENTAGE"),
                academic.get("pg_mark_value", 0.0)
            )

        # Build documents list from embedded documents
        docs_list = [
            {
                "document_id": d.get("document_id"),
                "document_type": d.get("document_type"),
                "original_filename": d.get("original_filename"),
                "file_url": f"/api/documents/file/{d.get('document_id')}" if d.get("document_id") else None,
                "verification_status": d.get("verification_status", "VERIFIED"),
                "uploaded_at": str(d.get("uploaded_at", ""))
            }
            for d in applicant.get("documents", [])
        ]

        applications = applicant.get("applications", [])
        
        if applications:
            for app in applications:
                d_code = app.get("department_code")
                sys_elig = app.get("system_eligibility")
                elig_reason = app.get("eligibility_reason")
                is_rule_elig = app.get("rule_eligible")
                
                if sys_elig is None or is_rule_elig is None:
                    eval_res = evaluate_department_eligibility(
                        ug_degree=academic.get("ug_degree", ""),
                        ug_branch=academic.get("ug_branch", ""),
                        pg_degree=academic.get("pg_degree", ""),
                        pg_branch=academic.get("pg_branch", ""),
                        dept_code=d_code,
                        pg_mark_type=academic.get("pg_mark_type"),
                        pg_mark_value=academic.get("pg_mark_value"),
                        pg_percentage=academic.get("pg_percentage"),
                        pg_university=academic.get("pg_university"),
                        pg_college=academic.get("pg_college"),
                        category=applicant.get("category", "General"),
                        is_pwd=bool(applicant.get("is_pwd") or applicant.get("pwd") or applicant.get("differently_abled")),
                        ug_mark_type=academic.get("ug_mark_type"),
                        ug_mark_value=academic.get("ug_mark_value"),
                        ug_percentage=academic.get("ug_percentage")
                    )
                    sys_elig = eval_res["system_eligibility"]
                    elig_reason = eval_res["reason"]
                    is_rule_elig = eval_res["eligible"]

                scrutiny_status = app.get("scrutiny_status") or "PENDING"
                display_app_id = get_or_create_display_application_id(app)
                dept_id = resolve_department_id(applicant, app, db)
                if not display_app_id or not display_app_id.startswith("26"):
                    if dept_id:
                        display_app_id = dept_id

                rows.append({
                    "application_id": display_app_id,
                    "internal_application_id": app.get("application_id"),
                    "department_id": dept_id or "",
                    "dept_id": dept_id or "",
                    "permanent_application_id": dept_id or "",
                    "applicant_id": applicant_id,
                    "scholar_name": applicant.get("name", "N/A"),
                    "email": applicant.get("email", ""),
                    "gender": applicant.get("gender", ""),
                    "category": applicant.get("category", "General"),
                    "state_ut_os": applicant.get("state_ut_os", ""),
                    "department_code": d_code,
                    "department_name": app.get("department") or settings.DEPARTMENTS.get(d_code, d_code),
                    "pg_degree": academic.get("pg_degree", "N/A"),
                    "pg_branch": academic.get("pg_branch", "N/A"),
                    "pg_score": pg_score,
                    "pg_percentage": academic.get("pg_percentage"),
                    "pg_mark_type": academic.get("pg_mark_type"),
                    "pg_mark_value": academic.get("pg_mark_value"),
                    "ug_degree": academic.get("ug_degree", "N/A"),
                    "ug_branch": academic.get("ug_branch", "N/A"),
                    "ug_percentage": academic.get("ug_percentage"),
                    "ug_mark_type": academic.get("ug_mark_type"),
                    "ug_mark_value": academic.get("ug_mark_value"),
                    "system_eligibility": sys_elig,
                    "eligibility_reason": elig_reason,
                    "rule_eligible": is_rule_elig,
                    "scrutiny_status": scrutiny_status,
                    "scrutiny_remarks": app.get("scrutiny_remarks", ""),
                    "rejection_reason": app.get("rejection_reason") or app.get("eligibility_reason") or app.get("di_remarks") or "",
                    "fee_status": app.get("fee_status", "PENDING"),
                    "is_published": app.get("is_published", False),
                    "forwarded_to_ad": bool(app.get("forwarded_to_ad")),
                    "forwarded_ad_at": str(app.get("forwarded_ad_at", "")),
                    "forwarded_to_di": bool(app.get("forwarded_to_di")),
                    "di_decision": app.get("di_decision", ""),
                    "di_remarks": app.get("di_remarks", ""),
                    "documents": docs_list,
                    "created_at": str(app.get("created_at", ""))
                })
        else:
            # Applicant registered but no department application yet — still show in scrutiny
            rows.append({
                "application_id": applicant_id,
                "internal_application_id": applicant_id,
                "applicant_id": applicant_id,
                "scholar_name": applicant.get("name", "N/A"),
                "email": applicant.get("email", ""),
                "gender": applicant.get("gender", ""),
                "category": applicant.get("category", "General"),
                "state_ut_os": applicant.get("state_ut_os", ""),
                "department_code": "",
                "department_name": "No department selected",
                "pg_degree": academic.get("pg_degree", "N/A"),
                "pg_branch": academic.get("pg_branch", "N/A"),
                "pg_score": pg_score,
                "ug_degree": academic.get("ug_degree", "N/A"),
                "ug_branch": academic.get("ug_branch", "N/A"),
                "system_eligibility": "PENDING",
                "eligibility_reason": "No department application submitted yet.",
                "rule_eligible": None,
                "scrutiny_status": "PENDING",
                "scrutiny_remarks": "",
                "fee_status": "PENDING",
                "is_published": False,
                "documents": docs_list,
                "created_at": str(applicant.get("created_at", ""))
            })
        
    return rows


@admin_router.post("/scrutiny/decision")
def save_scrutiny_decision(
    req: ScrutinyDecisionRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Saves scrutiny decision (APPROVED / REJECTED / PENDING) for a specific department application.
    """
    db = get_database()
    raw_dec = req.decision.strip().upper()
    if raw_dec in ["PENDING", "PENDING REVIEW"]:
        decision = "PENDING"
    elif raw_dec in ["APPROVED", "ELIGIBLE"]:
        decision = "APPROVED"
    elif raw_dec in ["REJECTED", "INELIGIBLE"]:
        decision = "REJECTED"
    else:
        raise HTTPException(status_code=400, detail="Decision must be APPROVED/ELIGIBLE, REJECTED/INELIGIBLE, or PENDING.")
    
    # Find the applicant containing this application
    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": req.application_id},
            {"applications.permanent_application_id": req.application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")
    
    app_idx = None
    app_doc = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == req.application_id or a.get("permanent_application_id") == req.application_id:
            app_idx = i
            app_doc = a
            break
    if app_idx is None:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")
    
    # Check if system-INELIGIBLE
    is_sys_eligible = (app_doc.get("system_eligibility") == "ELIGIBLE")
    if decision == "APPROVED" and not is_sys_eligible:
        raise HTTPException(
            status_code=400,
            detail="Cannot approve an academically ineligible application: system eligibility is INELIGIBLE."
        )
        
    now = datetime.utcnow()
    update_data = {
        f"applications.{app_idx}.scrutiny_status": decision,
        f"applications.{app_idx}.scrutiny_verification": "VERIFIED" if decision == "APPROVED" else ("REJECTED" if decision == "REJECTED" else "PENDING"),
        f"applications.{app_idx}.scrutiny_result": decision,
        f"applications.{app_idx}.scrutiny_remarks": (req.remarks or "").strip(),
        f"applications.{app_idx}.scrutinized_at": now,
        f"applications.{app_idx}.scrutinized_by": admin_user.get("email", "admin@ptuniv.edu.in"),
        f"applications.{app_idx}.updated_at": now
    }
    if decision == "APPROVED":
        update_data[f"applications.{app_idx}.rule_eligible"] = True
        update_data[f"applications.{app_idx}.published_eligibility_result"] = "ELIGIBLE" if app_doc.get("is_published") else app_doc.get("published_eligibility_result", "")
    elif decision == "REJECTED":
        update_data[f"applications.{app_idx}.rule_eligible"] = False
        update_data[f"applications.{app_idx}.published_eligibility_result"] = "INELIGIBLE"

    if app_doc.get("status") not in ["PAID", "SUBMITTED"]:
        update_data[f"applications.{app_idx}.status"] = decision
        
    db.applicants.update_one(
        {"_id": applicant["_id"]},
        {"$set": update_data}
    )

    # Permanent Application ID is assigned ONLY during department publication.
    # If decision is changed to non-APPROVED, revoke any previously assigned permanent ID and remove from eligible_candidates.
    perm_id = app_doc.get("permanent_application_id")
    if decision != "APPROVED" and perm_id:
        db.applicants.update_one(
            {"_id": applicant["_id"]},
            {"$set": {
                f"applications.{app_idx}.permanent_application_id": None,
                f"applications.{app_idx}.is_published": False,
                f"applications.{app_idx}.publication_status": "UNPUBLISHED"
            }}
        )
        # Delete from the department-specific eligible collection
        d_code_for_del = app_doc.get("department_code", "")
        if d_code_for_del:
            get_eligible_collection(db, d_code_for_del).delete_one({"dept_id": perm_id})
        else:
            # Fallback: search all collections
            for _dc, _col in get_all_eligible_collections(db):
                if _col.find_one({"dept_id": perm_id}):
                    _col.delete_one({"dept_id": perm_id})
                    break
        db.eligible_candidates.delete_one({"dept_id": perm_id})
    elif decision == "APPROVED" and perm_id and (app_doc.get("is_published") or app_doc.get("publication_status") == "PUBLISHED"):
        dept_name = app_doc.get("department") or settings.DEPARTMENTS.get(app_doc.get("department_code", ""), "")
        d_code = app_doc.get("department_code", "")
        acad = applicant.get("academic_details") or {}
        pg_score = acad.get("pg_score")
        if pg_score is None and acad.get("pg_mark_value") is not None:
            from app.routes.applicants import calculate_pg_score
            pg_score = calculate_pg_score(
                acad.get("pg_mark_type", "PERCENTAGE"),
                acad.get("pg_mark_value", 0.0)
            )
        elif pg_score is None and acad.get("pg_percentage") is not None:
            from app.routes.applicants import calculate_pg_score
            pg_score = calculate_pg_score(
                "PERCENTAGE",
                acad.get("pg_percentage", 0.0)
            )

        candidate_record = {
            "app_id": applicant.get("applicant_id", ""),
            "dept_id": perm_id,
            "name": applicant.get("name", ""),
            "mail_id": applicant.get("email", ""),
            "phone_no": applicant.get("mobile_number") or applicant.get("phone") or "",
            "eligibility": "ELIGIBLE",
            "remarks": (req.remarks or app_doc.get("eligibility_reason") or "Eligible and Verified").strip(),
            "dept": dept_name,
            "dept_code": d_code,
            "pg_marks_20": pg_score
        }
        get_eligible_collection(db, d_code).replace_one(
            {"dept_id": perm_id},
            candidate_record,
            upsert=True
        )
        # Also write to common eligible_candidates collection
        db.eligible_candidates.replace_one(
            {"dept_id": perm_id},
            candidate_record,
            upsert=True
        )
    
    return {
        "status": "success",
        "message": f"Application '{req.application_id}' marked as {decision}.",
        "application_id": req.application_id,
        "decision": decision
    }


@admin_router.post("/publish-eligible-list")
def publish_department_eligible_list(
    req: PublishEligibleListRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Publishes or unpublishes the eligible list for a specific department.
    At publication time, assigns permanent department-wise Application IDs
    to ELIGIBLE + APPROVED candidates. Stores the ID inside the same applicant document.
    Once assigned, permanent IDs are NEVER regenerated.
    """
    db = get_database()
    d_code = normalize_dept_code(req.department_code)
    now = datetime.utcnow()
    current_year = datetime.now().year
    
    # Process every applicant that has an application for this department
    for applicant in db.applicants.find({"applications.department_code": d_code}):
        for i, app in enumerate(applicant.get("applications", [])):
            if app.get("department_code") != d_code:
                continue
                
            is_elig = (app.get("system_eligibility") == "ELIGIBLE")
            is_approved = app.get("scrutiny_status") in ["APPROVED", "ELIGIBLE"]
            
            # Check that fee has actually been paid for this specific department application
            actual_app_id = app.get("application_id")
            perm_app_id = app.get("permanent_application_id")
            is_fee_paid = any(
                p.get("payment_status") == "SUCCESSFUL"
                and p.get("payment_type") != "ENTRANCE_EXAM"
                and p.get("application_id") in [actual_app_id, perm_app_id]
                for p in applicant.get("payments", [])
            )

            should_publish = (
                req.publish
                and is_elig
                and is_approved
                and is_fee_paid
                and ((app.get("final_approval") or "").strip().upper() == "APPROVED")
            )

            if should_publish:
                update = {
                    f"applications.{i}.is_published": True,
                    f"applications.{i}.publication_status": "PUBLISHED",
                    f"applications.{i}.published_eligibility_result": "ELIGIBLE",
                    f"applications.{i}.published_at": now,
                    f"applications.{i}.published_by": admin_user.get("email", "admin@ptuniv.edu.in"),
                    f"applications.{i}.updated_at": now
                }
                # Permanent ID should already exist from /final-approval. Do NOT regenerate.
                perm_id = app.get("permanent_application_id")
                if not perm_id:
                    perm_id = generate_department_permanent_id(
                        department_code=d_code,
                        gender=applicant.get("gender", ""),
                        year=current_year
                    )
                    update[f"applications.{i}.permanent_application_id"] = perm_id

                db.applicants.update_one({"_id": applicant["_id"]}, {"$set": update})

                dept_name = app.get("department") or settings.DEPARTMENTS.get(d_code, d_code)
                acad = applicant.get("academic_details") or {}
                pg_score = acad.get("pg_score")
                if pg_score is None and acad.get("pg_mark_value") is not None:
                    from app.routes.applicants import calculate_pg_score
                    pg_score = calculate_pg_score(
                        acad.get("pg_mark_type", "PERCENTAGE"),
                        acad.get("pg_mark_value", 0.0)
                    )
                elif pg_score is None and acad.get("pg_percentage") is not None:
                    from app.routes.applicants import calculate_pg_score
                    pg_score = calculate_pg_score(
                        "PERCENTAGE",
                        acad.get("pg_percentage", 0.0)
                    )

                candidate_record = {
                    "app_id": applicant.get("applicant_id", ""),
                    "dept_id": perm_id,
                    "name": applicant.get("name", ""),
                    "mail_id": applicant.get("email", ""),
                    "phone_no": applicant.get("mobile_number") or applicant.get("phone") or "",
                    "eligibility": "ELIGIBLE",
                    "remarks": (app.get("scrutiny_remarks") or app.get("eligibility_reason") or "Eligible and Verified").strip(),
                    "dept": dept_name,
                    "dept_code": d_code,
                    "pg_marks_20": pg_score
                }
                get_eligible_collection(db, d_code).replace_one(
                    {"dept_id": perm_id},
                    candidate_record,
                    upsert=True
                )
                db.eligible_candidates.replace_one(
                    {"dept_id": perm_id},
                    candidate_record,
                    upsert=True
                )
            elif not req.publish:
                # Unpublish — but do NOT remove permanent_application_id once assigned
                db.applicants.update_one(
                    {"_id": applicant["_id"]},
                    {"$set": {
                        f"applications.{i}.is_published": False,
                        f"applications.{i}.publication_status": "UNPUBLISHED",
                        f"applications.{i}.updated_at": now
                    }}
                )
                perm_id = app.get("permanent_application_id")
                if perm_id:
                    get_eligible_collection(db, d_code).delete_one({"dept_id": perm_id})
                    db.eligible_candidates.delete_one({"dept_id": perm_id})    
    return {
        "status": "success",
        "department_code": d_code,
        "is_published": req.publish,
        "message": f"Eligible candidates list for {d_code} has been {'published' if req.publish else 'unpublished'}."
    }


# =========================================================
# FACULTY-GROUP → DEPARTMENT MAPPING
# =========================================================

AD_ROLE_TO_DEPTS = {
    "associate_dean_circuit":    ["EEE", "EIE", "ECE"],
    "associate_dean_computer":   ["CSE", "IT"],
    "associate_dean_civil":      ["CE", "CHE"],
    "associate_dean_mechanical": ["ME"],
    "associate_dean_arts_science": ["PHY", "Chemistry", "CHY", "MAT", "ENG", "CS"],
}


# =========================================================
# RESEARCH DIRECTOR → ASSOCIATE DEAN FORWARDING
# =========================================================

@admin_router.post("/forward-to-ad")
def forward_to_associate_dean(
    req: ForwardToAdRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Research Director forwards an application to its department's Associate Dean.
    """
    db = get_database()
    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": req.application_id},
            {"applications.permanent_application_id": req.application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    app_idx = None
    target_app = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == req.application_id or a.get("permanent_application_id") == req.application_id:
            app_idx = i
            target_app = a
            break
    if app_idx is None:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    now = datetime.utcnow()
    update_data = {
        f"applications.{app_idx}.forwarded_to_ad": True,
        f"applications.{app_idx}.forwarded_by": req.forwarded_by or admin_user.get("email", "research_director@ptuniv.edu.in"),
        f"applications.{app_idx}.forwarded_ad_remarks": (req.remarks or "").strip(),
        f"applications.{app_idx}.forwarded_ad_at": now,
        f"applications.{app_idx}.updated_at": now
    }
    db.applicants.update_one({"_id": applicant["_id"]}, {"$set": update_data})

    return {
        "status": "success",
        "message": f"Application '{req.application_id}' forwarded to Associate Dean.",
        "application_id": req.application_id
    }


@admin_router.post("/forward-all-to-ad")
def forward_all_to_associate_dean(
    req: Optional[ForwardAllToAdRequest] = None,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Research Director forwards all unforwarded applications to Associate Deans.
    Already forwarded applications are left untouched.
    """
    db = get_database()
    now = datetime.utcnow()
    forwarded_by = (req.forwarded_by if req else None) or admin_user.get("email", "research_director@ptuniv.edu.in")
    remarks = (req.remarks or "").strip() if req else ""
    dept_filter = (req.department_code or "").strip().upper() if req else ""
    if dept_filter in ["CHEMISTRY", "CHY", "CHEM"]:
        dept_match = {"CHEMISTRY", "CHY", "CHEM"}
    elif dept_filter:
        dept_match = {dept_filter}
    else:
        dept_match = None

    forwarded_count = 0
    query = {"applications": {"$elemMatch": {"forwarded_to_ad": {"$ne": True}}}}
    applicants = list(db.applicants.find(query))

    for applicant in applicants:
        updates = {}
        for i, a in enumerate(applicant.get("applications", [])):
            if not a.get("forwarded_to_ad"):
                d_code = str(a.get("department_code") or "").strip().upper()
                if dept_match and d_code not in dept_match:
                    continue
                updates[f"applications.{i}.forwarded_to_ad"] = True
                updates[f"applications.{i}.forwarded_by"] = forwarded_by
                updates[f"applications.{i}.forwarded_ad_remarks"] = remarks
                updates[f"applications.{i}.forwarded_ad_at"] = now
                updates[f"applications.{i}.updated_at"] = now
                forwarded_count += 1
        if updates:
            db.applicants.update_one({"_id": applicant["_id"]}, {"$set": updates})

    return {
        "status": "success",
        "message": f"Forwarded {forwarded_count} applicant(s) to Associate Dean.",
        "forwarded_count": forwarded_count
    }


# =========================================================
# ASSOCIATE DEAN → DEPARTMENT IN-CHARGE FORWARDING
# =========================================================

@admin_router.post("/forward-to-di")
def forward_to_department_incharge(
    req: ForwardToDiRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Associate Dean forwards an application to its Department In-charge.
    """
    db = get_database()
    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": req.application_id},
            {"applications.permanent_application_id": req.application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    app_idx = None
    target_app = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == req.application_id or a.get("permanent_application_id") == req.application_id:
            app_idx = i
            target_app = a
            break
    if app_idx is None:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    now = datetime.utcnow()
    update_data = {
        f"applications.{app_idx}.forwarded_to_di": True,
        f"applications.{app_idx}.forwarded_di_by": req.forwarded_by or admin_user.get("email", "associate_dean@ptuniv.edu.in"),
        f"applications.{app_idx}.forwarded_di_remarks": (req.remarks or "").strip(),
        f"applications.{app_idx}.forwarded_di_at": now,
        f"applications.{app_idx}.updated_at": now
    }
    db.applicants.update_one({"_id": applicant["_id"]}, {"$set": update_data})

    return {
        "status": "success",
        "message": f"Application '{req.application_id}' forwarded to Department In-charge.",
        "application_id": req.application_id
    }


@admin_router.post("/forward-all-to-di")
def forward_all_to_department_incharge(
    req: Optional[ForwardAllToDiRequest] = None,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Associate Dean forwards all unforwarded applications to Department In-charge.
    Only forwards applications that have already been forwarded_to_ad=True,
    belonging to the AD's faculty group, and not yet forwarded_to_di.
    Already forwarded applications are left untouched.
    """
    role = admin_user.get("role", "")
    allowed_depts = AD_ROLE_TO_DEPTS.get(role, [])
    # If superadmin or admin or research_director, permit all departments
    if not allowed_depts and role not in ["admin", "superadmin", "research_director"]:
        raise HTTPException(
            status_code=403,
            detail="Access denied: your role is not assigned to any faculty group."
        )

    allowed_upper = {d.upper() for d in allowed_depts} if allowed_depts else None
    if allowed_upper and ("CHEMISTRY" in allowed_upper or "CHY" in allowed_upper):
        allowed_upper.update({"CHEMISTRY", "CHY", "CHEM"})

    dept_filter = (req.department_code or "").strip().upper() if req else ""
    if dept_filter in ["CHEMISTRY", "CHY", "CHEM"]:
        filter_match = {"CHEMISTRY", "CHY", "CHEM"}
    elif dept_filter:
        filter_match = {dept_filter}
    else:
        filter_match = None

    db = get_database()
    now = datetime.utcnow()
    forwarded_by = (req.forwarded_by if req else None) or admin_user.get("email", "associate_dean@ptuniv.edu.in")
    remarks = (req.remarks or "").strip() if req else ""

    forwarded_count = 0
    query = {"applications": {"$elemMatch": {"forwarded_to_ad": True, "forwarded_to_di": {"$ne": True}}}}
    applicants = list(db.applicants.find(query))

    for applicant in applicants:
        updates = {}
        for i, a in enumerate(applicant.get("applications", [])):
            if a.get("forwarded_to_ad") and not a.get("forwarded_to_di"):
                d_code = str(a.get("department_code") or "").strip().upper()
                if allowed_upper and d_code not in allowed_upper:
                    continue
                if filter_match and d_code not in filter_match:
                    continue
                updates[f"applications.{i}.forwarded_to_di"] = True
                updates[f"applications.{i}.forwarded_di_by"] = forwarded_by
                updates[f"applications.{i}.forwarded_di_remarks"] = remarks
                updates[f"applications.{i}.forwarded_di_at"] = now
                updates[f"applications.{i}.updated_at"] = now
                forwarded_count += 1
        if updates:
            db.applicants.update_one({"_id": applicant["_id"]}, {"$set": updates})

    return {
        "status": "success",
        "message": f"Forwarded {forwarded_count} applicant(s) to Department In-charge.",
        "forwarded_count": forwarded_count
    }


# =========================================================
# DEPARTMENT IN-CHARGE APPROVE / REJECT
# =========================================================

@admin_router.post("/department-incharge-decision")
def save_department_incharge_decision(
    req: DepartmentInchargeDecisionRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Department In-charge approves or rejects an application for a specific department.
    Independent per-department decision.
    """
    db = get_database()
    raw_dec = req.decision.strip().upper()
    if raw_dec in ["APPROVED", "ELIGIBLE", "APPROVE"]:
        decision = "APPROVED"
    elif raw_dec in ["REJECTED", "INELIGIBLE", "REJECT"]:
        decision = "REJECTED"
    else:
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED.")

    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": req.application_id},
            {"applications.permanent_application_id": req.application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    app_idx = None
    target_app = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == req.application_id or a.get("permanent_application_id") == req.application_id:
            app_idx = i
            target_app = a
            break
    if app_idx is None:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    now = datetime.utcnow()
    update_data = {
        f"applications.{app_idx}.di_decision": decision,
        f"applications.{app_idx}.di_remarks": (req.remarks or "").strip(),
        f"applications.{app_idx}.di_verified_by": admin_user.get("email", "dept_incharge@ptuniv.edu.in"),
        f"applications.{app_idx}.di_verified_at": now,
        f"applications.{app_idx}.updated_at": now,
        # Also propagate to scrutiny_status so the existing fee-confirmation flow is triggered
        f"applications.{app_idx}.scrutiny_status": decision,
        f"applications.{app_idx}.scrutiny_remarks": (req.remarks or "").strip(),
        f"applications.{app_idx}.scrutinized_at": now,
        f"applications.{app_idx}.scrutinized_by": admin_user.get("email", "dept_incharge@ptuniv.edu.in"),
    }
    d_code = normalize_dept_code(target_app.get("department_code", ""))
    is_fee_paid = (target_app.get("fee_status") == "PAID") or any(
        p.get("payment_status") == "SUCCESSFUL"
        and p.get("payment_type") != "ENTRANCE_EXAM"
        and p.get("application_id") in [target_app.get("application_id"), target_app.get("permanent_application_id")]
        for p in applicant.get("payments", [])
    )
    perm_id = target_app.get("permanent_application_id")

    if decision == "APPROVED":
        # Validate department-specific eligibility before allowing approval
        dept_eligibility = (target_app.get("system_eligibility") or "").strip().upper()
        if dept_eligibility == "INELIGIBLE":
            raise HTTPException(
                status_code=400,
                detail=f"Cannot approve: applicant is INELIGIBLE for department '{target_app.get('department_code', 'N/A')}'. "
                       f"Reason: {target_app.get('eligibility_reason') or 'Does not meet department eligibility criteria.'}"
            )
        update_data[f"applications.{app_idx}.rule_eligible"] = True
        update_data[f"applications.{app_idx}.scrutiny_verification"] = "VERIFIED"
        # NOTE: Department ID is NOT generated here.
        # ID generation requires: di_decision=APPROVED + fee paid + final_approval=APPROVED.
        # The final_approval endpoint (/api/admin/final-approval) handles ID generation.
    else:
        update_data[f"applications.{app_idx}.rule_eligible"] = False
        update_data[f"applications.{app_idx}.scrutiny_verification"] = "REJECTED"
        if perm_id:
            get_eligible_collection(db, d_code).delete_one({"dept_id": perm_id})
            db.eligible_candidates.delete_one({"dept_id": perm_id})

    db.applicants.update_one({"_id": applicant["_id"]}, {"$set": update_data})

    return {
        "status": "success",
        "message": f"Application '{req.application_id}' marked as {decision} by Department In-charge.",
        "application_id": req.application_id,
        "department_id": perm_id,
        "decision": decision
    }



# =========================================================
# DEPARTMENT IN-CHARGE FINAL APPROVAL
# Generates Department ID ONLY after all three conditions:
#   1. di_decision = APPROVED
#   2. fee_status = PAID
#   3. final_approval = APPROVED (this endpoint)
# =========================================================

@admin_router.post("/final-approval")
def save_final_approval(
    req: FinalApprovalRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Department In-charge gives FINAL APPROVAL after verifying payment.
    Generates permanent Department ID ONLY when all three conditions are met:
      1. di_decision == APPROVED (initial eligibility approval)
      2. fee_status == PAID (student has paid)
      3. final_approval == APPROVED (this separate final approval step)

    Payment alone never generates an ID.
    Initial eligibility approval alone never generates an ID.
    """
    db = get_database()
    now = datetime.utcnow()

    applicant = db.applicants.find_one({
        "$or": [
            {"applications.application_id": req.application_id},
            {"applications.permanent_application_id": req.application_id}
        ]
    })
    if not applicant:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    app_idx = None
    target_app = None
    for i, a in enumerate(applicant.get("applications", [])):
        if a.get("application_id") == req.application_id or a.get("permanent_application_id") == req.application_id:
            app_idx = i
            target_app = a
            break
    if app_idx is None:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    # Condition 1: Initial eligibility approval must be APPROVED
    di_decision = (target_app.get("di_decision") or "").strip().upper()
    if di_decision != "APPROVED":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot give final approval: initial eligibility decision is '{di_decision or 'PENDING'}'. "
                   f"Department In-charge must first approve eligibility before final approval."
        )

    # Condition 1b: Department-specific eligibility must not be INELIGIBLE
    dept_eligibility = (target_app.get("system_eligibility") or "").strip().upper()
    if dept_eligibility == "INELIGIBLE":
        raise HTTPException(
            status_code=400,
            detail=f"Cannot give final approval: applicant is INELIGIBLE for department '{target_app.get('department_code', 'N/A')}'. "
                   f"Reason: {target_app.get('eligibility_reason') or 'Does not meet department eligibility criteria.'}"
        )

    # Condition 2: Fee must be paid
    is_fee_paid = (target_app.get("fee_status") == "PAID") or any(
        p.get("payment_status") == "SUCCESSFUL"
        and p.get("payment_type") != "ENTRANCE_EXAM"
        and p.get("application_id") in [target_app.get("application_id"), target_app.get("permanent_application_id")]
        for p in applicant.get("payments", [])
    )
    if not is_fee_paid:
        raise HTTPException(
            status_code=400,
            detail="Cannot give final approval: department application fee has not been paid. "
                   "Student must pay the fee before final approval can be given."
        )

    d_code = normalize_dept_code(target_app.get("department_code", ""))
    perm_id = target_app.get("permanent_application_id")

    # Condition 3: Generate Department ID only if not already generated (prevent duplicates)
    if not perm_id:
        perm_id = generate_department_permanent_id(
            department_code=d_code,
            gender=applicant.get("gender", ""),
            year=now.year
        )

    update_data = {
        f"applications.{app_idx}.final_approval": "APPROVED",
        f"applications.{app_idx}.final_approval_by": admin_user.get("email", "dept_incharge@ptuniv.edu.in"),
        f"applications.{app_idx}.final_approval_at": now,
        f"applications.{app_idx}.permanent_application_id": perm_id,
        f"applications.{app_idx}.display_application_id": perm_id,
        f"applications.{app_idx}.updated_at": now
    }

    # Upsert into department-specific and common eligible_candidates collections
    dept_name = target_app.get("department") or settings.DEPARTMENTS.get(d_code, d_code)
    acad = applicant.get("academic_details") or {}
    pg_score = acad.get("pg_score")
    if pg_score is None and acad.get("pg_mark_value") is not None:
        from app.routes.applicants import calculate_pg_score
        pg_score = calculate_pg_score(acad.get("pg_mark_type", "PERCENTAGE"), acad.get("pg_mark_value", 0.0))
    elif pg_score is None and acad.get("pg_percentage") is not None:
        from app.routes.applicants import calculate_pg_score
        pg_score = calculate_pg_score("PERCENTAGE", acad.get("pg_percentage", 0.0))

    candidate_record = {
        "app_id": applicant.get("applicant_id", ""),
        "dept_id": perm_id,
        "name": applicant.get("name", ""),
        "mail_id": applicant.get("email", ""),
        "phone_no": applicant.get("mobile_number") or applicant.get("phone") or "",
        "eligibility": "ELIGIBLE",
        "remarks": (req.remarks or target_app.get("di_remarks") or target_app.get("eligibility_reason") or "Eligible and Verified").strip(),
        "dept": dept_name,
        "dept_code": d_code,
        "pg_marks_20": pg_score
    }
    get_eligible_collection(db, d_code).replace_one({"dept_id": perm_id}, candidate_record, upsert=True)
    db.eligible_candidates.replace_one({"dept_id": perm_id}, candidate_record, upsert=True)

    db.applicants.update_one({"_id": applicant["_id"]}, {"$set": update_data})

    return {
        "status": "success",
        "message": f"Final approval granted. Department ID '{perm_id}' generated.",
        "application_id": req.application_id,
        "department_id": perm_id,
        "final_approval": "APPROVED"
    }


# =========================================================
# FACULTY-GROUP → DEPARTMENT MAPPING (backend copy of frontend AD_DEPARTMENTS)
# =========================================================

@admin_router.get("/ad/forwarded-candidates")
def ad_get_forwarded_candidates(admin_user: dict = Depends(get_current_admin)):
    """
    Associate Dean: returns all department applications that were forwarded_to_ad=True,
    filtered to only the departments belonging to the logged-in AD's faculty group.
    """
    role = admin_user.get("role", "")
    allowed_depts = AD_ROLE_TO_DEPTS.get(role, [])
    if not allowed_depts:
        raise HTTPException(
            status_code=403,
            detail="Access denied: your role is not assigned to any faculty group."
        )

    allowed_upper = {d.upper() for d in allowed_depts}
    # Also include CHEMISTRY variants
    if "CHEMISTRY" in allowed_upper or "CHY" in allowed_upper:
        allowed_upper.update({"CHEMISTRY", "CHY", "CHEM"})

    db = get_database()
    rows = []

    for applicant in db.applicants.find(
        {"applications": {"$elemMatch": {"forwarded_to_ad": True}}}
    ).sort("created_at", -1):
        academic = applicant.get("academic_details") or {}
        docs_list = [
            {
                "document_id": d.get("document_id"),
                "document_type": d.get("document_type"),
                "original_filename": d.get("original_filename"),
                "file_url": f"/api/documents/file/{d.get('document_id')}" if d.get("document_id") else None,
                "verification_status": d.get("verification_status", "VERIFIED"),
                "uploaded_at": str(d.get("uploaded_at", ""))
            }
            for d in applicant.get("documents", [])
        ]

        for app in applicant.get("applications", []):
            if not app.get("forwarded_to_ad"):
                continue
            d_code = app.get("department_code", "")
            if d_code.upper() not in allowed_upper:
                continue

            display_app_id = get_or_create_display_application_id(app)
            dept_id = resolve_department_id(applicant, app, db)
            if not display_app_id or not display_app_id.startswith("26"):
                if dept_id:
                    display_app_id = dept_id

            rows.append({
                "application_id": display_app_id,
                "internal_application_id": app.get("application_id"),
                "department_id": dept_id or "",
                "dept_id": dept_id or "",
                "permanent_application_id": dept_id or "",
                "applicant_id": applicant.get("applicant_id"),
                "scholar_name": applicant.get("name", "N/A"),
                "email": applicant.get("email", ""),
                "gender": applicant.get("gender", ""),
                "category": applicant.get("category", "General"),
                "state_ut_os": applicant.get("state_ut_os", ""),
                "department_code": d_code,
                "department_name": app.get("department") or settings.DEPARTMENTS.get(d_code, d_code),
                "pg_degree": academic.get("pg_degree", "N/A"),
                "pg_branch": academic.get("pg_branch", "N/A"),
                "pg_score": academic.get("pg_score"),
                "pg_percentage": academic.get("pg_percentage"),
                "pg_mark_type": academic.get("pg_mark_type"),
                "pg_mark_value": academic.get("pg_mark_value"),
                "ug_degree": academic.get("ug_degree", "N/A"),
                "ug_branch": academic.get("ug_branch", "N/A"),
                "ug_percentage": academic.get("ug_percentage"),
                "ug_mark_type": academic.get("ug_mark_type"),
                "ug_mark_value": academic.get("ug_mark_value"),
                "system_eligibility": app.get("system_eligibility", ""),
                "scrutiny_status": app.get("scrutiny_status", "PENDING"),
                "forwarded_to_ad": True,
                "forwarded_ad_at": str(app.get("forwarded_ad_at", "")),
                "forwarded_to_di": bool(app.get("forwarded_to_di")),
                "forwarded_di_at": str(app.get("forwarded_di_at", "")),
                "di_decision": app.get("di_decision", ""),
                "di_remarks": app.get("di_remarks", ""),
                "rejection_reason": app.get("rejection_reason") or app.get("eligibility_reason") or app.get("di_remarks") or "",
                "eligibility_reason": app.get("eligibility_reason") or "",
                "fee_status": app.get("fee_status", "PENDING"),
                "final_approval": app.get("final_approval", ""),
                "final_approval_at": str(app.get("final_approval_at", "")),
                "documents": docs_list,
                "created_at": str(app.get("created_at", ""))
            })

    return rows


# =========================================================
# DEPARTMENT IN-CHARGE — FORWARDED CANDIDATES VIEW
# =========================================================

@admin_router.get("/dic/forwarded-candidates")
def dic_get_forwarded_candidates(admin_user: dict = Depends(get_current_admin)):
    """
    Department/Admission In-charge: returns applications forwarded_to_di=True
    restricted to the department encoded in the admin token.
    """
    dept_code = (admin_user.get("department") or "").strip()
    if not dept_code:
        raise HTTPException(
            status_code=400,
            detail="Department not set in your session. Please log out and log in again with a department selected."
        )

    def _norm(c: str) -> str:
        c = str(c).strip().upper()
        if c in ("CHY", "CHEM", "CHEMISTRY"):
            return "CHEMISTRY"
        return c

    dept_norm = _norm(dept_code)

    db = get_database()
    rows = []

    for applicant in db.applicants.find(
        {"applications": {"$elemMatch": {"forwarded_to_di": True}}}
    ).sort("created_at", -1):
        academic = applicant.get("academic_details") or {}
        docs_list = [
            {
                "document_id": d.get("document_id"),
                "document_type": d.get("document_type"),
                "original_filename": d.get("original_filename"),
                "file_url": f"/api/documents/file/{d.get('document_id')}" if d.get("document_id") else None,
                "verification_status": d.get("verification_status", "VERIFIED"),
                "uploaded_at": str(d.get("uploaded_at", ""))
            }
            for d in applicant.get("documents", [])
        ]

        for app in applicant.get("applications", []):
            if not app.get("forwarded_to_di"):
                continue
            if _norm(app.get("department_code", "")) != dept_norm:
                continue

            display_app_id = get_or_create_display_application_id(app)
            dept_id = resolve_department_id(applicant, app, db)
            if not display_app_id or not display_app_id.startswith("26"):
                if dept_id:
                    display_app_id = dept_id

            rows.append({
                "application_id": display_app_id,
                "internal_application_id": app.get("application_id"),
                "department_id": dept_id or "",
                "dept_id": dept_id or "",
                "permanent_application_id": dept_id or "",
                "applicant_id": applicant.get("applicant_id"),
                "scholar_name": applicant.get("name", "N/A"),
                "email": applicant.get("email", ""),
                "gender": applicant.get("gender", ""),
                "category": applicant.get("category", "General"),
                "state_ut_os": applicant.get("state_ut_os", ""),
                "department_code": app.get("department_code", ""),
                "department_name": app.get("department") or settings.DEPARTMENTS.get(app.get("department_code", ""), ""),
                "pg_degree": academic.get("pg_degree", "N/A"),
                "pg_branch": academic.get("pg_branch", "N/A"),
                "pg_score": academic.get("pg_score"),
                "pg_percentage": academic.get("pg_percentage"),
                "pg_mark_type": academic.get("pg_mark_type"),
                "pg_mark_value": academic.get("pg_mark_value"),
                "ug_degree": academic.get("ug_degree", "N/A"),
                "ug_branch": academic.get("ug_branch", "N/A"),
                "ug_percentage": academic.get("ug_percentage"),
                "ug_mark_type": academic.get("ug_mark_type"),
                "ug_mark_value": academic.get("ug_mark_value"),
                "system_eligibility": app.get("system_eligibility", ""),
                "scrutiny_status": app.get("scrutiny_status", "PENDING"),
                "di_decision": app.get("di_decision", ""),
                "di_remarks": app.get("di_remarks", ""),
                "rejection_reason": app.get("rejection_reason") or app.get("eligibility_reason") or app.get("di_remarks") or "",
                "eligibility_reason": app.get("eligibility_reason") or "",
                "forwarded_to_di": True,
                "forwarded_di_at": str(app.get("forwarded_di_at", "")),
                "fee_status": app.get("fee_status", "PENDING"),
                "final_approval": app.get("final_approval", ""),
                "final_approval_at": str(app.get("final_approval_at", "")),
                "permanent_application_id": dept_id or "",
                "documents": docs_list,
                "created_at": str(app.get("created_at", ""))
            })

    return rows


