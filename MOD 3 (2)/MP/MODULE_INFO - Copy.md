# MODULE_INFO.md — System Architecture & Technical Specifications

## 1. Project Technology

- **Backend Framework:** Python (FastAPI + Uvicorn)
  - Python Version: 3.10+
  - Web Server / ASGI: `uvicorn[standard]`
  - Validation & Serialization: `pydantic v2`
  - Document Database Driver: `pymongo[srv]`
  - Real-time Streaming: `sse-starlette` (Server-Sent Events)
  - PDF Generation & Rendering: `reportlab`, `xhtml2pdf`
  - HTTP Client: `httpx`
- **Frontend Framework:** JavaScript / React (Vite)
  - UI Library: React 18 (`react`, `react-dom`)
  - Build Tool & Dev Server: Vite 5 (`vite`, `@vitejs/plugin-react`)
  - Routing: `react-router-dom` v6
  - API Client: `axios`
  - Icons: `lucide-react`
  - Data Visualizations: `recharts`
- **Database Architecture:**
  - Cloud Database: MongoDB Atlas (`ptu-phd-cluster.c949gzl.mongodb.net`)
  - Primary Database: `feci`
  - Upstream Application System Database: `phd_admission_system`
  - Entrance Examination Clearing Database: `poe_rp_db`
  - Seamless Offline Resilience: Local JSON snapshot cache (`backend_python/offline_cache/`) with automatic mutation logging and cloud replay.

---

## 2. Frontend Folder Structure

```
FECI/frontend/
├── index.html                   # HTML entry point
├── package.json                 # Dependencies and npm scripts
├── package-lock.json
├── vite.config.js               # Vite build and proxy configuration
├── scripts/
│   └── dev-start.ps1            # PowerShell development startup script
├── public/
│   ├── admission_forms/         # Static PDF generated Ph.D. admission forms
│   └── consolidated_sheets/     # Generated department consolidated PDF evaluation sheets
└── src/
    ├── main.jsx                 # React root renderer
    ├── App.jsx                  # Main application router and shell layout
    ├── index.css                # Global stylesheet and Tailwind/base styles
    ├── components/
    │   ├── Header.jsx           # Top navigation bar with user profile & session info
    │   ├── Sidebar.jsx          # Collapsible navigation drawer for all module pages
    │   └── StatusBadge.jsx       # Visual status pill component (Approved, Pending, Rejected, etc.)
    ├── context/
    │   └── AuthContext.jsx      # Role-based authentication and active user context
    ├── hooks/
    │   └── useCandidateStream.js# Hook connecting to SSE stream for live candidate updates
    ├── pages/
    │   ├── Login.jsx            # Role-based login and department selector
    │   ├── Dashboard.jsx        # Admission system overview and quick statistics
    │   ├── RDDashboard.jsx      # Research Director dashboard with gatekeeper controls
    │   ├── DepartmentApplicants.jsx # Upstream applicant roster grouped by department
    │   ├── CandidateManagement.jsx  # Stage 1: Filtered eligible candidate roster
    │   ├── EligibilityResults.jsx   # Stage 2: Entrance test cutoff and qualification
    │   ├── CertificateVerification.jsx # Stage 3: 17-point statutory certificate scrutiny
    │   ├── InterviewConduction.jsx  # Stage 4: 6-panel rubric evaluation and scoring
    │   ├── MeritRanking.jsx     # Stage 5: Merit ranking and quota shortlisting
    │   ├── Rankings.jsx         # Candidate score tables and rank visualizations
    │   └── ConsolidatedCollection.jsx # Stage 6: Dynamic 12-column consolidated evaluation sheet
    ├── services/
    │   ├── api.js               # Centralized Axios client and API service methods
    │   └── seedCandidates.json  # Fallback candidate seeds for development
    └── utils/
        └── verification.js      # Statutory certificate checklist definitions and helpers
```

---

## 3. Backend Folder Structure

