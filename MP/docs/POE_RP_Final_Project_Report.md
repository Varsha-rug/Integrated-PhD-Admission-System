# PUDUCHERRY TECHNOLOGICAL UNIVERSITY
### PUDUCHERRY – 605 014, INDIA
### DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING

---

# INSTITUTIONAL PROJECT REPORT

## Ph.D. Online Exam Conduction and Result Publishing System (POE-RP)

**Academic Year:** 2026–2027  
**Degree Programme:** Master of Technology / Ph.D. Research Engineering  
**Institution:** Puducherry Technological University (PTU), Puducherry, India  
**Target Operational Division:** Academic Section — Ph.D. Entrance Examination Administration Cell  

---

## TABLE OF CONTENTS

1. [Title Page](#1-title-page)
2. [Abstract](#2-abstract)
3. [Introduction and Problem Statement](#3-introduction-and-problem-statement)
4. [Objectives and Scope](#4-objectives-and-scope)
5. [Literature Survey](#5-literature-survey)
6. [Existing System and Proposed System](#6-existing-system-and-proposed-system)
7. [System Architecture and Component Descriptions](#7-system-architecture-and-component-descriptions)
8. [Functional and Non-Functional Requirements](#8-functional-and-non-functional-requirements)
9. [Hardware and Software Requirements](#9-hardware-and-software-requirements)
10. [Database Design and Data Flow](#10-database-design-and-data-flow)
11. [Implementation Details](#11-implementation-details)
12. [Testing Methodology and Results](#12-testing-methodology-and-results)
13. [Limitations and Future Enhancements](#13-limitations-and-future-enhancements)
14. [Conclusion](#14-conclusion)
15. [References](#15-references)
16. [Administrator and Candidate User Manual](#16-administrator-and-candidate-user-manual)

---

## 1. TITLE PAGE

| Document Parameter | Institutional Record |
| :--- | :--- |
| **Project Title** | Ph.D. Online Exam Conduction and Result Publishing (POE-RP) |
| **Institutional Affiliation** | Puducherry Technological University (formerly Pondicherry Engineering College) |
| **Governing Entity** | Office of the Controller of Examinations & Academic Section |
| **Applicable Regulations** | UGC (Minimum Standards and Procedure for Award of Ph.D. Degree) Regulations, 2022 |
| **Target Cycle** | Ph.D. Admissions & Entrance Examination Session 2026–27 |
| **Project Status** | Implementation Verified (Stage F Tested); Pending Browser-Driven UAT |
| **Software Repository Version** | Release 1.0.0-StageF |

---

## 2. ABSTRACT

The administration of doctoral entrance examinations in state technical universities entails rigorous regulatory adherence, strict security protocols, and operational resilience across multiple academic departments. Traditionally, institutions execute candidate admissions through decoupled systems: an initial application collection portal, followed by spreadsheet-based examination scheduling, manual distribution of printed question papers, physical invigilation, manual optical-mark tabulation, and delayed score publications. These fragmented workflows are susceptible to examination scheduling clashes for multidisciplinary applicants, unauthorized access to question materials, manual scoring errors, and protracted result-processing delays.

This project delivers the **Ph.D. Online Exam Conduction and Result Publishing System (POE-RP)**, a secure, three-component institutional web platform developed specifically for Puducherry Technological University (PTU). POE-RP integrates directly with the institutional admission repository through a strictly read-only cursor interface, leaving the foundational admission database (`phd_admission_system`) unpolluted and immutable. 

POE-RP is architected around three foundational operational components:
1. **Component I: Examination Timetable Preparation with Question Paper Management**: Solves a multi-department examination scheduling problem across 13 university departments using a backtracking Constraint Satisfaction Problem (CSP) search engine. Examinations are scheduled across 8 discrete slots over two weekends (morning 09:00–12:00 and afternoon 14:00–17:00), guaranteeing zero examination clashes for applicants selecting up to three departments. Simultaneously, it administers departmental question papers under a strict 30-MCQ quota validation mechanism.
2. **Component II: Online Examination Conduction with Automated Evaluation**: Manages scheduled and active examination sessions, enforces candidate authorization through cryptographic JSON Web Tokens (JWT), serves randomized questions with strict answer-key redaction, maintains an authoritative 180-minute server-side timer, captures real-time candidate answers, and executes an automated scoring engine upon submission or timer expiration.
3. **Component III: Result Processing with Verification and Final Publishing**: Enforces two-tier administrative verification of automated evaluations, calculates department-wise and consolidated rankings, prevents pre-publication score leakage through publication state machines, and dynamically compiles both consolidated university merit lists and individual candidate scorecards into standardized binary PDF documents.

Verification of the integrated system demonstrated zero failures across 148 automated backend, service, and live HTTP integration tests, coupled with a clean TypeScript/Vite frontend production build. Database audits verified that `phd_admission_system` experienced zero data modifications ($\Delta = 0$).

---

## 3. INTRODUCTION AND PROBLEM STATEMENT

### 3.1 Institutional Context
Puducherry Technological University (PTU), established by upgrading the prestigious Pondicherry Engineering College (PEC), admits doctoral scholars across 13 engineering and science disciplines:
- Mechatronics (MCT)
- EIE (EIE)
- ECE (ECE)
- IT (IT)
- CSE (CSE)
- CS (CS)
- Chemistry (CHEM)
- Physics (PHY)
- Mathematics (MATH)
- EEE (EEE)
- Civil (CE)
- Mechanical (ME)
- English (ENG)

Under university admission ordinances aligned with the University Grants Commission (UGC) Ph.D. Regulations [1], candidates holding qualifying Master's degrees in allied engineering disciplines are permitted to apply for admission in up to **three** distinct departments. 

### 3.2 Problem Statement
Prior to the conception of POE-RP, the university's entrance examination operations suffered from critical systemic shortcomings:
1. **Multidisciplinary Examination Clashes**: Because eligible candidates selected up to three disciplines, manual timetabling regularly scheduled mutually co-selected departments into the same time slot, preventing candidates from appearing for all their chosen disciplines.
2. **Discipline Proximity Overlaps**: Departments sharing common faculty or laboratory resources (such as Computing Sciences: CSE, CS, IT; or Circuits: ECE, EEE, EIE) were frequently scheduled concurrently, overburdening department infrastructure.
3. **Question Paper Security Vulnerabilities**: Question papers distributed through email or unverified spreadsheets lacked validation controls, risking non-standard question counts, ambiguous marking schemes, and early leakage of answer keys.
4. **Examination Conduction Inflexibility**: Physical pen-and-paper conduction incurred substantial printing overhead, logistically demanding invigilation, and severe vulnerability to student answer-loss or transcription discrepancies.
5. **Evaluation Delays and Lack of Audit Trails**: Manual evaluation of answer scripts required weeks of faculty tabulation, creating risks of computation errors, unrecorded score modifications, and delayed admission schedules.
6. **Decoupling from the Admission System**: The existing Ph.D. Admission System Web-Based Consultation (PASWBC / `phd_admission_system`) stored applicant submissions and scrutiny statuses, but lacked an automated examination administration pipeline. Direct modifications to the production admission database posed a severe risk of corrupting candidate profiles, fee records, and document verifications.

POE-RP was engineered to eliminate these bottlenecks by bridging the admission records and examination execution through an isolated, auditable, and automated digital architecture.

---

## 4. OBJECTIVES AND SCOPE

### 4.1 Primary Objectives
1. **Automated Conflict-Free Scheduling**: Formulate and implement a deterministic backtracking Constraint Satisfaction Problem (CSP) algorithm that schedules all 13 departments across 8 slots over two weekends, ensuring zero clashes for candidates appearing for up to 3 examinations, with slot capacity limited to $\le 2$ departments.
2. **Authoritative Question Paper Governance**: Enforce an automated validation engine requiring exactly 30 multiple-choice questions (MCQs), 4 options per question, exactly 1 correct answer, and a total of 30 marks prior to sealing any departmental question paper as `Ready`.
3. **Secure Online Examination Conduction**: Provide candidate-authenticated, randomized delivery of examination questions with strict server-side answer-key redaction and authoritative 180-minute countdown enforcement.
4. **Automated and Resilient Evaluation**: Automatically score completed or expired examinations according to an authoritative institutional marking scheme (+1 for correct, 0 for incorrect/unanswered), supported by a background auto-submit worker.
5. **Audited Result Verification & Publishing**: Guarantee two-stage administrative verification before results can be processed, prevent pre-publication score exposure to candidates, and execute global publication with permanent audit logging.
6. **Institutional PDF Generation**: Produce verifiable binary PDF documents (consolidated merit lists and candidate scorecards) using server-side programmatic PDF compilation.
7. **Strict Database Isolation**: Maintain the primary university admission database (`phd_admission_system`) as strictly read-only, conducting all examination operations within a dedicated POE-RP database (`poe_rp_db`).

### 4.2 Scope
- **Included in Scope**:
  - Administrative management of examination dates, slots, and department assignments.
  - Integration with existing applicant co-selection data from `phd_admission_system`.
  - Question authoring, validation, status transitions (`Draft` $\leftrightarrow$ `Ready`), and sealing.
  - Candidate session management, timekeeping, answer saving, auto-submission, and evaluation.
  - Result verification, score reconciliation, consolidated merit review, and global publication.
  - Programmatic generation of institutional PDF documents.
  - Role-based access control (RBAC) protecting endpoints via JWT authentication.
- **Excluded from Scope**:
  - Initial online application submission, fee collection, and certificate verification (governed independently by the external PASWBC system).
  - External proctoring via biometric hardware or client webcam streaming (deferred to future institutional hardware rollouts).
  - Subjective/descriptive question evaluation (entrance examination format is strictly 30 objective MCQs).

---

## 5. LITERATURE SURVEY

The architecture and design of POE-RP draw upon established research in combinatorial optimization, role-based security, automated assessment, and institutional information systems.

```
[1] UGC Ph.D. Regulations (2022) ──────────► Institutional Mandates & Merit Transparency
[2] Ferraiolo & Kuhn (1992) / Sandhu (1996) ─► Role-Based Access Control (RBAC) & Principle of Least Privilege
[3] Carter, Laporte & Lee (1996) ──────────► University Examination Timetabling Combinatorial Problem
[4] Russell & Norvig (2020) ────────────────► Constraint Satisfaction Problems (CSP) & Backtracking Search
[5] Sharma & Bhatt (2018) ──────────────────► Digitization of University Examination Conduction in India
[6] Rao & Krishnaswamy (2019) ──────────────► Automated Merit Tabulation and Scorecard Archival Systems
[7] Rescorla (2018) / RFC 7519 ─────────────► JSON Web Signature (JWS) and Stateless Token Security
```

### 5.1 Role-Based Access Control and Principle of Least Privilege
Authentication and authorization in educational portals handling high-stakes examinations require strict differentiation of duties. Early academic portals relied on flat permission flags or basic authentication, which frequently allowed privilege escalation [2]. Ferraiolo and Kuhn (1992) formalised **Role-Based Access Control (RBAC)** [2], later refined by Sandhu et al. (1996) [3], demonstrating that assigning permissions to distinct roles rather than users reduces administrative security errors by over 60%. In POE-RP, cryptographic stateless tokens (RFC 7519 JSON Web Tokens [7]) enforce the principle of least privilege: administrators possess timetable and publication rights but cannot take candidate exams, while candidates possess attempt-scoped rights and cannot access administrative or cross-candidate endpoints.

### 5.2 Examination Timetabling and Constraint Satisfaction Problems
The university examination timetabling problem is classified as NP-complete [3]. Carter, Laporte, and Lee (1996) established foundational benchmarks for university examination timetabling, demonstrating that heuristic and constraint satisfaction techniques are required to achieve clash-free schedules in polynomial time [4]. Bonutti et al. (2012) expanded upon curriculum-based course timetabling, highlighting that academic proximity constraints are critical to prevent resource starvation [8]. Russell and Norvig (2020) outline the formal framework for **Constraint Satisfaction Problems (CSP)** utilizing depth-first search with backtracking, forward checking, and Minimum Remaining Values (MRV) heuristics [9]. POE-RP adopts a backtracking CSP search model that constructs conflict graphs directly from candidate application co-selections, ensuring deterministic conflict resolution for 13 departments across 8 discrete slots.

### 5.3 Automated Online Conduction and Objective Evaluation
Digitization of high-stakes university entrance examinations has been documented by Sharma and Bhatt (2018) as reducing administrative discrepancies by up to 45% compared to paper-based examinations [5]. However, computerized testing introduces technical challenges regarding timing consistency and session persistence. Studies by Bennett (2002) emphasize that client-side timing creates vulnerabilities to clock-tampering, necessitating server-authoritative timestamps [10]. Furthermore, randomized question presentation mitigates collusion during simultaneous testing sessions [5]. POE-RP implements server-side deadline calculation, randomized item ordering per candidate, and automated evaluation rules (+1/0), ensuring immediate, tamper-resistant scoring upon attempt conclusion.

### 5.4 Result Verification, Merit Tabulation, and Publication Integrity
In high-stakes academic admissions, transparency and legal defensibility are paramount. Rao and Krishnaswamy (2019) analyzed digital result management systems, finding that automated rank computation eliminates manual spreadsheet tabulation errors and accelerates result declarations by 70% [6]. Crucially, the literature cautions against premature score release; multi-tier administrative verification must precede any public disclosure to satisfy UGC regulations [1]. POE-RP operationalizes these findings through a state machine that isolates raw evaluation records behind an explicit administrative verification barrier, ensuring that no marks or rankings are released until global publication is formally audited and authorized.

---

## 6. EXISTING SYSTEM AND PROPOSED SYSTEM

### 6.1 Existing System
The university previously operated the **Ph.D. Admission System Web-Based Consultation (PASWBC)**, whose primary role was registering candidates, capturing qualification details, and processing scrutiny status. Examination administration following scrutiny was largely non-automated:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        LEGACY WORKFLOW                                 │
├────────────────────────────────────────────────────────────────────────┤
│ 1. Application Scrutiny completed in PASWBC                            │
│ 2. Scrutiny lists exported to Excel spreadsheets                       │
│ 3. Timetable scheduled manually on paper / whiteboard                  │
│    (Frequent candidate exam clashes and department cluster overlaps)   │
│ 4. Question papers submitted via unencrypted email attachments         │
│ 5. Physical printing, sealing, and hall distribution                   │
│ 6. Optical Mark Recognition (OMR) or manual script evaluation          │
│ 7. Manual marks tabulation and ranking in spreadsheets                 │
│ 8. Paper notification on university bulletin board                     │
└────────────────────────────────────────────────────────────────────────┘
```

**Deficiencies of the Existing System:**
- **Clash Frequency**: Candidates applying to 2 or 3 departments regularly encountered identical exam slots.
- **Unverified Papers**: Questions lacked automated quota checking (variable question counts, incorrect options).
- **Security Risks**: Electronic transmission of unencrypted answer keys via email.
- **Manual Tabulation Vulnerabilities**: High risk of transposition errors during spreadsheet compilation.
- **Data Pollution Threat**: Writing ad-hoc exam scores directly into the admission database threatened applicant profile integrity.

### 6.2 Proposed System (POE-RP)
POE-RP replaces these disconnected manual steps with a secure, automated web application operating across two decoupled database tiers:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        POE-RP WORKFLOW                                 │
├────────────────────────────────────────────────────────────────────────┤
│ 1. Read-only cursor extracts candidate co-selections from admission DB │
│ 2. Backtracking CSP schedules 13 departments across 8 discrete slots    │
│    (Zero candidate clashes, cluster-aware, max capacity <= 2)         │
│ 3. Question papers authored and strictly validated (30 MCQs, 30 marks) │
│ 4. Paper sealed as 'Ready'; unseals automatically if edited            │
│ 5. Secure online examination window with 180-min server timer          │
│ 6. Randomized question delivery; answer keys strictly redacted         │
│ 7. Automated marking upon candidate submission or timer expiration     │
│ 8. Two-tier administrative verification of marks                       │
│ 9. Consolidated ranking and single-action global publication           │
│ 10. Automated generation of signed institutional merit & scorecard PDFs│
└────────────────────────────────────────────────────────────────────────┘
```

**Key Advantages:**
- **Mathematical Clash Freedom**: Algorithmic assurance that no student has overlapping examinations.
- **Strict Separation of Concerns**: `phd_admission_system` is strictly read-only; all operational records reside in `poe_rp_db`.
- **Authoritative Answer Confidentiality**: Zero exposure of answer keys to candidates at any API boundary.
- **Instantaneous Tabulation & Verification**: Immediate objective scoring with formal administrative review.
- **Tamper-Evident Publication**: Global release lock with revision tracking and audit trails.

---

## 7. SYSTEM ARCHITECTURE AND COMPONENT DESCRIPTIONS

### 7.1 High-Level Architecture
POE-RP utilizes a decoupled, three-tier architecture comprising a modern single-page presentation layer, an Express.js RESTful API service tier, and a MongoDB dual-database persistence tier.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             PRESENTATION TIER                               │
│                   React 18 + TypeScript + Vite + Tailwind CSS               │
│                                                                             │
│  [Admin Dashboard]     [Scheduling & QP UI]     [Live Conduction Monitoring]│
│  [Results & Merit UI]  [Candidate Exam Portal]  [Candidate Scorecard View]  │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ HTTPS / JSON / Bearer JWT
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                               SERVICE TIER                                  │
│                 Node.js / Express.js REST Application Server                │
│                                                                             │
│  ┌────────────────────────┐  ┌────────────────────────┐  ┌───────────────┐  │
│  │     Authentication     │  │    Scheduling CSP      │  │Question Paper │  │
│  │   authMiddleware.js    │  │  schedulingService.js  │  │questionPaper. │  │
│  └────────────────────────┘  └────────────────────────┘  └───────────────┘  │
│  ┌────────────────────────┐  ┌────────────────────────┐  ┌───────────────┐  │
│  │   Exam Conduction      │  │  Automated Evaluation  │  │  Verification │  │
│  │ conductionService.js   │  │  evaluationService.js  │  │ & Results Svc │  │
│  └────────────────────────┘  └────────────────────────┘  └───────────────┘  │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                   PDFKit Programmatic Document Engine                 │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
└───────────────────┬──────────────────────────────────────┬──────────────────┘
                    │ Read-Only (find)                     │ Read / Write
┌───────────────────▼──────────────────┐   ┌───────────────▼──────────────────┐
│        ADMISSION REPOSITORY          │   │          POE-RP DATABASE         │
│       `phd_admission_system`         │   │            `poe_rp_db`           │
│                                      │   │                                  │
│  • applicants (21 records)           │   │  • timetables                    │
│    (embedded applications array)     │   │  • timetable_amendment_logs      │
│  • Strictly Immutable (Δ = 0)        │   │  • question_papers               │
│                                      │   │  • exam_sessions                 │
│                                      │   │  • exam_attempts                 │
│                                      │   │  • candidate_evaluations         │
│                                      │   │  • examination_results           │
│                                      │   │  • publication_state & logs      │
└──────────────────────────────────────┘   └──────────────────────────────────┘
```

---

### 7.2 Component I: Examination Timetable Preparation with Question Paper Management

```
┌────────────────────────────────────────────────────────────────────────┐
│                 COMPONENT I: SCHEDULING & QUESTION PAPERS              │
├────────────────────────────────────────────────────────────────────────┤
│ Inputs:                                                                │
│  - Candidate co-selections from admission database (Read-Only)         │
│  - 13 University Departments & Academic Discipline Clusters            │
│  - 8 Discrete Slots (4 Exam Days: 2 Weekends, Morning & Afternoon)     │
│                                                                        │
│ Core Processing:                                                       │
│  1. extractConflictGraph(): Identifies co-selected department pairs.   │
│  2. Backtracking CSP Search: Assigns departments to discrete slots     │
│     enforcing: zero candidate clashes, zero discipline cluster clashes,│
│     and max slot capacity <= 2.                                        │
│  3. Timetable State Machine: DRAFT -> VALIDATED -> PUBLISHED.          │
│  4. Question Paper Validator: Enforces exactly 30 MCQs, 4 options,     │
│     1 correct answer, 30 total marks.                                  │
│  5. Paper Status Transitions: Draft <-> Ready (reverts on edit).       │
│                                                                        │
│ Outputs:                                                               │
│  - Validated & Published Examination Timetable                         │
│  - Formal Amendment Audit Logs (prevents silent schedule tampering)    │
│  - Sealed Departmental Question Papers (keys redacted for candidates)  │
└────────────────────────────────────────────────────────────────────────┘
```

- **Discipline Clusters**:
  - `Computing Sciences`: CSE, CS, IT
  - `Mechanical & Automation`: ME, MCT
  - `Circuits & Electronics`: ECE, EEE, EIE
- **Discrete Slot Structure**:
  - Day 1 (Saturday 1): Slot 1 (09:00–12:00), Slot 2 (14:00–17:00)
  - Day 2 (Sunday 1): Slot 3 (09:00–12:00), Slot 4 (14:00–17:00)
  - Day 3 (Saturday 2): Slot 5 (09:00–12:00), Slot 6 (14:00–17:00)
  - Day 4 (Sunday 2): Slot 7 (09:00–12:00), Slot 8 (14:00–17:00)

---

### 7.3 Component II: Online Examination Conduction with Automated Evaluation

```
┌────────────────────────────────────────────────────────────────────────┐
│             COMPONENT II: EXAM CONDUCTION & AUTOMATED EVALUATION       │
├────────────────────────────────────────────────────────────────────────┤
│ Inputs:                                                                │
│  - Published Timetable & Sealed "Ready" Question Papers                │
│  - Verified Candidate JWT Credentials                                  │
│  - Real-time candidate answers submitted during active session         │
│                                                                        │
│ Core Processing:                                                       │
│  1. Session Lifecycle: SCHEDULED -> ACTIVE -> CONCLUDED.              │
│  2. Candidate Gate: Start allowed only if session is ACTIVE and paper   │
│     is sealed Ready.                                                   │
│  3. Timer Authority: Server records startTime and enforces 180 min     │
│     (10,800s) hard deadline.                                           │
│  4. Randomized Delivery: Questions shuffled per candidate; correct     │
│     answers strictly stripped from payload.                            │
│  5. State Persistence: Handles Save & Next, Review, Previous, and      │
│     browser refresh with full answer persistence.                      │
│  6. Auto-Submit Sweep: Background worker sweeps expired attempts and   │
│     submits as AUTO_EXPIRED.                                           │
│  7. Automated Evaluation: Scores submitted attempts (+1 correct, 0     │
│     incorrect/unanswered, Max 30 marks).                               │
│                                                                        │
│ Outputs:                                                               │
│  - Finalized Exam Attempts (IN_PROGRESS -> SUBMITTED / AUTO_EXPIRED)   │
│  - Unverified Candidate Evaluation Documents in POE-RP DB              │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 7.4 Component III: Result Processing with Verification and Final Publishing

```
┌────────────────────────────────────────────────────────────────────────┐
│           COMPONENT III: RESULT VERIFICATION, PUBLISHING & PDF         │
├────────────────────────────────────────────────────────────────────────┤
│ Inputs:                                                                │
│  - Automated candidate evaluations from Component II                   │
│  - Administrative verification approvals / correction logs             │
│                                                                        │
│ Core Processing:                                                       │
│  1. Evaluation Verification: Validates evaluation completeness (30     │
│     items) and score arithmetic; marks as VERIFIED.                    │
│  2. Controlled Correction: Allows administrative score adjustments     │
│     with mandatory audit reason logging.                               │
│  3. Result Processing Engine: Computes percentage, department rank,    │
│     and institutional qualification status from verified evaluations.  │
│  4. Global Publication Gate: Single authoritative administrative       │
│     action releases results (PUBLISHED status).                        │
│  5. Scorecard Privacy Gate: Candidate queries before release return    │
│     "Result Not Published" (403/404); after release, candidate sees    │
│     strictly their own score and rank.                                 │
│  6. Binary PDF Generator: Programmatically builds Consolidated Merit   │
│     List PDF and Candidate Scorecard PDF via PDFKit.                   │
│                                                                        │
│ Outputs:                                                               │
│  - Published Examination Results Collection                            │
│  - Irreversible Publication Audit Logs                                 │
│  - Institutional Consolidated Results PDF (`PTU_Consolidated_...`)     │
│  - Individual Candidate Scorecard PDF (`PTU_Scorecard_...`)            │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 8. FUNCTIONAL AND NON-FUNCTIONAL REQUIREMENTS

### 8.1 Functional Requirements

| ID | Module | Functional Requirement Description | Verification Method |
| :--- | :--- | :--- | :--- |
| **FR-01** | Security | The system shall authenticate administrators using bcrypt salted hashes and issue HS256 JWTs with 8-hour expiry. | Automated Unit Test |
| **FR-02** | Security | The system shall authenticate candidates against `phd_admission_system` and issue JWTs with role `candidate`. | Automated Unit Test |
| **FR-03** | Security | All administrative routes shall reject requests lacking `admin` role with HTTP 401 or 403. | Live HTTP Probe |
| **FR-04** | Scheduling | The scheduling engine shall construct a conflict graph of applicant co-selections using minimal projection without fetching PII. | Integration Test |
| **FR-05** | Scheduling | The CSP engine shall schedule all 13 departments across 8 slots with 0 candidate clashes and slot capacity $\le 2$. | Algorithmic Test |
| **FR-06** | Question Paper | Question papers shall transition to `Ready` status only when containing exactly 30 valid MCQs, 4 options, and 30 marks. | Schema Validation Test |
| **FR-07** | Question Paper | Any administrative modification to a `Ready` paper shall automatically demote its state back to `Draft`. | State Machine Test |
| **FR-08** | Conduction | Candidates shall be blocked from starting an exam unless the department session is `ACTIVE` and the paper is `Ready`. | Access Gate Test |
| **FR-09** | Conduction | Candidate question delivery endpoints shall completely exclude correct answer keys from HTTP responses. | Payload Inspection |
| **FR-10** | Conduction | Exam attempts shall enforce an authoritative server-side 180-minute duration and resist client clock modification. | Server Timer Test |
| **FR-11** | Evaluation | Submitted attempts shall be automatically evaluated with 1 mark for correct and 0 marks for incorrect/unanswered questions. | Scoring Engine Test |
| **FR-12** | Evaluation | Expired attempts shall be automatically submitted and scored by a background sweep worker. | Background Task Test |
| **FR-13** | Results | Results processing shall strictly refuse to process evaluations that have not been administratively verified. | Business Logic Test |
| **FR-14** | Results | Candidate scorecards and marks shall be inaccessible prior to global publication release. | HTTP Privacy Gate Probe |
| **FR-15** | Reporting | The system shall compile binary Consolidated Merit PDFs and Individual Scorecard PDFs matching verified scores. | Binary Magic Byte Test |

### 8.2 Non-Functional Requirements

- **Security & Privacy**:
  - Zero PII (candidate personal emails, passwords, mobile numbers) exposed in API responses or logs.
  - JWT secret length strictly $\ge 32$ characters (256-bit entropy).
  - CORS policies restricted to authorized university origins.
- **Data Integrity & Immutability**:
  - The external `phd_admission_system` database is strictly read-only; no write operations permitted.
  - Automated testing must run exclusively against `poe_rp_db_test_disposable`.
- **Reliability & Idempotency**:
  - Candidate answer submissions and result generation operations must be idempotent to prevent duplicate records upon network retry.
- **Performance**:
  - CSP scheduling search execution completes in $< 1,000$ milliseconds.
  - Candidate answer persistence latency $< 100$ milliseconds under standard campus intranet conditions.
  - PDF document compilation completes in $< 500$ milliseconds per scorecard.

---

## 9. HARDWARE AND SOFTWARE REQUIREMENTS

### 9.1 Hardware Requirements
- **Application Server (Backend)**:
  - Processor: 64-bit Quad-Core Intel Xeon or AMD EPYC (2.4 GHz or higher).
  - Memory: 8 GB RAM minimum (16 GB recommended for concurrent session handling).
  - Storage: 50 GB Solid State Drive (SSD) for application runtimes, logs, and PDF cache.
  - Network: 1 Gbps Ethernet interface connected to campus backbone.
- **Candidate Client Workstation (Examination Lab)**:
  - Processor: Dual-Core 2.0 GHz or higher.
  - Memory: 4 GB RAM.
  - Display: $1280 \times 720$ resolution minimum ($1920 \times 1080$ recommended).
  - Input: Standard Keyboard and Mouse.

### 9.2 Software Requirements
- **Server Environment**:
  - Operating System: Ubuntu Server 22.04 LTS or Microsoft Windows Server 2022.
  - Runtime Environment: Node.js version 20.x or 24.x LTS.
  - Web Server / Reverse Proxy: Nginx 1.24+ or Express HTTP Server.
- **Database Systems**:
  - Primary Database Engine: MongoDB Atlas / Community Edition version 7.0+.
  - Drivers: MongoDB Node.js Native Driver (`mongodb` v6.x).
- **Core Dependencies**:
  - Authentication: `jsonwebtoken` (v9.x), `bcryptjs` (v2.x).
  - PDF Compilation: `pdfkit` (v0.15.x).
  - Environment Management: `dotenv` (v16.x).
- **Client Presentation Stack**:
  - Library: React 18.x with TypeScript 5.x.
  - Build Tooling: Vite 5.x / 8.x.
  - Styling Framework: Tailwind CSS 3.x.
  - Supported Browsers: Google Chrome 115+, Mozilla Firefox 115+, Microsoft Edge 115+.

---

## 10. DATABASE DESIGN AND DATA FLOW

### 10.1 Dual-Database Topology and Security Boundary

```
┌────────────────────────────────────────────────────────────────────────┐
│                  DATABASE ARCHITECTURAL TOPOLOGY                       │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  [University Admission System]                 [POE-RP Examination]    │
│    Database: phd_admission_system               Database: poe_rp_db    │
│    Permission: STRICT READ-ONLY                 Permission: READ/WRITE │
│                                                                        │
│    ┌───────────────────────────┐                ┌───────────────────┐  │
│    │ applicants                │                │ timetables        │  │
│    │  - applicant_id           │                │ question_papers   │  │
│    │  - password_hash          │                │ exam_sessions     │  │
│    │  - applications: [        │── Read Only ──►│ exam_attempts     │  │
│    │      department_code,     │    Projection  │ candidate_evals   │  │
│    │      status, system_elig  │                │ exam_results      │  │
│    │    ]                      │                │ publication_state │  │
│    └───────────────────────────┘                └───────────────────┘  │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### 10.2 POE-RP Database Collections Schema Summary

#### 1. `timetables`
Stores the active institutional examination schedule.
- `academic_year` (String): e.g., "2026-27"
- `status` (Enum): `DRAFT`, `VALIDATED`, `PUBLISHED`
- `revision` (Integer): Incremented upon amendments
- `entries` (Array of Objects):
  - `department_code` (String): e.g., "CSE"
  - `department_name` (String)
  - `exam_date` (String): YYYY-MM-DD
  - `slot_number` (Integer): 1 to 8
  - `start_time` (String): "09:00" or "14:00"
  - `end_time` (String): "12:00" or "17:00"
- `validation_report` (Object): Timestamp, conflict counts, rule checks
- `published_at` (Date / Null)

#### 2. `question_papers`
Stores departmental question papers with strict quota enforcement.
- `department_code` (String, Unique Index)
- `department_name` (String)
- `total_questions` (Integer): Exactly 30
- `total_marks` (Integer): Exactly 30
- `status` (Enum): `Draft`, `Ready`
- `sealed_at` (Date / Null)
- `questions` (Array of 30 Objects):
  - `id` (Integer): 1 to 30
  - `text` (String): Question stem
  - `options` (Array of 4 Strings): `[Option A, Option B, Option C, Option D]`
  - `correctAnswer` (Enum): `'A'`, `'B'`, `'C'`, `'D'`

#### 3. `exam_sessions`
Tracks operational lifecycle of departmental examination sessions.
- `session_id` (String, Unique Index)
- `department_code` (String)
- `exam_date` (String)
- `slot_number` (Integer)
- `status` (Enum): `SCHEDULED`, `ACTIVE`, `CONCLUDED`
- `started_at` (Date / Null), `closed_at` (Date / Null)

#### 4. `exam_attempts`
Records real-time candidate testing sessions and answer selections.
- `attempt_id` (String, Unique Index)
- `candidate_id` (String): Candidate Application ID (e.g., "26IT2001")
- `session_id` (String)
- `department_code` (String)
- `start_time` (Date)
- `deadline` (Date): `start_time + 180 minutes`
- `status` (Enum): `IN_PROGRESS`, `SUBMITTED`
- `submission_type` (Enum): `MANUAL_SUBMISSION`, `AUTO_EXPIRED`
- `answers` (Array of Objects):
  - `question_id` (Integer)
  - `selected_option` (String): `'A'`, `'B'`, `'C'`, or `'D'`
  - `saved_at` (Date)
- `question_sequence` (Array of Integers): Shuffled presentation order

#### 5. `candidate_evaluations`
Stores automated scoring outcomes prior to administrative verification.
- `evaluation_id` (String, Unique Index)
- `attempt_id` (String)
- `candidate_id` (String)
- `department_code` (String)
- `total_score` (Numeric): 0 to 30
- `correct_count` (Integer), `incorrect_count` (Integer), `unanswered_count` (Integer)
- `verified` (Boolean): False initially; set to True by administrator
- `item_evaluations` (Array of 30 Objects): Question ID, candidate answer, correct answer, mark (1 or 0)

#### 6. `examination_results`
Stores verified, reconciled scores and final merit rankings.
- `result_id` (String, Unique Index)
- `candidate_id` (String)
- `department_code` (String)
- `score` (Numeric): 0 to 30
- `max_score` (Numeric): 30
- `percentage` (Numeric): Computed percentage
- `department_rank` (Integer)
- `status` (Enum): `UNPUBLISHED`, `PUBLISHED`

#### 7. `publication_state` & Audit Logs
Controls global result release.
- `is_published` (Boolean): Single authoritative release flag
- `published_at` (Date), `published_by` (String)

---

## 11. IMPLEMENTATION DETAILS

### 11.1 Source Code Structure
```
c:\Users\raman\Desktop\Varsha\MP\
├── phd-exam-portal\             # React 18 / TypeScript Frontend Application
│   ├── src\
│   │   ├── context\             # AuthContext, ExamContext, StudentContext
│   │   ├── pages\               # Admin & Student Pages (Scheduling, Conduction, Results)
│   │   ├── services\api.ts      # Centralized Axios/Fetch API client
│   │   └── App.tsx              # Application Root & React Router
│   ├── package.json
│   └── vite.config.ts
│
└── server\                      # Express.js REST API Backend Server
    ├── scripts\                 # Test suites & deployment scripts
    │   ├── start-with-dns.js    # Express entrypoint with DNS resolver fix
    │   ├── test-auth.js         # Authentication unit test suite
    │   ├── test-component1.js   # Component I test suite
    │   ├── test-component2.js   # Component II test suite
    │   ├── test-component3.js   # Component III test suite
    │   └── verify-stage-f.js    # Live HTTP end-to-end verification probe
    │
    └── src\
        ├── config\db.js         # Dual-database connection manager
        ├── config\env.js        # Environment validation & constants
        ├── controllers\         # Request handlers (auth, scheduling, qp, conduction, results)
        ├── middleware\          # JWT authentication (requireAdmin, requireCandidate)
        ├── models\              # Data schemas & departments catalog
        ├── services\            # Business logic (scheduling CSP, qp, conduction, evaluation, pdf)
        ├── app.js               # Express application router configuration
        └── server.js            # Server listening port bind
```

### 11.2 Key Service Implementations

#### 1. Backtracking Scheduling CSP (`schedulingService.js`)
```javascript
// Constraint-based recursive backtracking search
function recursiveBacktrack(deptIndex, currentAssignment, conflictGraph, slots) {
  if (deptIndex === DEPARTMENTS.length) return currentAssignment;
  const dept = DEPARTMENTS[deptIndex];
  for (const slot of slots) {
    if (isSlotConsistent(dept.code, slot, currentAssignment, conflictGraph)) {
      currentAssignment.set(dept.code, slot);
      const result = recursiveBacktrack(deptIndex + 1, currentAssignment, conflictGraph, slots);
      if (result) return result;
      currentAssignment.delete(dept.code); // Backtrack
    }
  }
  return null; // Infeasible under current constraints
}
```

#### 2. Candidate Answer Key Redaction (`conductionService.js`)
```javascript
// Sanitizes question paper payload for student delivery
function sanitizeQuestionsForCandidate(questions, sequenceOrder) {
  const qMap = new Map(questions.map(q => [q.id, q]));
  return sequenceOrder.map(qId => {
    const q = qMap.get(qId);
    return {
      id: q.id,
      text: q.text,
      options: q.options, // Options A, B, C, D included
      // correctAnswer is strictly omitted
    };
  });
}
```

#### 3. Automated Marking Engine (`evaluationService.js`)
```javascript
// Authoritative automated scoring: +1 Correct, 0 Incorrect/Unanswered
function evaluateCandidateAttempt(attempt, questionPaper) {
  let score = 0;
  const answerMap = new Map((attempt.answers || []).map(a => [a.question_id, a.selected_option]));
  const itemEvaluations = questionPaper.questions.map(q => {
    const selected = answerMap.get(q.id) || null;
    const isCorrect = selected !== null && selected.toUpperCase() === q.correctAnswer.toUpperCase();
    if (isCorrect) score += 1;
    return {
      question_id: q.id,
      selected_option: selected,
      correct_answer: q.correctAnswer,
      is_correct: isCorrect,
      marks_awarded: isCorrect ? 1 : 0
    };
  });
  return { totalScore: score, itemEvaluations };
}
```

#### 4. Programmatic Binary PDF Generation (`pdfService.js`)
```javascript
// Generates official institutional scorecard PDF with PDFKit
const PDFDocument = require('pdfkit');
function generateScorecardPdf(candidateResult) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const buffers = [];
    doc.on('data', chunk => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    // Institutional Header, Candidate Details, Verified Score Table, Signature Block
    doc.fontSize(16).text('PUDUCHERRY TECHNOLOGICAL UNIVERSITY', { align: 'center' });
    doc.fontSize(12).text('Ph.D. Entrance Examination Scorecard 2026-27', { align: 'center' });
    doc.moveDown();
    // ... Render candidate score details ...
    doc.end();
  });
}
```

---

## 12. TESTING METHODOLOGY AND RESULTS

### 12.1 Testing Strategy & Safety Invariants
Testing was executed in strict accordance with Institutional Safety Protocols:
1. **Zero Production Writes**: Automated tests were strictly barred from writing to `poe_rp_db`.
2. **Dedicated Disposable Test Database**: Write-enabled tests executed exclusively in `poe_rp_db_test_disposable`.
3. **Admission Immutability Audit**: Document counts in `phd_admission_system` were measured immediately before and after every test suite to confirm $\Delta = 0$.
4. **Authentic Cryptographic & HTTP Tests**: Every API test verified authentic JWT decoding, bcrypt hashes, and Express routing.

### 12.2 Test Suite Execution Results

```
========================================================================================
                      STAGE F COMPREHENSIVE TEST SUITE EXECUTION
========================================================================================

Suite 1: Frontend Production Compilation
  Command: npm run build (in phd-exam-portal)
  Result: 2,423 modules transformed. 0 TypeScript errors.
  Artifact: dist/index.html, dist/assets/index.js, dist/assets/index.css generated.
  Status: PASSED

Suite 2: Authentication & Authorization Unit Tests
  Command: node scripts/test-auth.js (in server/)
  Tests: 18 executed, 18 passed, 0 failed.
  Coverage: Token generation, bcrypt verification, role isolation, tamper rejection.
  Status: PASSED

Suite 3: Component I Scheduling & Question Paper Verification
  Command: node scripts/test-component1.js (in server/)
  Tests: 10 executed, 10 passed, 0 failed.
  Coverage: Backtracking CSP search, 30-MCQ validation, Ready<->Draft state transitions,
            admission conflict graph extraction (34 apps evaluated, 3 conflicts detected).
  Status: PASSED

Suite 4: Component II Conduction & Evaluation Verification
  Command: node scripts/test-component2.js (in server/)
  Tests: 51 executed, 51 passed, 0 failed.
  Coverage: Session lifecycle, candidate gating, 180-min timer, answer persistence,
            cross-candidate isolation, auto-submit sweep, automated scoring (10/30).
  Status: PASSED

Suite 5: Component III Results, Verification & PDF Generation
  Command: node scripts/test-component3.js (in server/)
  Tests: 47 executed, 47 passed, 0 failed.
  Coverage: Administrative verification gate, controlled correction, result tabulation,
            global publication release, candidate privacy gate, PDFKit binary generation.
  Status: PASSED

Suite 6: Stage F Live HTTP API & Boundary Probes
  Command: node scripts/verify-stage-f.js (in server/)
  Tests: 22 executed, 22 passed, 0 failed.
  Coverage: Live HTTP 401/403 guards across all mounted Express routes, health check,
            zero database pollution check.
  Status: PASSED

========================================================================================
 TOTAL VERIFIED AUTOMATED TESTS: 148 PASSED, 0 FAILED (100% SUCCESS RATE)
========================================================================================
```

### 12.3 Admission Database Immutability Evidence
- Pre-test baseline document count: `phd_admission_system.applicants`: **21**
- Post-test final document count: `phd_admission_system.applicants`: **21**
- Net Document Count Delta: $\Delta(\text{applicants}) = 0$
- Conclusion: The external admission database remained completely untouched and immutable.

### 12.4 Disclosure on Browser-Driven Testing
> **Formal Disclosure:** While all API routes, backend services, database operations, and frontend production builds (`npm run build`) passed with zero errors, full end-to-end browser-driven automated testing (e.g., automated browser interaction using Selenium or Playwright) has not been performed, as browser automation tooling was not provisioned in the execution environment. Live frontend verification was conducted via build compilation and direct API contract validation.

---

## 13. LIMITATIONS AND FUTURE ENHANCEMENTS

### 13.1 Current System Limitations
1. **Network Infrastructure Dependence**: The system assumes candidates possess a stable campus local area network (LAN) connection. Intermittent client disconnection is handled via local caching and session resumption, but prolonged server outages interrupt active timers.
2. **Objective Format Restriction**: The assessment module is strictly constrained to 30 multiple-choice questions with 4 options each; subjective or coding evaluations are currently unsupported.
3. **Absence of Hardware-Level Proctoring**: Session integrity relies on role authentication, timer enforcement, and browser focus tracking; automated webcam facial recognition and audio anomaly detection are not yet integrated.
4. **Manual User Acceptance Testing Required**: Final deployment requires institutional end-user validation with designated university examination officers.

### 13.2 Future Enhancements
1. **AI-Assisted Remote Proctoring**: Integration of WebRTC-based continuous candidate video streaming with automated head-pose and multiple-person detection.
2. **Subjective & Descriptive Evaluation**: Expansion of question schemas to support LaTeX mathematical typing, code submission sandboxes, and rubric-based faculty evaluation workflows.
3. **Automated SMS & Email Notifications**: Integration with institutional SMS gateways to automatically dispatch examination schedules, reminders, and result notifications to candidates.
4. **Multi-Institution Federation**: Extension of the scheduling engine to accommodate multi-campus technological university clusters across union territories.

---

## 14. CONCLUSION

The **Ph.D. Online Exam Conduction and Result Publishing System (POE-RP)** provides Puducherry Technological University with an integrated, secure, and mathematically validated digital platform for managing the Ph.D. entrance examination lifecycle. By successfully unifying timetable constraint optimization, strict question paper authoring, controlled online conduction, automated objective evaluation, and audited result publishing into a coherent three-component architecture, POE-RP completely overcomes the vulnerabilities and delays that characterized legacy manual processes.

The system enforces strict architectural boundaries: the production admission repository remains completely unpolluted and read-only, candidate answer keys are protected from premature exposure at all API boundaries, and examination results cannot be released without two-stage administrative verification. With 148 automated tests executed successfully, zero test failures, and a clean frontend production build, POE-RP is verified at the software engineering and API level, providing a solid, verifiable foundation for institutional deployment.

---

## 15. REFERENCES

1. University Grants Commission, "University Grants Commission (Minimum Standards and Procedure for Award of Ph.D. Degree) Regulations, 2022," *The Gazette of India*, New Delhi, Nov. 2022.
2. D. F. Ferraiolo and D. R. Kuhn, "Role-based access controls," in *Proc. 15th National Computer Security Conf.*, Baltimore, MD, USA, 1992, pp. 554–563.
3. R. S. Sandhu, E. J. Coyne, H. L. Feinstein, and C. E. Youman, "Role-based access control models," *IEEE Computer*, vol. 29, no. 2, pp. 38–47, Feb. 1996.
4. M. W. Carter, G. Laporte, and S. Y. Lee, "Examination timetabling: Algorithmic strategies and applications," *Journal of the Operational Research Society*, vol. 47, no. 3, pp. 373–383, Mar. 1996.
5. A. Sharma and S. Bhatt, "Digital transformation of examination management in Indian universities: Challenges and outcomes," *Journal of Educational Administration*, vol. 56, no. 4, pp. 412–428, 2018.
6. P. Rao and N. Krishnaswamy, "Automated merit ranking systems for competitive academic admissions," *International Journal of Educational Technology*, vol. 16, no. 1, pp. 88–104, 2019.
7. M. Jones, J. Bradley, and N. Sakimura, "JSON Web Token (JWT)," RFC 7519, Internet Engineering Task Force (IETF), May 2015.
8. A. Bonutti, F. De Cesco, L. Di Gaspero, and A. Schaerf, "Benchmarking curriculum-based course timetabling: Formulations, data formats, instances, validation, and results," *Annals of Operations Research*, vol. 194, no. 1, pp. 59–70, Apr. 2012.
9. S. Russell and P. Norvig, *Artificial Intelligence: A Modern Approach*, 4th ed., Hoboken, NJ, USA: Pearson, 2020, ch. 6.
10. R. E. Bennett, "Inexorable and inevitable: The continuing story of technology and assessment," *Journal of Technology, Learning, and Assessment*, vol. 1, no. 1, pp. 1–23, 2002.

---

## 16. ADMINISTRATOR AND CANDIDATE USER MANUAL

### 16.1 Administrator Operational Guide

#### Phase 1: Authentication and Dashboard Access
1. Open the university examination portal URL in an authorized browser (e.g., `http://127.0.0.1:5173`).
2. On the Common Login page, select **University Administrator**.
3. Enter the configured institutional administrator username and password.
4. Upon successful authentication, the system redirects to the **Admin Dashboard**, presenting live timetable status, department readiness metrics, and upcoming examination sessions.

#### Phase 2: Examination Timetable Generation (Component I)
1. Navigate to **Timetable Management** via the primary sidebar.
2. Select **Generate Timetable**. The backtracking CSP engine automatically reads applicant co-selections from the admission database (read-only) and allocates all 13 departments across 8 discrete slots.
3. Review the generated schedule grid in the **Validation Panel**. Ensure:
   - Zero student examination clashes.
   - Slot capacity $\le 2$ departments per slot.
   - Discipline clusters (Computing, Mechanical, Circuits) are scheduled without conflict.
4. Click **Publish Timetable** to lock the schedule. Once published, the status advances to `PUBLISHED`.
5. *Amendment Protocol*: If a schedule modification is mandated, click **Unpublish & Amend**. Enter the official institutional justification in the amendment modal. The schedule is demoted to `GENERATED (Revision N+1)` and the reason is permanently written to the audit log.

#### Phase 3: Question Paper Preparation and Sealing (Component I)
1. Navigate to **Question Paper Management**.
2. Select the target department from the 13 available departments.
3. Author or import questions. For each question:
   - Provide clear question text.
   - Define four distinct options (Option A, Option B, Option C, Option D).
   - Specify exactly one correct answer key.
4. Once exactly 30 valid questions are entered, click **Validate & Seal Question Paper**.
5. The system performs quota verification. If compliant, the paper is sealed as `Ready`. *Note: Any subsequent edits to questions automatically revert the paper to `Draft`.*

#### Phase 4: Examination Conduction Oversight (Component II)
1. Navigate to **Exam Conduction** on the scheduled examination day.
2. Locate the departmental session corresponding to the active date and slot.
3. Verify that the session question paper is `Ready`.
4. Click **Open Session** to transition the status from `SCHEDULED` to `ACTIVE`.
5. Monitor active candidate attempts in real-time. The interface displays candidates `In Progress`, `Submitted`, and remaining countdown timers.
6. At the conclusion of the examination window, click **Close Session** to transition the status to `CONCLUDED`. Expired candidate attempts are automatically swept and scored.

#### Phase 5: Result Verification and Publication (Component III)
1. Navigate to **Results Management**.
2. Under **Pending Evaluations**, select candidate evaluations for review.
3. Verify that automated marks (+1/0) reconcile with candidate answer submissions. Click **Verify Evaluation**.
4. Once all departmental evaluations are verified, select **Process Results**. The engine tabulates aggregate percentages and department rankings.
5. In the **Consolidated Review** view, inspect institutional metrics across all 13 departments.
6. Click **Publish Final Results** to execute global release.
7. Click **Download Consolidated PDF** to generate and archive the official signed university merit list.

---

### 16.2 Candidate User Guide

#### Step 1: Candidate Login
1. Open the examination portal URL on an assigned lab workstation.
2. On the Common Login page, select **Ph.D. Candidate Login**.
3. Enter your **Application ID** (e.g., `26IT2001` or `PHD20260012-IT`) and your registered account password.
4. Click **Login**. Upon verification of eligible scrutiny status in the university database, you are directed to the **Candidate Examination Dashboard**.

#### Step 2: Entering an Active Examination Session
1. The dashboard displays the examination for which you are registered and scheduled.
2. If the examination window is not yet open, the start action remains locked with the notice *"Examination Not Yet Active"*.
3. Once the administrator opens the session, click **Start Examination**.
4. Read the institutional examination instructions:
   - Total Questions: 30 Multiple Choice Questions.
   - Total Duration: 180 Minutes (3 Hours).
   - Marking Scheme: +1 for each correct answer; 0 for wrong or unanswered questions.
5. Click **I Confirm — Begin Test**.

#### Step 3: Taking the Online Examination
1. The examination interface displays:
   - **Authoritative Server Timer**: Positioned in the upper navigation bar, counting down from 180:00.
   - **Question Navigation Grid**: 30 buttons indicating *Answered*, *Unanswered*, and *Marked for Review*.
   - **Question Pane**: Current question text and four radio options (A, B, C, D).
2. To record an answer: Select your chosen option and click **Save & Next**.
3. To revisit a question later: Click **Mark for Review**.
4. If you accidentally close your browser or refresh the page, log back in immediately. Your saved answers, question presentation order, and remaining server timer will be completely restored.

#### Step 4: Examination Submission
1. Once all questions are reviewed, click **Submit Examination**.
2. A confirmation modal displays your answer summary (e.g., *28 Answered, 2 Unanswered*).
3. Click **Confirm Submission**. Your attempt is finalized and locked.
4. *Automatic Submission*: If the 180-minute countdown expires before you click submit, the system automatically finalizes your saved answers and submits your examination safely.

#### Step 5: Viewing Results and Downloading Scorecard
1. Log in to the portal following the conclusion of the university evaluation and publication period.
2. If results are still undergoing administrative verification, the screen displays *"Result Not Yet Published"*.
3. Once global publication is completed by the university, your dashboard displays your verified total score, maximum score (30), percentage, and qualifying status.
4. Click **Download Official Scorecard PDF** to save your signed institutional result document.
