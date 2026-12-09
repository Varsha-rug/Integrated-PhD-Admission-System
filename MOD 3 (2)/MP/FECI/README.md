# FECI — Filtered Eligible Candidates for Interview
### Comprehensive Technical Documentation & System Reference Guide
**Institution:** Puducherry Technological University (PTU)  
**System Name:** FECI (Filtered Eligible Candidates for Interview) & PhD Admission Management System  
**Target Audience:** Final-Year B.Tech Information Technology / Computer Science Technical Interview Preparation  

---

## 1. Project Overview

### 1.1 Project Title and Purpose
**FECI** stands for **Filtered Eligible Candidates for Interview**. It is an enterprise-grade academic admissions workflow platform engineered to automate, standardize, and govern the post-entrance PhD selection procedure at Puducherry Technological University (PTU). 

The platform bridges raw applicant intake data and final academic merit rankings by providing automated entrance cutoff calculation, a 17-point certificate verification workflow with tamper-proof audit locks, a 4-evaluator internal interview consensus scoring engine, automated multi-tier tie-breaking merit compilation, and real-time dispatch of official university call and selection letters with system-generated PDFs.

### 1.2 Problem Statement
Prior to FECI, academic institutions and university admissions cells handled PhD admissions using disparate spreadsheets, manual paper-based document checking, and fragmented email distribution. This manual pipeline suffers from significant vulnerabilities:
1. **Human Error in Cutoff Calculations:** Each academic department has variable entrance exam performance; computing dynamic cutoffs ($50\%$ of the highest departmental score) manually invites computation and transcription errors.
2. **Audit Failures in Certificate Verification:** Verification of 17 mandatory statutory documents (degree certificates, community certificates, nativity/residence proofs, NOCs) across hundreds of candidates lacked tamper resistance, allowing unverified candidates to slip into interview panels.
3. **Subjective Scoring & Interview Discrepancies:** Multiple interview committee members (Project Members, Research Director, Associate Dean) evaluate candidates across multiple criteria. Aggregating, averaging, and scaling these scores to a $50\%$ interview weight manually is error-prone and lacks consensus verification.
4. **Tie-Breaking Complexities:** Equal composite scores frequently occur. Resolving ties without an immutable, programmatic hierarchy leads to administrative disputes.
5. **Slow Communication:** Manually printing, scanning, and emailing individual candidate call letters and HOD rosters causes administrative delays.

### 1.3 Objectives
- **Automated Eligibility Engine:** Compute departmental cutoffs dynamically ($\text{Cutoff} = \frac{\text{Highest Entrance Score}}{2.0}$) and instantly classify candidates as `Eligible` or `Not Eligible`.
- **Statutory Document Verification:** Provide an in-person, 17-point digital verification checklist with granular status flags (`Verified`, `Rejected`, `Not Applicable`, `Pending`) and an immutable tamper-proof lock (`isLocked = True`).
- **Committee-Based Consensus Scoring:** Enable 4 distinct evaluators (PM1, PM2, Research Director, Associate Dean) to evaluate candidates across 4 distinct criteria (25 marks each), computing a 100-mark member score, a 400-mark combined score, an average score, and a synchronized 50% interview weightage.
- **Strict Attendance Gating:** Exclude candidates marked Absent (`sign = 'A'`) from interview evaluation, merit ranking, and letter generation.
- **Formulaic Merit Ranking & 4-Tier Tie-Breaking:** Compile final merit scores using a weighted composite formula ($70\%$ Entrance Exam $+ 30\%$ Interview Marks) and resolve ranking ties through a deterministic 4-stage hierarchy.
- **Automated Official Letters & PDFs:** Automatically render official PTU letterhead call letters into PDF using `xhtml2pdf` and dispatch them via SMTP to candidates and Department Heads.

### 1.4 Target Users
1. **Admissions Cell Officers & Administrators:** Oversee entrance exam cutoffs, trigger synchronization from source databases, and monitor candidate progression.
2. **Document Verification Scrutiny Officers:** Inspect physical certificates, verify 17 statutory items, record remarks, and seal the verification record.
3. **Interview Committee Members:** 
   - Project Member 1 (PM1)
   - Project Member 2 (PM2)
   - Research Director
   - Associate Dean
4. **Heads of Departments (HODs):** Receive departmental candidate rosters, track attendance, and coordinate interview panels.
5. **Candidates / Applicants:** Receive official interview call letters and final merit notifications.

### 1.5 Key Features and Functionalities
- **Dual-Database Architecture:** Segregates raw applicant registration records (`phd_admission_system`) from operational evaluation and scoring records (`feci`).
- **Composite Key Identity Mapping:** Handles multi-department applications seamlessly using `<applicantId>::<deptCode>` composite primary keys while preserving human-readable applicant IDs.
- **Real-Time Data Streaming:** Server-Sent Events (SSE) and MongoDB Change Streams push live candidate updates across connected scrutiny officers and interviewers without manual browser refreshing.
- **Dynamic Cutoff Engine:** Automatically detects the highest score per department and computes the half-mark cutoff threshold.
- **17-Item Document Scrutiny Checklist:** Verifies educational qualifications, birth certificates, community/residence proofs, and research proposals.
- **Consensus Internal Evaluation Grid:** Standardizes candidate assessment across Competence of Marks, Depth of Understanding, Inquisitiveness Q&A, and Viva Defense.
- **PTU Letterhead PDF Engine:** Embeds university crests, signatures, reporting times, and document checklists into downloadable and emailable PDFs.

### 1.6 Real-World Applications
While built specifically for Puducherry Technological University's PhD admissions, the underlying architecture applies directly to:
- State and Central University postgraduate/doctoral admissions.
- Public Service Commission recruitment screening and viva voce consensus scoring.
- Multi-evaluator corporate recruitment drives requiring multi-stage document audits and committee interviews.

---

## 2. System Architecture

### 2.1 Overall System Architecture
FECI is built upon a decoupled client-server architecture:
- **Frontend Layer:** Single Page Application (SPA) developed in React 18 with Vite, styled with custom CSS and Lucide React icons, employing React Router DOM v6 for client-side navigation.
- **Backend Layer:** High-performance asynchronous REST API built with Python FastAPI and Uvicorn ASGI server, structured with modular routers, Pydantic data schemas, and domain-driven service layers.
- **Database Layer:** Cloud-hosted MongoDB Atlas dual-database design. `phd_admission_system` acts as the read-only upstream source of truth for raw applications, while `feci` serves as the mutable transactional database for admissions processing, scoring, and locks.
- **Event & Messaging Infrastructure:** MongoDB Change Streams (`watch()`) piped through a Python daemon thread into an `asyncio.Queue`, exposed to the frontend via Server-Sent Events (SSE).
- **Document & Notification Engine:** Headless HTML-to-PDF compilation via `xhtml2pdf` and automated MIME email delivery via Python standard `smtplib`.