```
FECI/backend_python/
├── main.py                      # FastAPI application entry point, middleware, static mounts
├── config.py                    # Department constants, weights, and configuration maps
├── database.py                  # MongoDB Atlas connection manager and offline detection
├── offline_db.py                # Local JSON database engine and mutation replayer
├── sync_poe_to_feci.py          # Standalone batch synchronization from poe_rp_db to feci
├── complete_interview_evaluations.py # Script for automated 6-panel consensus scoring
├── sync_dept_ids.py             # Department ID mapping synchronization script
├── populate_internal_evaluations.py # Helper script for interview rubrics
├── requirements.txt             # Python package dependencies
├── ptu_logo_clean.png           # University crest for PDF header generation
├── ptu_logo_extracted.png       # Extracted university seal
├── models/
│   ├── __init__.py
│   └── schemas.py               # Pydantic request/response data models
├── routes/
│   ├── __init__.py
│   ├── auth.py                  # Role-based authentication routes
│   ├── candidates.py            # Master candidate pool, CRUD, PDF generation, progression
│   ├── applicants.py            # Upstream PhD applicants and shortlisted views
│   ├── results.py               # Entrance test eligibility results
│   ├── interviews.py            # Interview scheduling, rubric criteria, panel marks
│   ├── merit_ranking.py         # Merit calculation, ranking, and shortlisting
│   ├── process.py               # Stage progression metrics and pipeline status
│   ├── email.py                 # Call letter dispatch, HOD communication, SMTP
│   └── consolidated.py          # Consolidated Collection sync, JSON data, and PDF export
├── services/
│   ├── candidate_mapper.py      # Relational joiner across segregated MongoDB collections
│   ├── poe_sync_service.py      # Auto-sync service polling poe_rp_db every 15 seconds
│   ├── progression_service.py   # Multi-stage automatic progression state machine
│   ├── consolidated_service.py  # Consolidated evaluation calculation and ReportLab PDF generator
│   ├── pdf_service.py           # Ph.D. Admission Form PDF renderer using HTML/ReportLab
│   ├── email_service.py         # SMTP dispatch, HTML call letter builder
│   ├── interview_service.py     # Panel member scoring aggregation and marks conversion
│   ├── merit_service.py         # Composite score and department ranking algorithms
│   ├── processing_service.py    # Cutoff calculator and category rank processor
│   ├── shortlisted_service.py   # Shortlisting selection and waitlisting service
│   ├── stream_service.py        # Real-time Server-Sent Events (SSE) notification broker
│   └── sync_service.py          # Legacy synchronization worker from phd_admission_system
├── exports/
│   ├── sent_emails/             # Dispatched HTML and PDF call letter archives
│   └── shortlisted_pdfs/        # Pre-generated candidate admission form PDFs
└── offline_cache/               # Local JSON database storage files for offline resilience
    ├── applicants.json
    ├── applications.json
    ├── candidate.json
    ├── candidates.json
    ├── certificate_verifications.json
    ├── cleared_exam_can_dept.json
    ├── consolidated_collection.json
    ├── interview_evaluations.json
    ├── merit_rankings.json
    ├── offline_sync_log.json
    ├── process_status.json
    └── shortlisted_candidates.json
```

---

## 4. Main Backend Entry Point

- **File Path:** `FECI/backend_python/main.py`
- **Application Instance:** `main:app` (FastAPI instance)
- **Default Port:** `5000` (configurable via `PORT` environment variable)
- **Default Host:** `0.0.0.0`
- **Command to Execute:**
  ```powershell
  python -m uvicorn main:app --host 0.0.0.0 --port 5000 --reload
  ```

---

## 5 & 6. API Endpoints, HTTP Methods, Request Bodies & Responses

### 6.1 System & Health

#### `GET /`
- **Purpose:** System index check.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  {
    "status": "ok",
    "message": "PhD Admission System Backend running"
  }
  ```

#### `GET /api/health`
- **Purpose:** Health check verifying backend process and database state.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  {
    "status": "ok",
    "message": "PhD Admission System Backend running"
  }
  ```

---

### 6.2 Authentication & Roles (`/api/auth`)

#### `GET /api/auth/roles`
- **Purpose:** List all 6 institutional interview panel roles and departments.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  {
    "roles": [
      {
        "id": "qe_internal_1",
        "title": "QE Internal Expert Member 1",
        "departmentScoped": true
      },
      {
        "id": "research_director",
        "title": "Research Director",
        "departmentScoped": false
      }
    ],
    "departments": ["CSE", "IT", "ECE", "EEE", "Civil", "Mechanical", "Chemical", "EI", "ENG"]
  }
  ```

#### `POST /api/auth/login`
- **Purpose:** Authenticate panel member role with departmental or university-wide scope.
- **Request Body:**
  ```json
  {
    "roleId": "qe_internal_1",
    "department": "IT",
    "username": "faculty_it",
    "password": "secret_password"
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "user": {
      "id": "usr_94f8a1",
      "roleId": "qe_internal_1",
      "roleTitle": "QE Internal Expert Member 1",
      "department": "IT",
      "token": "tok_3b8a1c90..."
    }
  }
  ```

---

### 6.3 Candidates Management (`/api/candidates`)

#### `GET /api/candidates/`
- **Purpose:** Retrieve all candidate records enriched with verification, evaluation, and ranking details.
- **Query Parameters:** None.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  [
    {
      "candidateId": "PHD20260011::IT",
      "applicantId": "PHD20260011",
      "name": "Charan Raj",
      "email": "charan@example.com",
      "department": "IT",
      "gender": "Male",
      "caste": "GENERAL",
      "qualification": "M.Tech in Information Technology",
      "stateCategory": "Pondicherry",
      "academicYear": "2026-27",
      "entranceScore": 24.2,
      "eligibilityStatus": "Eligible",
      "interviewStatus": "Completed",
      "interviewMarks": 39.0,
      "meritScore": 79.2,
      "shortlistStatus": "Shortlisted"
    }
  ]
  ```

#### `GET /api/candidates/eligible`
- **Purpose:** Fetch candidates who have cleared the entrance examination.
- **Request Body:** None.
- **Response Structure (200 OK):** Array of eligible candidate objects.

#### `GET /api/candidates/stream`
- **Purpose:** Server-Sent Events (SSE) live stream delivering real-time candidate updates.
- **Response Type:** `text/event-stream`.

