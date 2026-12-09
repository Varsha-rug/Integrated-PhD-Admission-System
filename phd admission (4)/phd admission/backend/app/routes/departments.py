from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from app.config import settings
from app.utils.security import get_current_applicant
from app.database.connection import get_database
from app.services.eligibility_service import get_applicant_department_eligibility

router = APIRouter(prefix="/api/departments", tags=["Departments"])

@router.get("")
def list_departments():
    """
    Returns centralized list of 13 supported PhD departments and department codes.
    """
    return [
        {"code": code, "name": name}
        for code, name in settings.DEPARTMENTS.items()
    ]

@router.get("/eligible")
def get_eligible_departments_for_applicant(current_user: dict = Depends(get_current_applicant)):
    """
    Returns eligible departments for the logged-in applicant based on stored UG/PG details.
    """
    db = get_database()
    applicant_id = current_user.get("applicant_id")
    email = current_user.get("email")
    
    applicant = None
    if applicant_id:
        applicant = db.applicants.find_one({"applicant_id": applicant_id})
    if not applicant and email:
        applicant = db.applicants.find_one({"email": email.lower()})
    applicant = applicant or {}
    academic = applicant.get("academic_details") or {}

    ug_degree = academic.get("ug_degree", "")
    ug_branch = academic.get("ug_branch", "")
    pg_degree = academic.get("pg_degree", "")
    pg_branch = academic.get("pg_branch", "")
        
    res = get_applicant_department_eligibility(
        ug_degree=ug_degree,
        ug_branch=ug_branch,
        pg_degree=pg_degree,
        pg_branch=pg_branch
    )
    return res

@router.get("/eligible-candidates")
def list_eligible_candidates_by_dept(department_code: str = None):
    """
    Returns department-wise list of eligible candidates dynamically generated from scrutiny decisions.
    PUBLIC / Student-facing: only departments whose eligible list has been formally
    PUBLISHED by the Admin are returned. Unpublished lists are never exposed.
    """
    from app.routes.applications import _build_eligible_candidates_rows
    return _build_eligible_candidates_rows(department_code, published_only=True)

@router.get("/published-departments", response_model=List[str])
def get_published_departments_list():
    """
    Returns list of department codes that have been published.
    Reads from the embedded applications inside applicants.
    """
    db = get_database()
    pipeline = [
        {"$unwind": "$applications"},
        {"$match": {"applications.is_published": True}},
        {"$group": {"_id": "$applications.department_code"}}
    ]
    results = list(db.applicants.aggregate(pipeline))
    return [r["_id"] for r in results if r.get("_id") and r.get("_id") in settings.DEPARTMENTS]
