from datetime import datetime
from typing import Optional, List, Dict, Any
import re
from pydantic import BaseModel, Field, field_validator


def _validate_gmail(v: str) -> str:
    """
    Strict Gmail email validator:
    1. Must be a non-empty string.
    2. Trim leading/trailing whitespace.
    3. Convert to lowercase.
    4. Must match the pattern name@gmail.com exactly.
    """
    if not isinstance(v, str) or not v.strip():
        raise ValueError("Email address is required.")
    v = v.strip().lower()
    if not re.match(r'^[a-z0-9][a-z0-9._%+-]*@gmail\.com$', v):
        raise ValueError(
            "Invalid email format. Only valid Gmail addresses (e.g. yourname@gmail.com) are accepted."
        )
    return v


class ApplicantRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, description="Scholar full name")
    email: str = Field(..., description="Valid Gmail address (e.g. yourname@gmail.com)")
    password: str = Field(..., min_length=6)
    confirm_password: str = Field(..., min_length=6)

    @field_validator("email", mode="before")
    @classmethod
    def validate_email_format(cls, v):
        return _validate_gmail(v)

class ApplicantProfileUpdateRequest(BaseModel):
    dob: Optional[str] = Field(None, description="Date of birth in YYYY-MM-DD format")
    gender: str = Field(..., description="Male or Female")
    state_ut_os: str = Field(..., min_length=2, description="State / Union Territory or Outside State")
    category: Optional[str] = Field("General", description="Category: General, OBC, SC, ST, EWS, PH, Other")
    mobile_number: Optional[str] = Field("", description="Mobile number of the applicant")
    mode_of_study: Optional[str] = Field("Full-Time", description="Full-Time or Part-Time")
    fn_category: Optional[bool] = Field(False, description="True if candidate applied under Foreign National (FN) category")
    ug_degree: str = Field(..., min_length=2)
    ug_branch: str = Field(..., min_length=2)
    ug_college: str = Field(..., min_length=2)
    ug_university: str = Field(..., min_length=2)
    ug_percentage: Optional[float] = Field(None, description="UG percentage (0.0 to 100.0)")
    ug_mark_type: Optional[str] = Field("PERCENTAGE", description="PERCENTAGE or CGPA")
    ug_mark_value: Optional[float] = Field(None, description="Raw UG mark/CGPA value")
    pg_degree: str = Field(..., min_length=2)
    pg_branch: str = Field(..., min_length=2)
    pg_college: str = Field(..., min_length=2)
    pg_university: str = Field(..., min_length=2)
    pg_percentage: Optional[float] = Field(None, description="PG percentage (0.0 to 100.0)")
    pg_mark_type: Optional[str] = Field("PERCENTAGE", description="PERCENTAGE or CGPA")
    pg_mark_value: Optional[float] = Field(None, description="Raw PG mark/CGPA value")

class ApplicantLoginRequest(BaseModel):
    email: str = Field(..., description="Registered Gmail address")
    password: str

    @field_validator("email", mode="before")
    @classmethod
    def validate_email_format(cls, v):
        return _validate_gmail(v)

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    applicant_id: Optional[str] = ""
    name: str
    email: str
    role: Optional[str] = None
    sso_code: Optional[str] = None
    target_url: Optional[str] = None

class SsoCodeRequest(BaseModel):
    exam_id: Optional[str] = "PHD_ENTRANCE_2026_27"
    department: Optional[str] = None
    role: Optional[str] = None

class SsoCodeResponse(BaseModel):
    authorization_code: str
    target_url: str
    exam_id: str
    role: str


class AcademicDetailsSchema(BaseModel):
    ug_degree: str
    ug_branch: str
    ug_college: str
    ug_university: str
    ug_mark_type: Optional[str] = "PERCENTAGE"
    ug_mark_value: Optional[float] = None
    ug_percentage: Optional[float] = None
    pg_degree: str
    pg_branch: str
    pg_college: str
    pg_university: str
    pg_mark_type: Optional[str] = "PERCENTAGE"
    pg_mark_value: Optional[float] = None
    pg_percentage: Optional[float] = None
    pg_score: Optional[float] = None

class AcademicMarksUpdateRequest(BaseModel):
    ug_mark_type: str = Field(..., description="'PERCENTAGE' or 'CGPA'")
    ug_mark_value: float = Field(..., ge=0)
    pg_mark_type: str = Field(..., description="'PERCENTAGE' or 'CGPA'")
    pg_mark_value: float = Field(..., ge=0)

class ApplicantProfileResponse(BaseModel):
    applicant_id: Optional[str] = ""
    name: str
    dob: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = ""
    state_ut_os: Optional[str] = ""
    category: Optional[str] = "General"
    mobile_number: Optional[str] = None
    mode_of_study: Optional[str] = "Full-Time"
    fn_category: Optional[bool] = False
    profile_completed: Optional[bool] = False
    registration_stage: Optional[str] = "profile"
    email: str
    created_at: datetime
    academic_details: AcademicDetailsSchema

class DocumentChecklistItem(BaseModel):
    document_type: str
    title: str
    description: Optional[str] = ""
    requirement_level: str = "REQUIRED"  # REQUIRED, OPTIONAL, NOT_APPLICABLE
    condition_description: Optional[str] = None
    ptu_constraints: Optional[str] = None
    section: Optional[str] = None
    is_required: bool
    is_uploaded: bool
    verification_status: Optional[str] = None
    verification_reason: Optional[str] = None
    filename: Optional[str] = None
    uploaded_at: Optional[datetime] = None