#### `POST /api/candidates/`
- **Purpose:** Create a new candidate entry.
- **Request Body (`CandidateCreate`):**
  ```json
  {
    "candidateId": "PHD20260099::CSE",
    "name": "John Doe",
    "email": "john@example.com",
    "department": "CSE",
    "category": "CSE",
    "caste": "GENERAL",
    "gender": "Male",
    "academicYear": "2026-27",
    "qualification": "M.Tech",
    "entranceScore": 25.0
  }
  ```
- **Response Structure (201 Created):**
  ```json
  {
    "success": true,
    "data": { "candidateId": "PHD20260099::CSE", "name": "John Doe" }
  }
  ```

#### `DELETE /api/candidates/{candidate_id}`
- **Purpose:** Delete a candidate record by MongoDB `_id`.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "message": "Candidate record removed successfully."
  }
  ```

#### `PUT /api/candidates/{candidate_id}/certificates`
- **Purpose:** Update 17-point statutory certificate verification statuses and lock state.
- **Request Body (`CertificateVerificationUpdate`):**
  ```json
  {
    "statuses": {
      "BIRTH_OR_HS_CERTIFICATE": "Verified",
      "UG_DEGREE_CERTIFICATE": "Verified",
      "PG_DEGREE_CERTIFICATE": "Verified"
    },
    "overallStatus": "Verified",
    "verifiedCount": 17,
    "totalEntries": 17,
    "sign": "P",
    "remarks": "Documents physically verified",
    "isLocked": true
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "message": "Certificate verification updated successfully."
  }
  ```

#### `PUT /api/candidates/{candidate_id}/sign`
- **Purpose:** Update candidate attendance signature ('P' for Present, 'A' for Absent).
- **Request Body (`CandidateSignUpdate`):**
  ```json
  {
    "sign": "P",
    "remarks": "Present in Hall A"
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": { "sign": "P", "attendance": "Present" }
  }
  ```

#### `PUT /api/candidates/{candidate_id}/remarks`
- **Purpose:** Update verification/attendance remarks for candidate.
- **Request Body (`CandidateRemarksUpdate`):**
  ```json
  {
    "remarks": "Candidate produced original transfer certificate."
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": { "remarks": "Candidate produced original transfer certificate." }
  }
  ```

#### `GET /api/candidates/{candidate_id}/certificates`
- **Purpose:** Fetch 17-point verification status for a specific candidate.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "candidateId": "PHD20260011::IT",
      "overallStatus": "Verified",
      "verifiedCount": 17,
      "totalEntries": 17,
      "statuses": { "BIRTH_OR_HS_CERTIFICATE": "Verified" },
      "isLocked": true,
      "sign": "P"
    }
  }
  ```

#### `GET /api/candidates/{candidate_id}/pdf` & `GET /api/candidates/pdf`
- **Purpose:** Stream the official Puducherry Technological University Ph.D. Admission PDF form.
- **Query Parameter:** `download: bool` (optional, default `false`).
- **Response Type:** `application/pdf`.

#### `POST /api/candidates/sync` & `POST /api/candidates/migrate`
- **Purpose:** Trigger safe synchronization from `poe_rp_db` into `feci`.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "count": 26
  }
  ```

#### `POST /api/candidates/progression/run` & `POST /api/candidates/progress`
- **Purpose:** Manually trigger automatic progression across Stages 1 through 6.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "stages": {
      "stage1_candidatesList": { "total": 26 },
      "stage2_eligibility": { "eligible": 26, "ineligible": 0 },
      "stage3_certificateVerification": { "approved": 26, "disqualified": 0 },
      "stage4_interviewConduction": { "completed": 26, "pending": 0 },
      "stage5_shortlistedCandidates": { "totalShortlisted": 26, "selected": 18, "waitlist": 8 },
      "stage6_consolidatedCollection": { "totalRecords": 26 }
    }
  }
  ```

