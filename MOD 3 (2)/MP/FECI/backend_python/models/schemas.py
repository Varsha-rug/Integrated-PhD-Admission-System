from typing import Optional, List, Any, Dict
from pydantic import BaseModel, Field

class CandidateCreate(BaseModel):
    candidateId: Optional[str] = None
    name: str
    email: str
    department: str
    category: Optional[str] = None
    caste: Optional[str] = "GENERAL"
    gender: Optional[str] = "Male"
    academicYear: Optional[str] = "26"
    qualification: Optional[str] = "—"
    entranceScore: Optional[float] = 50.0

class InterviewUpdate(BaseModel):
    interviewMarks: Optional[float] = None
    maxInterviewMarks: Optional[float] = 50.0
    interviewStatus: Optional[str] = None
    interviewDate: Optional[Any] = None
    interviewNotes: Optional[str] = ""
    stateCategory: Optional[str] = None
    department: Optional[str] = None
    # Interview scheduling fields
    interviewStartTime: Optional[str] = None
    interviewEndTime: Optional[str] = None
    interviewVenue: Optional[str] = None
    interviewPanel: Optional[str] = None

class BatchInterviewItem(BaseModel):
    id: Optional[str] = None
    _id: Optional[str] = None
    interviewMarks: Optional[float] = None
    maxInterviewMarks: Optional[float] = 50.0
    interviewStatus: Optional[str] = None
    interviewNotes: Optional[str] = ""
    stateCategory: Optional[str] = None
    # Interview scheduling fields
    interviewStartTime: Optional[str] = None
    interviewEndTime: Optional[str] = None
    interviewVenue: Optional[str] = None
    interviewPanel: Optional[str] = None

class BatchInterviewUpdate(BaseModel):
    updates: List[BatchInterviewItem]

class MeritRecalculateRequest(BaseModel):
    entranceWeight: Optional[float] = None
    interviewWeight: Optional[float] = None
    shortlistLimit: Optional[int] = None
    waitlistLimit: Optional[int] = None

# ── Email sending schemas ─────────────────────────────────────────────────────

class SendCallLetterRequest(BaseModel):
    candidate_id: str  # MongoDB _id OR candidateId / applicantId

class SendAdminScheduleRequest(BaseModel):
    department: Optional[str] = "All"   # "All" or specific dept code e.g. "CSE"
    admin_email: str

class SendDeptListToHodRequest(BaseModel):
    department: str
    hod_email: Optional[str] = None
    hod_name: Optional[str] = None
    notes: Optional[str] = None

class BroadcastDeptCandidatesRequest(BaseModel):
    department: str

class UpdateHodRequest(BaseModel):
    email: str
    name: Optional[str] = None
    designation: Optional[str] = None

class CertificateVerificationUpdate(BaseModel):
    statuses: Dict[str, str] = Field(default_factory=dict)
    overallStatus: Optional[str] = "Pending"
    verifiedCount: Optional[int] = 0
    totalEntries: Optional[int] = 17
    notes: Optional[str] = ""
    sign: Optional[str] = None
    remarks: Optional[str] = None
    isLocked: Optional[bool] = None
    locked: Optional[bool] = None

class CandidateSignUpdate(BaseModel):
    sign: str = "P"  # "P" or "A"
    remarks: Optional[str] = None

class CandidateRemarksUpdate(BaseModel):
    remarks: str = ""

class MemberSheetData(BaseModel):
    crit1: Optional[float] = None
    crit2: Optional[float] = None
    crit3: Optional[float] = None
    crit4: Optional[float] = None
    total: Optional[float] = None

class InternalEvaluationUpdate(BaseModel):
    member: Optional[str] = None  # "pm1", "pm2", "researchDirector", "associateDean", "hod", "director"
    crit1: Optional[float] = None
    crit2: Optional[float] = None
    crit3: Optional[float] = None
    crit4: Optional[float] = None
    pm1: Optional[Any] = None
    pm2: Optional[Any] = None
    researchDirector: Optional[Any] = None
    associateDean: Optional[Any] = None
    hod: Optional[Any] = None
    director: Optional[Any] = None
    sheets: Optional[Dict[str, Any]] = None
    total: Optional[float] = None
    average: Optional[float] = None
    score50: Optional[float] = None
    remarks: Optional[str] = None

class BatchInternalEvaluationItem(BaseModel):
    id: Optional[str] = None
    _id: Optional[str] = None
    applicantId: Optional[str] = None
    member: Optional[str] = None
    crit1: Optional[float] = None
    crit2: Optional[float] = None
    crit3: Optional[float] = None
    crit4: Optional[float] = None
    pm1: Optional[Any] = None
    pm2: Optional[Any] = None
    researchDirector: Optional[Any] = None
    associateDean: Optional[Any] = None
    hod: Optional[Any] = None
    director: Optional[Any] = None
    sheets: Optional[Dict[str, Any]] = None
    total: Optional[float] = None
    average: Optional[float] = None
    score50: Optional[float] = None
    remarks: Optional[str] = None

class BatchInternalEvaluationUpdate(BaseModel):
    updates: List[BatchInternalEvaluationItem]
    member: Optional[str] = None