### 2.2 System Architecture Diagram
```mermaid
flowchart TD
    subgraph Client["Frontend Client (React 18 + Vite)"]
        UI_CL["Candidates List (/candidates)"]
        UI_ER["Eligibility Results (/eligibility)"]
        UI_CV["Certificate Verification (/certificate-verification)"]
        UI_IC["Interview Conduction (/interviews)"]
        UI_SC["Shortlisted Candidates (/rankings)"]
        API_LAYER["Axios API Client (api.js)"]
        SSE_CLIENT["EventSource SSE Hook (useCandidateStream.js)"]
    end

    subgraph Server["FastAPI Backend Server (Port 5000)"]
        CORS["CORS Middleware"]
        ROUTERS["FastAPI API Routers (/api/*)"]
        
        subgraph Services["Domain Services Layer"]
            SYNC_SVC["Sync Service (sync_service.py)"]
            PROC_SVC["Processing Service (processing_service.py)"]
            INT_SVC["Interview Service (interview_service.py)"]
            MERIT_SVC["Merit Service (merit_service.py)"]
            EMAIL_SVC["Email & PDF Service (email_service.py)"]
            STREAM_SVC["SSE Broadcast Service (stream_service.py)"]
        end
    end

    subgraph DataTier["Database Tier (MongoDB Atlas Cluster)"]
        SOURCE_DB[("phd_admission_system (Source DB)")]
        subgraph Collections_Source["Source Collections"]
            COLL_APPS["applicants"]
            COLL_APPL["applications"]
        end
        
        FECI_DB[("feci (Operational Processing DB)")]
        subgraph Collections_FECI["Operational Collections"]
            COLL_CAND["candidates / candidate"]
            COLL_STATUS["process_status"]
            COLL_HOD["hod_contacts"]
        end
        
        CHANGE_STREAM["MongoDB Change Streams"]
    end

    subgraph External["External Services"]
        SMTP_SERVER["University SMTP Mail Gateway"]
        PDF_ENGINE["xhtml2pdf Engine"]
    end

    %% Client to Server
    UI_CL & UI_ER & UI_CV & UI_IC & UI_SC --> API_LAYER
    API_LAYER -->|HTTP REST Requests| CORS
    CORS --> ROUTERS
    ROUTERS --> Services
    
    %% Realtime SSE
    STREAM_SVC -->|text/event-stream| SSE_CLIENT
    SSE_CLIENT --> UI_CV & UI_IC & UI_SC

    %% Services to DB
    SYNC_SVC -->|Read Raw Intake| SOURCE_DB
    SYNC_SVC -->|Upsert Candidates| FECI_DB
    PROC_SVC & INT_SVC & MERIT_SVC -->|CRUD Operations| FECI_DB
    
    %% Change Streams
    COLL_CAND -.->|Oplog Events| CHANGE_STREAM
    CHANGE_STREAM -->|Background Daemon| SYNC_SVC
    SYNC_SVC --> STREAM_SVC

    %% Outbound
    EMAIL_SVC --> PDF_ENGINE
    PDF_ENGINE --> EMAIL_SVC
    EMAIL_SVC -->|MIME Emails with PDF Attachment| SMTP_SERVER
```

### 2.3 Component Responsibilities and Interactions
1. **Frontend SPA (`frontend/src`):**
   - Renders responsive UI views for each admissions stage.
   - Manages local UI state (tabs, search filters, modal dialogs, unsaved changes).
   - Polls or listens to SSE endpoints for multi-user state synchronization.
   - Enforces UI validation (e.g., criteria marks restricted to $0 - 25$, preventing evaluation of absent candidates).
2. **Backend API (`backend_python`):**
   - Exposes RESTful endpoints conforming to standard HTTP verbs.
   - Validates inbound payloads via Pydantic v2 data models.
   - Encapsulates complex academic business logic within dedicated service modules.
   - Implements thread-safe database connections and background synchronization workers.
3. **Database Systems (`MongoDB Atlas`):**
   - **`phd_admission_system`:** Upstream institutional database storing student registration profiles and application records.
   - **`feci`:** Downstream transactional database containing denormalized `candidates` records with verification checklists, evaluator sheets, marks, and ranking data.

---

## 3. Technology Stack

| Technology / Tool | Version | Purpose in Project | Where and How Used |
| :--- | :--- | :--- | :--- |
| **Python** | `3.12.6` | Primary Backend Runtime | Powers all backend services, mathematical scoring, background synchronization threads, and PDF rendering. |
| **FastAPI** | `>= 0.110.0` | Asynchronous Web Framework | Exposes high-performance REST APIs across routes (`/api/candidates`, `/api/interviews`, etc.) with automatic OpenAPI/Swagger documentation. |
| **Uvicorn** | `>= 0.28.0` | ASGI Web Server | Serves the FastAPI application on `0.0.0.0:5000` with standard ASGI worker support. |
| **PyMongo** | `>= 4.6.0` | MongoDB Database Driver | Establishes connections to MongoDB Atlas cluster with connection pooling, replica set timeouts, and bulk write operations (`UpdateOne`). |
| **Pydantic** | `>= 2.6.0` | Data Validation & Modeling | Defines strict validation schemas (`schemas.py`) for candidate creation, interview marks, certificate statuses, and evaluation submissions. |
| **xhtml2pdf** | `>= 0.2.11` | Headless PDF Generation | Converts dynamic HTML templates with PTU letterheads and styling into compliant binary PDF documents for call letters. |
| **sse-starlette** | `>= 2.0.0` | Server-Sent Events Library | Powers real-time streaming endpoint `/api/candidates/stream` using asynchronous generators and queues. |
| **python-dotenv** | `>= 1.0.0` | Environment Configuration | Loads secure configurations (`MONGODB_URI`, SMTP credentials) from root `.env` files into OS environment. |
| **Node.js** | `v24.13.0` | Frontend Execution Environment | Host runtime for frontend development dependencies, package management, and Vite build pipelines. |
| **React** | `18.2.0` | Frontend UI Library | Powers declarative component hierarchy, reactive UI state hooks (`useState`, `useEffect`, `useMemo`), and DOM reconciliation. |
| **Vite** | `5.4.21` | Frontend Build Tool & Dev Server | Provides Hot Module Replacement (HMR) during local development and builds optimized production bundles. |
| **React Router DOM** | `6.18.0` | Client-Side Routing | Manages seamless SPA routing across `/candidates`, `/eligibility`, `/certificate-verification`, `/interviews`, and `/rankings`. |
| **Axios** | `1.5.1` | HTTP Client | Executes asynchronous promise-based REST API calls from frontend services (`services/api.js`) to backend endpoints. |
| **Lucide React** | `1.52.0` | UI Iconography | Delivers consistent SVG iconography across sidebars, status pills, action buttons, and modal dialogs. |
| **Recharts** | `3.10.1` | Data Visualization | Renders analytical charts and performance distributions across candidate datasets. |
| **MongoDB Atlas** | `v7.0+ (Cloud)` | NoSQL Document Database | Houses dual-database schema (`phd_admission_system` and `feci`) with multi-document atomicity and change streams. |

---

## 4. Core Concepts and Implementation