#### `GET /api/candidates/progression-status` & `GET /api/candidates/progression/status`
- **Purpose:** Get status metrics for each admission pipeline stage from `process_status`.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "totalCandidates": 26,
      "eligibleCount": 26,
      "ineligibleCount": 0,
      "certApprovedCount": 26,
      "interviewCompletedCount": 26,
      "shortlistedCount": 26
    }
  }
  ```

---

### 6.4 Applicants (`/api/applicants`)

#### `GET /api/applicants/shortlisted`
- **Purpose:** Fetch department-grouped shortlisted candidate records.
- **Response Structure (200 OK):**
  ```json
  {
    "departments": {
      "IT": [
        {
          "candidateId": "PHD20260011::IT",
          "name": "Charan Raj",
          "departmentRank": 1,
          "totalMeritScore": 79.2,
          "shortlistStatus": "Shortlisted",
          "statusCode": "S"
        }
      ]
    }
  }
  ```

#### `GET /api/applicants/shortlisted-candidates`
- **Purpose:** Direct flat access to documents in `shortlisted_candidates`.
- **Response Structure (200 OK):** Array of shortlisted candidate documents.

#### `GET /api/applicants/shortlisted/pdf`, `GET /api/applicants/shortlisted/{candidate_id}/pdf`, & `GET /api/applicants/pdf`
- **Purpose:** Stream the generated Ph.D. Admission Form PDF for a shortlisted candidate.
- **Response Type:** `application/pdf`.

#### `GET /api/applicants/department-wise`
- **Purpose:** Retrieve raw applicant pool from `phd_admission_system` grouped by department.
- **Response Structure (200 OK):** Dictionary keyed by department code.

---

### 6.5 Eligibility Results (`/api/results`)

#### `GET /api/results/`
- **Purpose:** Fetch entrance examination results, cutoff thresholds, and qualification status.
- **Response Structure (200 OK):** Array of candidate results objects.

---

### 6.6 Interview Conduction (`/api/interviews`)

#### `GET /api/interviews/`
- **Purpose:** Retrieve candidates scheduled for interview with filters.
- **Query Parameters:** `department: str` (optional), `search: str` (optional).
- **Response Structure (200 OK):** Array of interview candidate records.

#### `GET /api/interviews/attendance`
- **Purpose:** Retrieve attendance checklist for interview conduction.
- **Response Structure (200 OK):** Array of candidate attendance records.

#### `PUT /api/interviews/{candidate_id}/marks`
- **Purpose:** Update candidate interview marks, status, and venue schedule.
- **Request Body (`InterviewUpdate`):**
  ```json
  {
    "interviewMarks": 39.0,
    "maxInterviewMarks": 50.0,
    "interviewStatus": "Completed",
    "interviewNotes": "Strong research proposal in Cloud Security",
    "interviewVenue": "Room 102, IT Block",
    "interviewPanel": "Panel A"
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "data": { "candidateId": "PHD20260011::IT", "interviewMarks": 39.0 }
  }
  ```

#### `POST /api/interviews/batch-marks`
- **Purpose:** Bulk update interview marks for multiple candidates.
- **Request Body (`BatchInterviewUpdate`):**
  ```json
  {
    "updates": [
      {
        "id": "6aea708b7f7d5e6e4c1a0a63",
        "interviewMarks": 40.0,
        "interviewStatus": "Completed"
      }
    ]
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "updatedCount": 1
  }
  ```

#### `PUT /api/interviews/{candidate_id}/internal-evaluation`
- **Purpose:** Submit 6-panel consensus rubric score for a candidate.
- **Request Body (`InternalEvaluationUpdate`):**
  ```json
  {
    "member": "hod",
    "crit1": 19.5,
    "crit2": 19.5,
    "crit3": 19.5,
    "crit4": 19.5,
    "total": 78.0,
    "score50": 39.0,
    "remarks": "Candidate recommended"
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "evaluation": { "score50": 39.0, "completedCount": 6, "allCompleted": true }
  }
  ```

#### `PUT /api/interviews/{candidate_id}/internal-evaluation/{member}`
- **Purpose:** Submit single panel member rubric scoring sheet.
- **Path Parameter:** `member: str` (`pm1`, `pm2`, `researchDirector`, `associateDean`, `hod`, `director`).
- **Request Body:** Rubric criteria object (`crit1`, `crit2`, `crit3`, `crit4`, `total`, `remarks`).
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "evaluation": { "member": "hod", "total": 78.0 }
  }
  ```

#### `POST /api/interviews/batch-internal-evaluation`
- **Purpose:** Bulk submit panel member rubric sheets.
- **Request Body (`BatchInternalEvaluationUpdate`):** List of candidate rubric updates.
- **Response Structure (200 OK):** Updated count and status.

---

### 6.7 Merit Ranking & Shortlisting (`/api/merit-ranking`)

#### `GET /api/merit-ranking/`
- **Purpose:** Retrieve composite merit rankings and quota allotment status.
- **Response Structure (200 OK):**
  ```json
  [
    {
      "candidateId": "PHD20260011::IT",
      "department": "IT",
      "entranceScore": 24.2,
      "interviewMarks": 39.0,
      "totalMeritScore": 79.2,
      "departmentRank": 1,
      "shortlistStatus": "Shortlisted",
      "categoryAllotted": "OPEN"
    }
  ]
  ```

#### `POST /api/merit-ranking/recalculate`
- **Purpose:** Recalculate composite merit scores with custom weights.
- **Request Body (`MeritRecalculateRequest`):**
  ```json
  {
    "entranceWeight": 30.0,
    "interviewWeight": 50.0,
    "shortlistLimit": 2,
    "waitlistLimit": 1
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "message": "Merit rankings recalculated successfully."
  }
  ```

#### `POST /api/merit-ranking/finalize`
- **Purpose:** Finalize department merit lists and lock shortlist rankings.
- **Request Body:** None.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "message": "Merit rankings finalized."
  }
  ```

#### `GET /api/merit-ranking/stats`
- **Purpose:** Summary statistics of rankings across departments.
- **Response Structure (200 OK):** Category and score distribution.

---

### 6.8 Pipeline Process Status (`/api/process`)

#### `GET /api/process/status`
- **Purpose:** Pipeline stage completion metrics.
- **Response Structure (200 OK):** Stage timestamps and candidate counts.

#### `POST /api/process/run`
- **Purpose:** Execute end-to-end admission process step.
- **Response Structure (200 OK):** Process execution summary.

---

### 6.9 Email Notifications (`/api/email`)

#### `GET /api/email/config`
- **Purpose:** Check SMTP configuration and sender status.
- **Response Structure (200 OK):**
  ```json
  {
    "configured": true,
    "host": "smtp.gmail.com",
    "port": 587,
    "sender": "PTU PhD Admissions"
  }
  ```

#### `POST /api/email/send-call-letter`
- **Purpose:** Dispatch interview call letter PDF to a specific candidate.
- **Request Body (`SendCallLetterRequest`):**
  ```json
  {
    "candidate_id": "PHD20260011::IT"
  }
  ```
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "message": "Call letter dispatched to candidate."
  }
  ```