class EntranceInterviewSummary(BaseModel):
    application_id: str
    department: str
    entrance_status: str = "PENDING"
    entrance_date: Optional[str] = None
    entrance_time: Optional[str] = None
    entrance_venue: Optional[str] = None
    entrance_marks: Optional[float] = None
    entrance_rank: Optional[str] = None
    entrance_result: Optional[str] = None
    entrance_message: str = "Entrance examination details will be updated by the university."
    interview_status: str = "PENDING"
    interview_date: Optional[str] = None
    interview_time: Optional[str] = None
    interview_venue: Optional[str] = None
    interview_marks: Optional[float] = None
    interview_rank: Optional[str] = None
    interview_result: Optional[str] = None
    interview_message: str = "Interview details will be updated by the university."

class AdminLoginRequest(BaseModel):
    username: str
    password: str
    role: Optional[str] = None
    department: Optional[str] = None

class EntranceInterviewUpdateRequest(BaseModel):
    entrance_status: Optional[str] = None
    entrance_date: Optional[str] = None
    entrance_time: Optional[str] = None
    entrance_venue: Optional[str] = None
    entrance_mode: Optional[str] = None
    entrance_marks: Optional[float] = None
    entrance_rank: Optional[str] = None
    entrance_result: Optional[str] = None
    entrance_message: Optional[str] = None

    interview_status: Optional[str] = None
    interview_date: Optional[str] = None
    interview_time: Optional[str] = None
    interview_venue: Optional[str] = None
    interview_mode: Optional[str] = None
    interview_marks: Optional[float] = None
    interview_rank: Optional[str] = None
    interview_result: Optional[str] = None
    interview_message: Optional[str] = None


class ForwardToAdRequest(BaseModel):
    application_id: str
    forwarded_by: Optional[str] = None
    remarks: Optional[str] = ""


class ForwardToDiRequest(BaseModel):
    application_id: str
    forwarded_by: Optional[str] = None
    remarks: Optional[str] = ""


class ForwardAllToAdRequest(BaseModel):
    department_code: Optional[str] = None
    forwarded_by: Optional[str] = None
    remarks: Optional[str] = ""


class ForwardAllToDiRequest(BaseModel):
    department_code: Optional[str] = None
    forwarded_by: Optional[str] = None
    remarks: Optional[str] = ""


class DepartmentInchargeDecisionRequest(BaseModel):
    application_id: str
    decision: str  # APPROVED / REJECTED
    remarks: Optional[str] = ""


class FinalApprovalRequest(BaseModel):
    application_id: str
    remarks: Optional[str] = ""

class ApplicationCreateRequest(BaseModel):
    department_code: str

class ApplicationResponse(BaseModel):
    application_id: str
    applicant_id: str
    year: int
    department: str
    department_code: str
    status: str
    created_at: datetime
    updated_at: datetime
    scrutiny_status: Optional[str] = "PENDING"
    scrutiny_remarks: Optional[str] = ""
    fee_status: Optional[str] = "PENDING"
    is_published: Optional[bool] = False
    entrance_status: Optional[str] = "PENDING"
    interview_status: Optional[str] = "PENDING"
    entrance_marks: Optional[float] = None
    interview_marks: Optional[float] = None
    entrance_date: Optional[str] = None
    entrance_time: Optional[str] = None
    entrance_venue: Optional[str] = None
    entrance_rank: Optional[str] = None
    entrance_result: Optional[str] = None
    entrance_message: Optional[str] = None
    entrance_exam_applied: Optional[bool] = False
    entrance_fee_status: Optional[str] = "PENDING"
    entrance_transaction_id: Optional[str] = None
    entrance_payment_date: Optional[str] = None
    payment: Optional[dict] = None

    class Config:
        extra = "allow"

class DocumentVerificationResult(BaseModel):
    document_id: str
    document_type: str
    verification_status: str  # VERIFIED, NOT_ELIGIBLE, NEEDS_MANUAL_REVIEW, DOCUMENT_MISSING
    verification_confidence: float
    verification_reason: str
    extracted_text_available: bool

class ApplicationVerificationSummary(BaseModel):
    application_id: str
    application_status: str  # ELIGIBLE, NOT_ELIGIBLE, NEEDS_MANUAL_REVIEW, DOCUMENTS_PENDING
    documents: List[DocumentVerificationResult]
    summary_message: str

class PaymentCreateRequest(BaseModel):
    application_id: str
    payment_method: str  # UPI, DEBIT_CARD, CREDIT_CARD, NET_BANKING

class PaymentResponse(BaseModel):
    payment_id: str
    application_id: str
    applicant_id: str
    amount: float
    payment_method: str
    transaction_id: str
    payment_reference: str
    payment_status: str
    payment_date: datetime
    entrance_exam_applied: Optional[bool] = False
    payment_type: Optional[str] = None
    receipt_title: Optional[str] = None

    class Config:
        extra = "allow"

class ScrutinyDecisionRequest(BaseModel):
    application_id: str
    decision: str = Field(..., description="ELIGIBLE, INELIGIBLE, or PENDING REVIEW")
    remarks: Optional[str] = ""

class BatchInterestedDepartmentsRequest(BaseModel):
    department_codes: List[str]

class PublishEligibleListRequest(BaseModel):
    department_code: str
    publish: bool

class EligibleCandidateUpdateRequest(BaseModel):
    name: Optional[str] = None
    mail_id: Optional[str] = None
    phone_no: Optional[str] = None
    remarks: Optional[str] = None
    eligibility: Optional[str] = None