### 4.1 Dynamic Cutoff Calculation
In academic doctoral admissions, entrance exam difficulty varies widely across departments. Rather than enforcing a rigid universal pass mark, FECI implements a departmental dynamic cutoff policy:

$$\text{Highest Entrance Score} = \max_{c \in \text{Candidates}_{\text{dept}}} (\text{entranceScore}(c))$$

$$\text{Cutoff Threshold} = \frac{\text{Highest Entrance Score}}{2.0}$$

A candidate is flagged as `Eligible` if and only if:
$$\text{Candidate Entrance Score} > \text{Cutoff Threshold}$$

Implemented in [`services/processing_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/processing_service.py#L55-L66):
```python
highest_score = max(scores) if scores else 0.0
cutoff = highest_score / 2.0  # Formula: Highest Mark / 2

for c in dept_candidates:
    score = _parse_score(c)
    # Candidate is eligible ONLY if entrance exam mark > (Highest Mark / 2)
    if score is not None and highest_score > 0 and score > (highest_score / 2.0):
        eligible.append(c)
    else:
        not_eligible.append(c)
```

### 4.2 Statutory 17-Point Certificate Verification
To maintain institutional compliance, candidates physically present 17 statutory original certificates to scrutiny officers. Each document entry holds an individual status:
- `Verified`: Document physically inspected and confirmed authentic.
- `Rejected`: Document deficient, fraudulent, or invalid.
- `Not Applicable`: Document not required for this candidate category (e.g., PwD certificate for non-PwD candidate).
- `Pending`: Awaiting inspection.

**Gatekeeper Logic:** A candidate is deemed **Fully Verified** if:
1. No certificate is marked `Rejected` (`rejected_count == 0`), AND
2. Either `verified_count == 17` OR `(verified_count + na_count) == 17` with at least one verified document.

**Tamper-Proof Lock:**
Once verified, the record is locked (`isLocked: True`). Any subsequent attempt to edit certificate statuses without administrative unlocking is rejected by the backend with an HTTP 400 error.

### 4.3 4-Evaluator Consensus & Interview Marks Synchronization
The interview committee comprises four authorities:
1. **PM1** (Project Member 1)
2. **PM2** (Project Member 2)
3. **Research Director**
4. **Associate Dean**

Each evaluator grades the candidate independently across four 25-mark rubric criteria:
- **Criterion 1: Competence of Marks** (Max 25)
- **Criterion 2: Depth of Understanding** (Max 25)
- **Criterion 3: Inquisitiveness Q & A** (Max 25)
- **Criterion 4: Questions & Answers / Viva Defense** (Max 25)

**The Mathematical Consensus Formula:**
$$\text{Evaluator Total} = \text{Crit}_1 + \text{Crit}_2 + \text{Crit}_3 + \text{Crit}_4 \quad (\text{Max 100})$$

$$\text{Combined Score} = \text{Total}_{\text{PM1}} + \text{Total}_{\text{PM2}} + \text{Total}_{\text{RD}} + \text{Total}_{\text{AD}} \quad (\text{Max 400})$$

$$\text{Average Score} = \frac{\text{Combined Score}}{4.0} \quad (\text{Max 100})$$

$$\text{Interview Marks (50% Weightage)} = \text{Average Score} \times 0.5 \quad (\text{Max 50})$$

Implemented in [`services/interview_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/interview_service.py#L442-L453):
```python
total = round(sum(m for m in [pm1_total or 0, pm2_total or 0, rd_total or 0, ad_total or 0]), 2)
average = round(total / 4.0, 2)
score50 = round(average * 0.5, 2)

# Automatically synchronize with operational candidate record
update_fields["interviewMarks"] = score50
update_fields["maxInterviewMarks"] = 50.0
update_fields["interviewStatus"] = "Completed"
```

### 4.4 Attendance Gating (Absence Lockout)
During interview attendance recording, candidate presence is marked as:
- `P` (Present)
- `A` (Absent)

**Strict Integrity Gate:** If a candidate is marked `A`:
1. They are immediately excluded from internal evaluation scoring grids.
2. The backend rejects any attempt to submit marks for them with an exception:  
   `"Candidate is marked Absent (A) and cannot participate in interview or proceed to further admission process."`
3. They are excluded from merit rankings and interview call letter dispatches.

### 4.5 Composite Merit Ranking & 4-Tier Tie-Breaking Algorithm
Final selection is determined by a standardized composite formula combining entrance examination merit and interview performance:

$$\text{Merit Score} = \left(\frac{\text{Entrance Score}}{100.0} \times 70\right) + \left(\frac{\text{Interview Marks}}{50.0} \times 30\right) \quad (\text{Max 100})$$

When two or more candidates achieve identical merit scores, FECI executes a deterministic 4-tier tie-breaking hierarchy implemented in [`services/merit_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/merit_service.py#L141-L149):

| Tier | Attribute Evaluated | Sort Direction | Justification |
| :---: | :--- | :---: | :--- |
| **Tier 1** | Total Merit Score | Descending | Higher composite academic score takes top priority. |
| **Tier 2** | Entrance Exam Score | Descending | Written entrance exam tests foundational domain depth across all candidates under identical examination conditions. |
| **Tier 3** | Interview Marks | Descending | Committee evaluation performance acts as the third differentiator. |
| **Tier 4** | Application ID | Ascending | Lexicographical submission order (`PHD20260001` before `PHD20260002`) provides an unambiguous, immutable final tie-breaker. |

```python
def sort_key(cand):
    return (
        -float(cand.get("meritScore") or 0),
        -float(cand.get("entranceExamScore") or 0),
        -float(cand.get("interviewMarks") or 0),
        str(cand.get("applicationId") or cand.get("candidateId")),
    )

sorted_dept = sorted(dept_candidates, key=sort_key)
```

### 4.6 Dual-Database Separation & Composite Candidate ID
A candidate may apply to multiple departments (e.g., Computer Science and Information Technology) under a single institutional registration ID. 
- In `phd_admission_system`: The candidate has a single applicant profile (`applicant_id = "PHD20260043"`).
- In `feci`: FECI creates distinct candidate records using a composite primary key:
  $$\text{candidateId} = \text{applicantId} + \text{"::"} + \text{deptCode}$$
  *(e.g., `PHD20260043::CSE` and `PHD20260043::IT`)*.
This guarantees that evaluation marks, certificate validations, and rankings in one department never conflict with or overwrite those in another.

---

## 5. Complete Application Workflow

### 5.1 End-to-End Application Workflow Flowchart
```mermaid
flowchart TD
    START([System Startup]) --> SYNC[Sync Service pulls raw applicants from phd_admission_system]
    SYNC --> FAN_OUT[Fan out applications into feci DB with composite IDs]
    FAN_OUT --> CUTOFF_EXEC[Admissions Officer triggers Entrance Processing]
    
    subgraph Stage1["Stage 1: Eligibility Screening"]
        CUTOFF_EXEC --> CALC_CUTOFF[Compute Dept Highest Mark and Cutoff = Highest / 2]
        CALC_CUTOFF --> ELIG_CHECK{Score > Cutoff?}
        ELIG_CHECK -->|No| NOT_ELIG[Marked Not Eligible / Screened Out]
        ELIG_CHECK -->|Yes| ELIG[Marked Eligible & Selected for Interview]
    end

    subgraph Stage2["Stage 2: Document Scrutiny"]
        ELIG --> SCRUTINY[Candidate arrives for in-person Verification]
        SCRUTINY --> VERIFY_17[Officer checks 17 Statutory Documents]
        VERIFY_17 --> REJ_CHECK{Any Certificate Rejected?}
        REJ_CHECK -->|Yes| DOC_FAIL[Status: Rejected - Cannot proceed]
        REJ_CHECK -->|No| COMPLETE_CHECK{All 17 Verified or NA?}
        COMPLETE_CHECK -->|No| DOC_PEND[Status: Incomplete / Pending]
        COMPLETE_CHECK -->|Yes| DOC_PASS[Status: Fully Verified & Locked]
    end

    subgraph Stage3["Stage 3: Interview Conduction"]
        DOC_PASS --> ATTENDANCE[Attendance Desk checks candidate in]
        ATTENDANCE --> ATT_CHECK{Candidate Present?}
        ATT_CHECK -->|Marked Absent 'A'| ABSENT_LOCK[Barred from Interview Scoring]
        ATT_CHECK -->|Marked Present 'P'| PANEL_EVAL[Candidate appears before Committee]
        
        PANEL_EVAL --> EVAL_PM1[PM1 evaluates 4 criteria - Max 100]
        PANEL_EVAL --> EVAL_PM2[PM2 evaluates 4 criteria - Max 100]
        PANEL_EVAL --> EVAL_RD[Research Director evaluates 4 criteria - Max 100]
        PANEL_EVAL --> EVAL_AD[Associate Dean evaluates 4 criteria - Max 100]
        
        EVAL_PM1 & EVAL_PM2 & EVAL_RD & EVAL_AD --> CONSENSUS[Consensus Sheet Aggregation]
        CONSENSUS --> COMPUTE_AVG[Average = Sum of 4 Evaluators / 4]
        COMPUTE_AVG --> SYNC_50[Interview Marks = Average * 0.5 - Max 50]
    end

    subgraph Stage4["Stage 4: Merit Ranking & Selection"]
        SYNC_50 --> MERIT_CALC[Merit Score = 70% Entrance + 30% Interview]
        MERIT_CALC --> TIE_BREAK[Apply 4-Tier Tie-Breaking Algorithm]
        TIE_BREAK --> QUOTA_ALLOC{Rank Position in Department}
        QUOTA_ALLOC -->|Rank 1 to 3| SHORTLISTED[Status: Shortlisted]
        QUOTA_ALLOC -->|Rank 4 to 5| WAITLISTED[Status: Waiting List]
        QUOTA_ALLOC -->|Rank > 5| NOT_SHORTLISTED[Status: Not Shortlisted]
    end

    subgraph Stage5["Stage 5: Notification & Letters"]
        SHORTLISTED & WAITLISTED --> PDF_GEN[Generate Official PTU Letterhead PDF via xhtml2pdf]
        PDF_GEN --> DISPATCH[Dispatch Email with PDF attachment via SMTP]
        DISPATCH --> HOD_ROSTER[Send Consolidated Department Candidate List to HOD]
    end

    NOT_ELIG & DOC_FAIL & ABSENT_LOCK --> ARCHIVE([Audit Record Preserved in DB])
    HOD_ROSTER --> FINISH([Admissions Round Finalized])
```

### 5.2 Step-by-Step Execution Journey
1. **Ingestion & Data Fan-Out (`sync_service.py`):** On startup, a background daemon queries `phd_admission_system`. Raw applicants are normalized and inserted into `feci.candidates`. Any candidate applying to multiple departments receives distinct records with composite IDs.
2. **Dynamic Cutoff Execution (`processing_service.py`):** The admissions officer clicks "Process Candidates" on `/eligibility`. The system determines the maximum score per department, calculates half-mark cutoffs, and sets `eligibilityStatus: "Eligible"` or `"Not Eligible"`.
3. **Physical Certificate Verification (`CertificateVerification.jsx`):** Scrutiny officers navigate to `/certificate-verification`. Candidates present original documents. The officer toggles checkboxes across the 17 items. When complete, the record is locked (`isLocked: True`). Only fully verified candidates unlock downstream interview eligibility.
4. **Attendance Recording (`InterviewConduction.jsx`):** On the day of the viva, the admissions desk opens the Attendance list and marks candidates `P` (Present) or `A` (Absent). Absent candidates are instantly excluded from evaluation grids.
5. **Internal Evaluation Scoring (`InternalEvaluation.jsx`):** Evaluators enter marks ($0 - 25$) across the four criteria for PM1, PM2, Research Director, and Associate Dean. The backend computes the 400-mark combined score, the 100-mark average, and the 50-mark interview score (`score50`), instantly synchronizing the candidate's operational interview mark.
6. **Merit Ranking Compilation (`merit_service.py`):** On `/rankings`, the system recalculates composite scores ($70\%$ entrance $+ 30\%$ interview), sorts candidates using the 4-tier tie-breaking algorithm, and assigns departmental ranks and selection statuses (`Shortlisted`, `Waiting List`, `Not Shortlisted`).
7. **Letter Generation & Dispatch (`email_service.py`):** Scrutiny officers trigger call letters or selection letters. The backend renders the university's HTML template, converts it to an official PDF via `xhtml2pdf`, attaches the binary file to an SMTP message, and transmits it to candidate inboxes.

---

## 6. File and Folder Structure

```
c:\Users\VARSHINI\Desktop\MP\
├── README.md                               # Root Project Documentation (Interview Guide)
└── FECI\
    ├── .env                                # Local Environment Variables (Sanitized in docs)
    ├── README.md                           # FECI Project Documentation
    ├── start-backend.bat                   # Batch script to launch FastAPI on port 5000
    ├── start-frontend.bat                  # Batch script to launch Vite React on port 3000
    │
    ├── backend_python\                     # FastAPI Application Root
    │   ├── main.py                         # Application entrypoint, lifespan events, CORS, router mounting
    │   ├── config.py                       # Global constants, cutoff multiplier (0.5), weights (70/30), dept lists
    │   ├── database.py                     # MongoDB Atlas client initialization, connection pooling, DB getters
    │   ├── requirements.txt                # Python backend package dependencies
    │   ├── populate_internal_evaluations.py# Database seeder for demo evaluation records
    │   ├── sync_dept_ids.py                # Maintenance utility for department ID migration
    │   │
    │   ├── models\
    │   │   └── schemas.py                  # Pydantic v2 data models, validation constraints, request payloads
    │   │
    │   ├── routes\
    │   │   ├── __init__.py                 # Python package identifier
    │   │   ├── applicants.py               # Routes for applicant queries and department-wise aggregates
    │   │   ├── candidates.py               # Candidate CRUD, certificate verification, attendance sign, SSE stream
    │   │   ├── email.py                    # SMTP configuration, call letter dispatch, HOD broadcast routes
    │   │   ├── interviews.py               # Interview marks updates, batch scoring, internal evaluation consensus
    │   │   ├── merit_ranking.py            # Merit ranking calculation, configuration updates, finalize/reset
    │   │   ├── process.py                  # Trigger entrance exam processing and cutoff calculation
    │   │   └── results.py                  # Cutoff summaries and departmental eligibility statistics
    │   │
    │   ├── services\
    │   │   ├── candidate_mapper.py         # Normalizes raw MongoDB documents to clean API response objects
    │   │   ├── email_service.py            # HTML letterhead rendering, xhtml2pdf generation, SMTP MIME transport
    │   │   ├── interview_service.py        # Evaluator sheet scoring, attendance gating, 50% interview conversion
    │   │   ├── merit_service.py            # 70:30 composite merit calculation, 4-tier tie-breaking algorithm
    │   │   ├── processing_service.py       # Department-wise maximum score detection, 50% cutoff calculation
    │   │   ├── stream_service.py           # In-memory asyncio queue for broadcasting candidate updates via SSE
    │   │   └── sync_service.py             # Change Streams listener and source-to-feci database synchronization
    │   │
    │   └── exports\
    │       └── sent_emails\                # Fallback disk directory storing dispatched email payloads and PDFs
    │
    └── frontend\                           # React 18 + Vite Frontend Application Root
        ├── index.html                      # HTML5 template and entry DOM mounting point
        ├── package.json                    # Node dependencies and build scripts
        ├── vite.config.js                  # Vite configuration, proxy settings, dev server configuration
        │
        └── src\
            ├── main.jsx                    # React entrypoint; mounts App to DOM root with StrictMode
            ├── App.jsx                     # Top-level routing layout (BrowserRouter, Sidebar, Route definitions)
            ├── index.css                   # Global styling, university theme tokens, CSS reset
            │
            ├── components\
            │   ├── Header.jsx              # Institutional header bar with user profile and quick stats
            │   ├── Sidebar.jsx             # Active 5-tab navigation bar with SVG icons
            │   └── StatusBadge.jsx         # Uniform color-coded status badges for eligibility, locks, and ranks
            │
            ├── hooks\
            │   └── useCandidateStream.js   # Custom React hook consuming SSE /api/candidates/stream updates
            │
            ├── services\
            │   └── api.js                  # Axios client instance and API endpoint helper functions
            │
            └── pages\
                ├── CandidateManagement.jsx  # Complete candidate roster with search, department filters, and sync
                ├── EligibilityResults.jsx   # Entrance marks list, dynamic cutoff badges, and cutoff execution
                ├── CertificateVerification.jsx # 17-item statutory certificate checklist with locking mechanism
                ├── InterviewConduction.jsx  # Attendance register and 4-evaluator internal consensus scoring tabs
                └── Rankings.jsx             # Final merit ranking table, composite score weights, and PDF dispatch
```

---

## 7. Database Design

### 7.1 Database Architecture Overview
The system uses a **Dual-Database Normalized Architecture** hosted on MongoDB Atlas:
1. **`phd_admission_system` (Source Database):** Read-only upstream database representing student application registrations.
2. **`feci` (Operational Database):** Structured relational database segregating admissions processing into dedicated category tables:
   - **`candidates`:** Core personal profile, demographics, institutional IDs, and contact info.
   - **`applications`:** Academic department application, entrance exam marks, cutoffs, and eligibility.
   - **`certificate_verifications`:** 17-point statutory certificate scrutiny checklist, audit locks, attendance (`P`/`A`), and remarks.
   - **`interview_evaluations`:** 4-evaluator internal consensus scoring grid, rubric criteria sheets, member totals, and converted marks.
   - **`merit_rankings`:** Weighted composite merit score ($70:30$), 4-tier tie-breaking ranks, and final shortlist/waiting list classifications.

### 7.2 Database Entity-Relationship Diagram (ERD)
```mermaid
erDiagram
    APPLICANTS {
        ObjectId _id PK
        string applicant_id UK
        string name
        string email
        string mobile
        string caste
        string gender
    }

    APPLICATIONS {
        ObjectId _id PK
        string application_id UK
        string applicant_id FK
        string department
        string dept_code
        float entrance_mark
        string academic_year
    }

    CANDIDATES {
        ObjectId _id PK
        string candidateId UK "Composite: applicantId::deptCode"
        string applicantId FK
        string name
        string email
        string department
        string caste
        string gender
        float entranceScore
        float cutoff
        string eligibilityStatus "Eligible | Not Eligible"
        string sign "P | A"
        boolean isLocked
        float interviewMarks "Max 50"
        float meritScore "Max 100"
        int departmentRank
        string shortlistStatus "Shortlisted | Waiting List | Not Shortlisted"
    }

    CERTIFICATE_VERIFICATION {
        string overallStatus "Verified | Rejected | Pending"
        int verifiedCount
        int totalEntries "17"
        boolean isLocked
        object statuses "Key-Value: 1..17 -> Status"
        string remarks
    }

    INTERNAL_EVALUATION {
        float pm1 "Max 100"
        float pm2 "Max 100"
        float researchDirector "Max 100"
        float associateDean "Max 100"
        float total "Combined Max 400"
        float average "Max 100"
        float score50 "Max 50"
        object sheets "Nested Criteria 1..4 per member"
    }

    HOD_CONTACTS {
        ObjectId _id PK
        string department UK
        string email
        string name
        string designation
    }

    PROCESS_STATUS {
        string _id PK "merit_shortlisting"
        boolean isCompleted
        datetime completedAt
        object config
    }

    APPLICANTS ||--o{ APPLICATIONS : "submits"
    APPLICATIONS ||--|| CANDIDATES : "mapped to"
    CANDIDATES ||--|| CERTIFICATE_VERIFICATION : "contains"
    CANDIDATES ||--|| INTERNAL_EVALUATION : "contains"
```

### 7.3 Detailed Schema Definitions

#### Operational Collection: `feci.candidates` (also aliased as `feci.candidate`)
| Field Name | Type | Constraints / Description |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | MongoDB primary document identifier. |
| `candidateId` | `String` | Unique composite identifier (`<applicantId>::<deptCode>`). |
| `applicantId` | `String` | Institutional registration ID (e.g., `PHD20260043`). |
| `name` | `String` | Full name of the candidate. |
| `email` | `String` | Contact email address for interview call letters. |
| `department` | `String` | Academic department code (`CSE`, `IT`, `ECE`, etc.). |
| `caste` | `String` | Statutory reservation category (`OBC`, `MBC`, `SC/ST`, `GENERAL`). |
| `gender` | `String` | Gender (`Male`, `Female`, `Other`). |
| `entranceScore` | `Float` | Raw entrance examination mark out of 100. |
| `cutoff` | `Float` | Dynamic cutoff score calculated for the candidate's department. |
| `eligibilityStatus` | `String` | `"Eligible"` or `"Not Eligible"`. |
| `sign` | `String` | Attendance flag: `"P"` (Present) or `"A"` (Absent). |
| `remarks` | `String` | Scrutiny or administrative notes. |
| `certificateVerification` | `Object` | Embedded document containing 17-point verification data. |
| `certificateVerification.statuses` | `Object` | Map of document IDs (`"1"` through `"17"`) to statuses (`"Verified"`, `"Rejected"`, `"Not Applicable"`, `"Pending"`). |
| `certificateVerification.isLocked` | `Boolean` | Audit lock flag; prevents alterations once verified. |
| `certificateVerification.verifiedCount` | `Integer` | Count of verified documents ($0 - 17$). |
| `internalEvaluation` | `Object` | Embedded document storing multi-evaluator scoring grid. |
| `internalEvaluation.sheets` | `Object` | Contains `pm1`, `pm2`, `researchDirector`, `associateDean` sub-objects, each storing `crit1`, `crit2`, `crit3`, `crit4` (each $\le 25$) and member `total` ($\le 100$). |
| `internalEvaluation.combined` | `Float` | Sum of all four evaluator totals (Max 400). |
| `internalEvaluation.average` | `Float` | Combined score divided by 4 (Max 100). |
| `internalEvaluation.score50` | `Float` | 50% of the average score (Max 50). |
| `interviewMarks` | `Float` | Operational interview mark synchronized with `score50` (Max 50). |
| `meritScore` | `Float` | Final composite score: $(0.7 \times \text{entrance}) + (0.6 \times \text{interview})$ (Max 100). |
| `departmentRank` | `Integer` | Rank within the candidate's academic department after 4-tier tie-breaking. |
| `shortlistStatus` | `String` | Final status: `"Shortlisted"`, `"Waiting List"`, `"Not Shortlisted"`, or `"Pending Interview"`. |

---

## 8. API Documentation

All endpoints are hosted under `http://localhost:5000/api`. Endpoints consume and return JSON payloads unless specified otherwise.

| Method | Endpoint | Purpose | Request Parameters / Body | Response Structure | Validation & Error Behavior | Source File |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| **GET** | `/api/health` | Service health probe | None | `{"status": "ok", "message": "..."}` | Returns 200 OK | [`main.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/main.py#L96) |
| **GET** | `/api/candidates/` | Retrieve all candidates | Query: `department`, `eligibility`, `search` | Array of mapped candidate objects | 200 OK | [`routes/candidates.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/candidates.py#L62) |
| **GET** | `/api/candidates/stream` | Server-Sent Events stream | None | Real-time `text/event-stream` chunks | Heartbeat ping every 15s | [`routes/candidates.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/candidates.py#L40) |
| **POST** | `/api/candidates/sync` | Trigger full synchronization from source DB | None | `{"success": true, "syncedCount": N}` | 500 on database connection drop | [`routes/candidates.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/candidates.py#L90) |
| **PUT** | `/api/candidates/{id}/certificates` | Update 17-point certificate verification checklist | Body: `CertificateVerificationUpdate` schema | `{"success": true, "data": {...}}` | 400 if candidate record is locked; 404 if not found | [`routes/candidates.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/candidates.py#L166) |
| **PUT** | `/api/candidates/{id}/sign` | Record attendance sign (`P`/`A`) | Body: `CandidateSignUpdate` (`{"sign": "P"}`) | `{"success": true, "sign": "P"}` | 400 on invalid sign character | [`routes/candidates.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/candidates.py#L286) |
| **PUT** | `/api/candidates/{id}/remarks` | Save scrutiny remarks | Body: `CandidateRemarksUpdate` | `{"success": true, "remarks": "..."}` | 404 if ID missing | [`routes/candidates.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/candidates.py#L359) |
| **POST** | `/api/process/` | Trigger entrance cutoff calculations | None | `{"summary": {...}, "categoryStats": {...}}` | Computes cutoffs and persists eligibility | [`routes/process.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/process.py#L8) |
| **GET** | `/api/results/` | Fetch processed eligibility summary | Query: `department` | Summary statistics and cutoff list | 200 OK | [`routes/results.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/results.py#L9) |
| **GET** | `/api/interviews/` | Fetch interview candidates and evaluator totals | Query: `department` | Candidate list with consensus marks | 200 OK | [`routes/interviews.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/interviews.py#L20) |
| **GET** | `/api/interviews/attendance` | Fetch verified candidates for attendance call | Query: `department`, `search` | Attendance roster | Excludes candidates without verified certificates | [`routes/interviews.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/interviews.py#L32) |
| **PUT** | `/api/interviews/{id}/internal-evaluation` | Update all 4 evaluator sheets and sync score50 | Body: `InternalEvaluationUpdate` schema | `{"success": true, "data": {...}}` | 400 if candidate marked absent (`sign = 'A'`) | [`routes/interviews.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/interviews.py#L75) |
| **PUT** | `/api/interviews/{id}/internal-evaluation/{member}` | Update single evaluator criteria marks ($0 - 25$) | Body: `MemberSheetData` schema | `{"success": true, "member": "pm1"}` | 400 if marks exceed 25 per criterion | [`routes/interviews.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/interviews.py#L90) |
| **POST** | `/api/interviews/batch-internal-evaluation` | Bulk save evaluator grids | Body: `BatchInternalEvaluationUpdate` | `{"success": true, "updatedCount": N}` | Validates each entry iteratively | [`routes/interviews.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/interviews.py#L107) |
| **GET** | `/api/merit-ranking/` | Retrieve sorted merit rankings | Query: `department` | Ranked list with tie-break positions | Applies 4-tier tie-breaking algorithm | [`routes/merit_ranking.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/merit_ranking.py#L40) |
| **POST** | `/api/merit-ranking/recalculate` | Recompute merit scores with custom weights | Body: `MeritRecalculateRequest` | Recalculated rankings array | 400 on negative weights | [`routes/merit_ranking.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/merit_ranking.py#L61) |
| **POST** | `/api/merit-ranking/finalize` | Lock and commit final merit rankings | None | `{"success": true, "message": "Finalized"}` | Persists ranks to MongoDB | [`routes/merit_ranking.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/merit_ranking.py#L84) |
| **POST** | `/api/email/send-call-letter` | Generate PDF and email interview call letter | Body: `SendCallLetterRequest` | `{"success": true, "recipient": "..."}` | 400 if candidate email missing or unverified | [`routes/email.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/email.py#L41) |
| **POST** | `/api/email/director/send-dept-list-to-hod` | Email departmental candidate list to HOD | Body: `SendDeptListToHodRequest` | `{"success": true, "hod_email": "..."}` | Generates PDF attachment for HOD | [`routes/email.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/routes/email.py#L214) |

---

## 9. Important Files and Code Execution Tracing

### 9.1 Key Architectural Files
1. [`backend_python/main.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/main.py): Initializes the FastAPI application, mounts CORS middleware, registers all API routes, and manages the non-blocking background synchronization lifecycle.
2. [`backend_python/services/processing_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/processing_service.py): Houses the dynamic entrance exam cutoff algorithm.
3. [`backend_python/services/interview_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/interview_service.py): Core interview business engine. Enforces attendance gates, validates criterion scores ($0 - 25$), calculates combined totals, and synchronizes the 50% interview mark.
4. [`backend_python/services/merit_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/merit_service.py): Formulates 70:30 composite merit scores and implements the 4-tier tie-breaking algorithm.
5. [`backend_python/services/email_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/email_service.py): Renders the official PTU HTML letterhead and generates PDF call letters via `xhtml2pdf`.
6. [`frontend/src/pages/CertificateVerification.jsx`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/frontend/src/pages/CertificateVerification.jsx): Manages the 17-point statutory verification checklist, attendance flags, and tamper-proof locks.
7. [`frontend/src/pages/Rankings.jsx`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/frontend/src/pages/Rankings.jsx): Displays final departmental merit rankings, quotas, and call letter generation controls.

### 9.2 Execution Trace: End-to-End Evaluation of Candidate "PHD20260043"
To understand how execution traverses the system during a technical interview, trace candidate `PHD20260043` applying to `CSE`:

1. **Triggering Ingestion:**
   - Background thread in `sync_service.py` reads `phd_admission_system.applications`.
   - Discovers application for `dept_code = "CSE"` with entrance mark `82.0`.
   - Inserts document into `feci.candidates` with `candidateId = "PHD20260043::CSE"`.
2. **Cutoff Processing:**
   - Admissions officer clicks "Process Candidates" $\rightarrow$ `POST /api/process`.
   - `processing_service.py` scans all `CSE` candidates. Finds highest score: `82.0`.
   - Dynamic Cutoff $= 82.0 / 2.0 = 41.0$.
   - Since candidate score $82.0 > 41.0$, updates document:  
     `eligibilityStatus: "Eligible"`, `cutoff: 41.0`, `rank: 1`.
3. **Certificate Scrutiny & Locking:**
   - Scrutiny officer opens `/certificate-verification`, selects `PHD20260043`.
   - Toggles all 17 document statuses to `Verified` or `Not Applicable`.
   - Clicks "Save & Lock". Frontend sends `PUT /api/candidates/PHD20260043::CSE/certificates`.
   - Backend sets `certificateVerification.isLocked = True`.
4. **Attendance Marking:**
   - Interview day arrives. Candidate checks in at the desk.
   - Officer marks attendance $\rightarrow$ `PUT /api/candidates/PHD20260043::CSE/sign` with `{"sign": "P"}`.
   - Record updated with `sign = "P"`.
5. **Committee Interview Scoring:**
   - Interviewers open `/interviews` $\rightarrow$ "Internal Evaluation".
   - Each committee member enters scores across the four criteria:
     - **PM1:** $22 + 23 + 24 + 21 = 90.0$
     - **PM2:** $20 + 22 + 21 + 23 = 86.0$
     - **Research Director:** $23 + 24 + 22 + 25 = 94.0$
     - **Associate Dean:** $21 + 22 + 23 + 22 = 88.0$
   - Client sends `PUT /api/interviews/PHD20260043::CSE/internal-evaluation`.
   - `interview_service.py` executes:
     $$\text{Combined} = 90.0 + 86.0 + 94.0 + 88.0 = 358.0$$
     $$\text{Average} = 358.0 / 4.0 = 89.5$$
     $$\text{score50} = 89.5 \times 0.5 = 44.75$$
   - Synchronizes operational fields: `interviewMarks = 44.75`, `interviewStatus = "Completed"`.
6. **Merit Score Compilation & Tie-Breaking:**
   - System executes `merit_service.calculate_merit_score(82.0, 44.75)`:
     $$\text{Entrance Component} = (82.0 / 100.0) \times 70 = 57.4$$
     $$\text{Interview Component} = (44.75 / 50.0) \times 30 = 26.85$$
     $$\text{Total Merit Score} = 57.4 + 26.85 = 84.25$$
   - Candidate is sorted against departmental peers. Positioned at `departmentRank: 1`.
   - Assigned `shortlistStatus = "Shortlisted"`.
7. **Letter Generation:**
   - Officer clicks "Send Call Letter" $\rightarrow$ `POST /api/email/send-call-letter`.
   - `email_service.py` compiles HTML template with candidate name, score, and interview venue.
   - `xhtml2pdf` compiles HTML to binary PDF.
   - `smtplib` delivers email with PDF attachment.

---

## 10. Setup and Execution

### 10.1 Prerequisites
- **Python:** `3.10` or higher (verified on Python `3.12.6`).
- **Node.js:** `18.0` or higher (verified on Node `v24.13.0` with `npm`).
- **Database:** Active MongoDB Atlas cluster with network access enabled for host IP.

### 10.2 Environment Configuration
Create or configure the root `.env` file at `c:\Users\VARSHINI\Desktop\MP\FECI\.env`:

```ini
# ============================================================
# FECI Application Environment Configuration
# ============================================================

# MongoDB Atlas Connection URI (Replace with valid cluster credentials)
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/?retryWrites=true&w=majority

# API Server Port
PORT=5000

# Outbound SMTP Mail Configuration (University Gmail / Mail Gateway)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=admissions@university.edu
SMTP_PASSWORD=abcd-efgh-ijkl-mnop
SENDER_NAME="PTU PhD Admission Cell"

# Frontend API Base URL (Configured in frontend/.env if separated)
VITE_API_URL=http://localhost:5000/api
```

### 10.3 Backend Installation and Startup
1. Open PowerShell or Command Prompt in the backend folder:
   ```powershell
   cd c:\Users\VARSHINI\Desktop\MP\FECI\backend_python
   ```
2. Create and activate a Python virtual environment (recommended):
   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```
3. Install backend dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
4. Start the FastAPI server using Uvicorn:
   ```powershell
   python main.py
   # Or directly via uvicorn:
   uvicorn main:app --host 0.0.0.0 --port 5000 --reload
   ```
5. Verify backend operation:
   Open browser at `http://localhost:5000/api/health` $\rightarrow$ should return `{"status": "ok", ...}`.  
   Interactive Swagger documentation is available at `http://localhost:5000/docs`.

### 10.4 Frontend Installation and Startup
1. Open a new PowerShell terminal in the frontend directory:
   ```powershell
   cd c:\Users\VARSHINI\Desktop\MP\FECI\frontend
   ```
2. Install Node dependencies:
   ```powershell
   npm install
   ```
3. Start the Vite development server:
   ```powershell
   npm run dev
   ```
4. Access the web interface:
   Open browser at `http://localhost:3000` (or `http://localhost:5173` depending on terminal port allocation).

### 10.5 One-Click Batch Startup (Windows)
The repository provides automated startup scripts in the `FECI` root:
- Double click [`start-backend.bat`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/start-backend.bat) to launch the Python FastAPI server.
- Double click [`start-frontend.bat`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/start-frontend.bat) to launch the Vite development server.

---

## 11. Testing and Limitations

### 11.1 Verification and Diagnostic Scripts
- **Health Check & Ping:** Automatic ping executed upon startup in `database.py` via `client.admin.command("ping")`.
- **Diagnostic Scripts:**
  - `backend_python/populate_internal_evaluations.py`: Populates sample criteria marks across PM1, PM2, Research Director, and Associate Dean to verify formula synchronization.
  - `backend_python/sync_dept_ids.py`: Audits and verifies mapping between raw applicant IDs and department codes.
  - `diag_result.json`: Diagnostic state dump validating candidate schema consistency.

### 11.2 Implemented Validation Safeguards
1. **Pydantic Type & Range Checks:** Inbound marks are bounded ($0 \le \text{criterion} \le 25$, $0 \le \text{member total} \le 100$).
2. **Attendance Lockout:** Prevents evaluation submission for absent candidates (`sign == 'A'`).
3. **Tamper Lock:** Rejects certificate modifications when `isLocked == True`.
4. **Connection Resiliency:** MongoDB connections configure `serverSelectionTimeoutMS=20000` to prevent unhandled process crashes during temporary network hiccups.

### 11.3 Verified Limitations & Incomplete Features
1. **Authentication & Authorization:** Currently, the system runs as an open intranet application. There is **no JWT token or role-based session authentication** implemented in the inspected routes. Anyone with network access to the frontend can view and edit records.
2. **Automated Unit Test Suites:** No Pytest or Jest test suites were detected in the inspected workspace. Verification currently relies on runtime exception catching and manual/diagnostic scripts.
3. **Client-Side Route Guards:** Frontend routes in `App.jsx` are not guarded by authentication contexts; navigation is unrestricted across all views.
4. **Single Superuser Mail Account:** All official emails are dispatched through a single configured SMTP sender rather than individual officer accounts.

---

## 12. Security and Reliability

### 12.1 Security Controls Implemented
- **Input Sanitization & Type Coercion:** Handled strictly through Pydantic v2 data models, mitigating SQL/NoSQL injection risks through raw dictionary passing.
- **Audit Locking Mechanism:** State immutability flag (`isLocked`) prevents post-scrutiny certificate tampering.
- **Environment Isolation:** Secrets and database connection strings are read exclusively from environment variables via `python-dotenv` and are never hard-coded in source files.

### 12.2 Security Risks & Recommended Enhancements
- **CORS Permissiveness:** `main.py` currently allows all origins (`allow_origins=["*"]`). In production deployment, this must be restricted to the university's specific domain origin.
- **Absence of Authentication:** Implementing OAuth2 or JWT-based role-based access control (RBAC) is strongly recommended to restrict Scrutiny, Committee, and Admin actions to authenticated university personnel.
- **Audit Trail Logging:** Creating an immutable `audit_logs` collection to record user timestamps, IP addresses, and previous-vs-new values for every grade change.

---

## 13. Interview Preparation Reference

### 13.1 Technical Strengths of the Project
- **Production-Grade Separation of Concerns:** Clear separation between presentation (React), API routing (FastAPI), domain services, and database layers.
- **Robust Mathematical Modeling:** Transparent, verifiable formulas for dynamic cutoffs, committee consensus aggregation, and 70:30 composite merit weighting.
- **Deterministic Tie-Breaking:** Avoids administrative deadlocks through a 4-tier sorting hierarchy.
- **Real-Time Data Distribution:** Integrates MongoDB Change Streams and Server-Sent Events (SSE) for multi-user synchronization.
- **Automated Document Generation:** Integrates `xhtml2pdf` to dynamically build official university letterheads and send automated email dispatches.

### 13.2 Core Design Decisions Visible in Code
1. **Why FastAPI over Flask or Django?**  
   *Answer:* FastAPI provides native asynchronous ASGI performance, automatic OpenAPI documentation, and native Pydantic data validation with minimal boilerplate.
2. **Why MongoDB Atlas over Relational SQL?**  
   *Answer:* PhD admissions documents involve polymorphic, variable structures (17 certificate statuses, variable evaluator sheets, flexible candidate metadata) which fit document-oriented JSON schemas naturally. It also enables MongoDB Change Streams for real-time reactivity.
3. **Why Dual-Database Architecture?**  
   *Answer:* Segregating `phd_admission_system` (upstream source) from `feci` (operational processing) protects the university's core student records from accidental modification during evaluation experiments.

### 13.3 Frequently Asked Interview Questions & Sample Answers

#### Q1: "How did you handle candidates applying to multiple departments?"
> **Candidate Answer:**  
> "In the upstream database, a student has one applicant ID (`PHD20260043`). If they apply to both CSE and IT, treating them as a single record would cause interview scores in CSE to overwrite scores in IT. To solve this, I designed a **composite primary key pattern**: `candidateId = applicantId + '::' + deptCode` (e.g., `PHD20260043::CSE`). This gives each departmental application independent lifecycle tracking, certificate verification, and ranking while preserving the student's unified registration ID."

#### Q2: "Walk me through how internal interview evaluation scores are computed and synchronized."
> **Candidate Answer:**  
> "The interview committee includes four evaluators: PM1, PM2, Research Director, and Associate Dean. Each grades four criteria out of 25 (Competence, Depth, Inquisitiveness, and Viva defense), giving each evaluator a maximum score of 100. The backend sums these four scores (Max 400), calculates the average (Max 100), and applies a 50% multiplier to derive `score50` (Max 50). This `score50` is automatically synchronized with the candidate's operational `interviewMarks` and feeds into the 70:30 composite merit calculation."

#### Q3: "How does the system ensure evaluation integrity if a candidate is absent or their certificates are invalid?"
> **Candidate Answer:**  
> "We implement strict gatekeeping:
> 1. In certificate scrutiny, all 17 items must be marked Verified or Not Applicable. Once completed, the record is sealed with an immutable audit lock (`isLocked = True`).
> 2. On interview day, attendance is recorded. If a candidate is marked Absent (`sign = 'A'`), the backend rejects any scoring attempt with an HTTP 400 exception, completely barring them from evaluation and merit rankings."

#### Q4: "How are ties resolved in final merit rankings?"
> **Candidate Answer:**  
> "We implemented a deterministic 4-tier tie-breaking algorithm using Python multi-key tuple sorting:
> 1. Total composite merit score (70% entrance + 30% interview) in descending order.
> 2. Entrance exam score in descending order (rewarding standardized written performance).
> 3. Interview marks in descending order.
> 4. Lexicographical Application ID in ascending order as an unambiguous final tie-breaker."

### 13.4 Key Files to Review Before the Interview
- [`backend_python/services/processing_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/processing_service.py): Review the cutoff calculation logic.
- [`backend_python/services/interview_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/interview_service.py): Review attendance gating and internal evaluation scoring formulas.
- [`backend_python/services/merit_service.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/services/merit_service.py): Review the 4-tier tie-breaking algorithm.
- [`backend_python/models/schemas.py`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/backend_python/models/schemas.py): Review Pydantic models and validation rules.
- [`frontend/src/pages/CertificateVerification.jsx`](file:///c:/Users/VARSHINI/Desktop/MP/FECI/frontend/src/pages/CertificateVerification.jsx): Review the 17-point verification UI and lock state handling.