#### `POST /api/email/send-all-eligible`
- **Purpose:** Dispatch call letters in bulk to all eligible candidates.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "sentCount": 26,
    "failedCount": 0
  }
  ```

#### `GET /api/email/hods` & `PUT /api/email/hods/{department}`
- **Purpose:** View and update department Head of Department contact emails.

#### `POST /api/email/director/send-dept-list-to-hod` & `POST /api/email/hod/broadcast-dept-candidates`
- **Purpose:** Departmental list dispatch from Director to HOD, and HOD candidate broadcast.

---

### 6.10 Consolidated Collection (`/api/consolidated-collection` & `/api/consolidated`)

#### `GET /api/consolidated-collection/` & `GET /api/consolidated-collection/data`
- **Purpose:** Returns the dynamic, database-driven 12-column consolidated evaluation sheet for all or a specific department.
- **Query Parameter:** `department: str` (optional, e.g. `IT` or `All`).
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "department": "Department of Information Technology",
    "academicYear": "2026-2027",
    "candidates": [
      {
        "slNo": 1,
        "regNo": "PHD20260011",
        "name": "Charan Raj",
        "phdCategory": "FT",
        "marksA": 16.0,
        "marksB": 24.2,
        "marksC": 39.0,
        "totalMarks": 79.2,
        "rank": "Rank I",
        "categoryClaimed": "GENERAL",
        "categoryAllotted": "OPEN",
        "status": "Select (S)"
      }
    ],
    "totalCount": 1
  }
  ```

#### `POST /api/consolidated-collection/sync` & `POST /api/consolidated/sync`
- **Purpose:** Synchronize and calculate all 12 columns for shortlisted candidates and persist to MongoDB `feci.consolidated_collection`.
- **Response Structure (200 OK):**
  ```json
  {
    "success": true,
    "message": "Consolidated collection successfully synchronized with database.",
    "count": 26
  }
  ```

#### `GET /api/consolidated-collection/records` & `GET /api/consolidated-collection/candidates`
- **Purpose:** Fetch raw documents from `feci.consolidated_collection`.
- **Response Structure (200 OK):** Array of stored consolidated evaluation documents.

#### `GET /api/consolidated-collection/pdf` & `GET /api/consolidated-collection/department/{dept}/pdf`
- **Purpose:** Stream the official Puducherry Technological University Consolidated Evaluation Sheet PDF in landscape format.
- **Query Parameter:** `download: bool` (optional).
- **Response Type:** `application/pdf`.

---

## 7. Database Name, Collections & Field Structures

- **MongoDB Cluster URI Target:** `ptu-phd-cluster.c949gzl.mongodb.net`
- **Active Database Name:** `feci`

### Collection 1: `candidates` (and alias `candidate`)
*Master pool of eligible Ph.D. candidates.*
- `_id`: `ObjectId` — MongoDB document identifier.
- `candidateId`: `String` (Unique Index `candidateId_1`) — Composite key `<applicantId>::<dept_code>` (e.g. `PHD20260011::IT`).
- `applicantId`: `String` — Original applicant registration ID (e.g. `PHD20260011`).
- `name`: `String` — Full name of the candidate.
- `email`: `String` — Candidate contact email.
- `gender`: `String` — Gender (`Male`, `Female`, `Other`).
- `caste`: `String` — Caste category (`GENERAL`, `OBC`, `SC/ST`, `MBC`, `EBC`, `BCM`, etc.).
- `qualification`: `String` — PG degree qualification string (e.g. `M.Tech in Information Technology`).
- `stateCategory`: `String` — Regional claim (`Pondicherry` or `Other State`).
- `academicYear`: `String` — Academic cycle year (e.g. `2026-27`).
- `department`: `String` — UI department name (`IT`, `CSE`, `Civil`, `Mechanical`, etc.).
- `dept_code`: `String` — Canonical department short code (`IT`, `CSE`, `CE`, `ME`, `CHE`, `ECE`, `EEE`, `EIE`, `ENG`).
- `academicDetails`: `Object` — Embedded object holding:
  - `pg_degree`: `String`
  - `pg_branch`: `String`
  - `pg_mark_type`: `String` (`PERCENTAGE` or `CGPA`)
  - `pg_mark_value`: `Float`
  - `pg_score`: `Float`
- `pg_marks_20`: `Float` — Normalized qualifying postgraduate marks out of 20 (Formula: `((PG% - 55)/45)*20`).
- `entranceScore`: `Float` — Normalized entrance test score out of 30.
- `examinationScore150`: `Float` — Raw entrance examination score out of 150.
- `cutoff`: `Float` — Qualifying threshold score.
- `eligibilityStatus`: `String` — `Eligible` or `Not Eligible`.
- `attendance`: `String` — Attendance designation (`Present` or `Absent`).
- `sign`: `String` — Verification signature indicator (`P` or `A`).
- `interviewMarks` / `score50`: `Float` — Converted interview performance score out of 50.
- `meritScore` / `totalMeritScore`: `Float` — Composite score out of 100 (`pg_marks_20 + entranceScore + score50`).
- `rank` / `departmentRank`: `Integer` — Departmental merit rank.
- `shortlistStatus`: `String` — `Shortlisted` or `Not Shortlisted`.
- `updatedAt`: `DateTime` / `String` — ISO timestamp.

### Collection 2: `applications`
*Department-specific application submissions and entrance cutoff status.*
- `_id`: `ObjectId` — MongoDB document identifier.
- `candidateId`: `String` (Unique Index `candidateId_1`) — Composite identifier `<applicantId>::<dept_code>`.
- `applicantId`: `String` — Bare applicant registration ID.
- `applicationId`: `String` — Department application number (e.g. `PHD20260011-IT`).
- `department`: `String` — Department name.
- `dept_code`: `String` — Department short code.
- `category`: `String` — Candidate category.
- `academicYear`: `String` — Cycle year.
- `entranceScore`: `Float` — Converted entrance test score (out of 30).
- `entranceExamScore`: `Float` — Duplicate mirror of entrance test score.
- `cutoff`: `Float` — Qualifying cutoff score.
- `eligibilityStatus`: `String` — `Eligible` or `Not Eligible`.
- `eligibility`: `String` — `ELIGIBLE` or `NOT ELIGIBLE`.
- `updatedAt`: `DateTime` / `String` — ISO timestamp.

### Collection 3: `certificate_verifications`
*17-point statutory certificate physical document audit and scrutiny.*
- `_id`: `ObjectId` — Document primary key.
- `candidateId`: `String` (Index) — Composite candidate identifier.
- `applicantId`: `String` — Applicant registration ID.
- `department`: `String` — Department name.
- `dept_code`: `String` — Department code.
- `sign`: `String` — Signature flag (`P` / `A`).
- `remarks`: `String` — Document verification remarks.
- `overallStatus`: `String` — `Verified`, `Pending`, or `Disqualified`.
- `verifiedCount`: `Integer` — Number of verified documents (out of 17).
- `totalEntries`: `Integer` — Constant `17`.
- `statuses`: `Object` — Key-value dictionary of 17 verification items:
  - `BIRTH_OR_HS_CERTIFICATE`: `Verified` / `Pending`
  - `HSC_MARK_SHEET`: `Verified`
  - `UG_DEGREE_CERTIFICATE`: `Verified`
  - `PG_DEGREE_CERTIFICATE`: `Verified`
  - `CONSOLIDATED_MARK_SHEET`: `Verified`
  - `TRANSFER_CERTIFICATE`: `Verified`
  - `COMMUNITY_CERTIFICATE`: `Verified`
  - `RESEARCH_PROPOSAL`: `Verified`
  - `RESEARCH_PUBLICATIONS`: `Verified`
  - `EXPERIENCE_CERTIFICATE`: `Verified`
  - `NOC_FROM_EMPLOYER`: `Verified`
  - `MIGRATION_CERTIFICATE`: `Verified`
  - `PHYSICAL_FITNESS_CERTIFICATE`: `Verified`
  - `PASSPORT_PHOTOS`: `Verified`
  - `AADHAR_OR_PHOTO_ID`: `Verified`
  - `FEE_PAYMENT_RECEIPT`: `Verified`
  - `HALL_TICKET`: `Verified`
- `isLocked`: `Boolean` — Scrutiny audit lock flag.
- `notes`: `String` — Additional statutory notes.
- `updatedAt`: `DateTime` / `String` — ISO timestamp.

### Collection 4: `interview_evaluations`
*6-panel member interview rubric assessments, average calculation, and converted marks.*
- `_id`: `ObjectId` — Document primary key.
- `candidateId`: `String` (Unique Index `candidateId_1`) — Candidate composite identifier.
- `applicantId`: `String` — Applicant registration ID.
- `department`: `String` — Department name.
- `dept_code`: `String` — Department code.
- `interviewStatus`: `String` — `Completed`, `Pending`, or `Disqualified`.
- `interviewMarks`: `Float` — Final normalized interview marks (out of 50).
- `score50`: `Float` — Normalized interview marks out of 50 (`average * (50/100)`).
- `maxInterviewMarks`: `Float` — Fixed `50.0`.
- `pm1_total`: `Float` — Score awarded by QE Internal Expert 1 (out of 100).
- `pm2_total`: `Float` — Score awarded by QE Internal Expert 2 (out of 100).
- `research_director_total`: `Float` — Score awarded by QE External Expert 1 (out of 100).
- `associate_dean_total`: `Float` — Score awarded by QE External Expert 2 (out of 100).
- `hod_total`: `Float` — Score awarded by Head of Department (out of 100).
- `director_total`: `Float` — Score awarded by Research Director (out of 100).
- `combined`: `Float` — Sum of all completed panel marks (out of 600).
- `average`: `Float` — Arithmetic mean of panel marks (`combined / completedCount`).
- `completedCount`: `Integer` — Total completed panel sheets (maximum 6).
- `allCompleted`: `Boolean` — Flag whether all 6 members have submitted.
- `remarks`: `String` — Consensus notes from interview panel.
- `sheets`: `Object` — Sub-dictionaries for each panel member (`pm1`, `pm2`, `researchDirector`, `associateDean`, `hod`, `director`) containing:
  - `crit1`: `Float` — Research aptitude / presentation (out of 25).
  - `crit2`: `Float` — Subject domain knowledge (out of 25).
  - `crit3`: `Float` — Research methodology & publications (out of 25).
  - `crit4`: `Float` — Proposed Ph.D. topic defense (out of 25).
  - `total`: `Float` — Sum of criteria (out of 100).
  - `remarks`: `String` — Member remarks.
- `updatedAt`: `DateTime` / `String` — ISO timestamp.

### Collection 5: `merit_rankings`
*Rank order calculations and quota allocation.*
- `_id`: `ObjectId` — Primary key.
- `candidateId`: `String` (Index) — Composite candidate identifier.
- `applicantId`: `String` — Applicant registration ID.
- `department`: `String` — Department name.
- `dept_code`: `String` — Department code.
- `entranceScore`: `Float` — Component B (out of 30).
- `interviewMarks`: `Float` — Component C (out of 50).
- `meritScore` / `totalMeritScore`: `Float` — Composite score (A + B + C out of 100).
- `rank`: `Integer` — Overall institutional merit rank.
- `departmentRank`: `Integer` — Rank within department.
- `categoryRank`: `Integer` — Rank within caste category.
- `stateRank`: `Integer` — Rank within state quota.
- `categoryAllotted`: `String` — Allotted quota seat (`OPEN`, `OBC`, `SC`, etc.).
- `shortlistStatus`: `String` — `Shortlisted` or `Not Shortlisted`.
- `shortlistingCompleted`: `Boolean` — Finalization flag.
- `updatedAt`: `DateTime` / `String` — ISO timestamp.

### Collection 6: `shortlisted_candidates`
*Final shortlisted candidate roster for admission and call letter generation.*
- `_id`: `ObjectId` — Document primary key.
- `candidateId`: `String` (Index) — Composite candidate identifier.
- `applicantId`: `String` — Applicant ID.
- `regNo`: `String` — University registration number.
- `name`: `String` — Candidate name.
- `phdCategory`: `String` — `FT` (Full-Time) or `PT(E)` / `PT(Int.)` (Part-Time).
- `department`: `String` — Department name.
- `dept_code`: `String` — Department short code.
- `departmentRank`: `Integer` — Numerical department rank.
- `rank`: `Integer` — Overall rank.
- `marksA`: `Float` — PG Marks (20 Marks).
- `marksB`: `Float` — Entrance Test (30 Marks).
- `marksC`: `Float` — Interview Performance (50 Marks).
- `totalMarks` / `totalMeritScore`: `Float` — Total marks (out of 100).
- `categoryClaimed`: `String` — Caste category claimed by applicant.
- `categoryAllotted`: `String` — Quota seat allocated.
- `status`: `String` — Selection status string (`Select (S)`, `Waitlist (W)`, `Not Selected (N)`).
- `statusCode`: `String` — `S`, `W`, or `N`.
- `updatedAt`: `DateTime` / `String` — ISO timestamp.

### Collection 7: `consolidated_collection`
*Authoritative store for the 12-column consolidated evaluation sheet.*
- `_id`: `ObjectId` — Document primary key.
- `slNo`: `Integer` — Auto-generated serial number within the department.
- `regNo`: `String` — Candidate registration number.
- `candidateId`: `String` (Unique Index `candidateId_1`) — Candidate composite key.
- `applicantId`: `String` — Applicant registration ID.
- `name`: `String` — Candidate full name.
- `phdCategory`: `String` — Ph.D. study category (`FT`, `PT(E)`, `PT(Int.)`).
- `department`: `String` — UI department name.
- `departmentName`: `String` — Full official university department title.
- `dept_code`: `String` — Canonical department short code.
- `marksA`: `Float` — Marks in Qualifying PG Degree (20 Marks).
- `marksB`: `Float` — Entrance Test Marks (30 Marks).
- `marksC`: `Float` — Interview Performance (50 Marks).
- `totalMarks`: `Float` — Total Marks (`A + B + C` out of 100).
- `rank`: `String` — Roman numeral rank designation (`Rank I`, `Rank II`, `Rank III`, etc.).
- `rankNum`: `Integer` — Numeric rank integer (1, 2, 3...).
- `categoryClaimed`: `String` — Caste/Community claimed by candidate.
- `categoryAllotted`: `String` — Category seat allotted.
- `status`: `String` — Status label (`Select (S)`, `Waitlist (W)`, `Not Selected (N)`).
- `statusCode`: `String` — Single-character status code (`S`, `W`, `N`).
- `score50`: `Float` — Mirror of interview score out of 50.
- `sheets`: `Object` — Full 6-panel rubric evaluation breakdown.
- `createdAt`: `DateTime` — Record creation timestamp.
- `updatedAt`: `DateTime` — Record last updated timestamp.

### Collection 8: `process_status`
*System state tracker for background sync and stage progression.*
- `_id`: `String` — Pipeline stage key (e.g. `merit_shortlisting`).
- `isCompleted`: `Boolean` — Flag whether stage is complete.
- `totalCandidates`: `Integer` — Total candidates processed.
- `eligibleCount`: `Integer` — Count of eligible candidates.
- `ineligibleCount`: `Integer` — Count of ineligible candidates.
- `certApprovedCount`: `Integer` — Count of certificate-approved candidates.
- `interviewCompletedCount`: `Integer` — Count of interview-evaluated candidates.
- `shortlistedCount`: `Integer` — Count of shortlisted candidates.
- `completedAt`: `DateTime` — Timestamp of completion.
- `updatedAt`: `String` — ISO timestamp.

### Collection 9: `cleared_exam_can_dept`
*Synced entrance test records from poe_rp_db.*
- `_id`: `ObjectId` — Primary key.
- `app_id` / `applicantId`: `String` — Applicant registration ID.
- `name`: `String` — Candidate name.
- `dept_code`: `String` — Department short code.
- `department`: `String` — Department UI name.
- `exam_score`: `Float` — Entrance examination score out of 30.
- `examinationScore150`: `Integer` — Raw entrance test score out of 150.
- `isCleared`: `Boolean` — Fixed `true`.
- `resultStatus`: `String` — Fixed `CLEARED`.
- `pg_marks_20`: `Float` — PG marks out of 20.
- `attendance`: `String` — `Present`.
- `eligibilityStatus`: `String` — `Eligible`.
- `updatedAt`: `DateTime` — ISO timestamp.

---

## 8. Required Dependencies

### 8.1 Backend Dependencies (`backend_python/requirements.txt`)
- `fastapi>=0.110.0` — High-performance async web framework.
- `uvicorn[standard]>=0.28.0` — Production ASGI web server with uvloop & httptools.
- `pymongo[srv]>=4.6.0` — MongoDB driver with DNS SRV resolver support.
- `python-dotenv>=1.0.0` — Environment variable loader from `.env`.
- `pydantic>=2.6.0` — Data validation and schema parsing.
- `sse-starlette>=2.0.0` — Server-Sent Events implementation for FastAPI.
- `httpx>=0.27.0` — Async HTTP client for external service calls.
- `xhtml2pdf>=0.2.11` — HTML to PDF generation engine.
- `reportlab>=4.0.0` — Programmatic vector graphics and PDF canvas engine.

### 8.2 Frontend Dependencies (`frontend/package.json`)
- **Runtime Dependencies:**
  - `react`: `^18.2.0` — Core React library.
  - `react-dom`: `^18.2.0` — React DOM renderer.
  - `react-router-dom`: `^6.18.0` — Client-side SPA routing.
  - `axios`: `^1.5.1` — HTTP request client.
  - `lucide-react`: `^1.52.0` — UI icons library.
  - `recharts`: `^3.10.1` — Composable charting components.
- **Development Dependencies:**
  - `vite`: `^5.4.21` — Next-generation frontend tooling and bundler.
  - `@vitejs/plugin-react`: `^4.7.0` — Babel/Fast Refresh React plugin for Vite.

---

## 9. Environment Variable Names

The following environment variables are read by the system (configured in `FECI/.env` or system environment):

| Variable Name | Description | Used By |
| :--- | :--- | :--- |
| `MONGODB_URI` | MongoDB Atlas cluster connection string | `database.py`, `offline_db.py` |
| `PORT` | HTTP server port for FastAPI backend (default: `5000`) | `main.py` |
| `SMTP_HOST` | Hostname of SMTP mail server (e.g. `smtp.gmail.com`) | `email_service.py` |
| `SMTP_PORT` | Port for SMTP mail server (e.g. `587`) | `email_service.py` |
| `SMTP_USER` | Username / email address for SMTP authentication | `email_service.py` |
| `SMTP_PASSWORD` | Password / app password for SMTP authentication | `email_service.py` |
| `SENDER_NAME` | Institutional sender display name for call letters | `email_service.py` |
| `ADMIN_EMAIL` | Administrative email receiving schedule digests | `email_service.py` |

> *Note: Actual secret credentials and passwords must never be committed to source control.*

---

## 10. Commands to Install Dependencies and Run the Project

### 10.1 Backend Setup & Execution

1. **Navigate to the backend directory:**
   ```powershell
   cd FECI\backend_python
   ```
2. **Install Python dependencies:**
   ```powershell
   pip install -r requirements.txt
   ```
3. **Run the backend development server:**
   ```powershell
   python -m uvicorn main:app --host 0.0.0.0 --port 5000 --reload
   ```
   *Alternatively, run the root batch script:*
   ```powershell
   .\start-backend.bat
   ```
   The backend API will be available at `http://localhost:5000` with Swagger docs at `http://localhost:5000/docs`.

### 10.2 Frontend Setup & Execution

1. **Navigate to the frontend directory:**
   ```powershell
   cd FECI\frontend
   ```
2. **Install Node.js packages:**
   ```powershell
   npm install
   ```
3. **Start the Vite development server:**
   ```powershell
   npm run dev
   ```
   *Alternatively, run the root batch script:*
   ```powershell
   .\start-frontend.bat
   ```
   The frontend application will be available at `http://localhost:5173`.

### 10.3 Building for Production

1. **Build frontend assets:**
   ```powershell
   cd FECI\frontend
   npm run build
   ```
   Production artifacts are generated in `FECI/frontend/dist`.

