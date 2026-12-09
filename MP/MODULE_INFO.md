# POE-RP (Ph.D. Online Examination & Result Publishing) — System Module Specification

---

## 1. Project Technology

- **Backend**:
  - Runtime: Node.js (v18.0.0+)
  - Web Framework: Express.js (v4.19.2)
  - Module System: CommonJS (`require` / `module.exports`)
  - Authentication: JWT (`jsonwebtoken` v9.0.3), Password Hashing (`bcryptjs` v3.0.3)
  - Database Driver: MongoDB Official Node Driver (`mongodb` v6.8.0)
  - Document & Media Generation: PDFKit (`pdfkit` v0.20.2), QR Code (`qrcode` v1.5.4)
  - Email Notification Services: Nodemailer (`nodemailer` v10.1.0), Resend API (`resend` v6.37.0)
- **Frontend**:
  - Framework: React 19 (`react` v19.2.8, `react-dom` v19.2.8)
  - Language: TypeScript (~6.0.2)
  - Build Tool / Bundler: Vite (v8.3.0)
  - Routing: React Router v7 (`react-router-dom` v7.18.3)
  - Styling: Tailwind CSS (v3.4.19) with PostCSS and Autoprefixer
  - Icons: Lucide React (`lucide-react` v1.45.0)
  - Client PDF Engine: jsPDF (`jspdf` v4.2.1, `jspdf-autotable` v5.0.8)
  - Date Utilities: date-fns (`date-fns` v4.4.0)

---

## 2. Frontend Folder Structure

```
phd-exam-portal/
├── public/
├── src/
│   ├── assets/
│   │   ├── hero.png
│   │   ├── ptu-logo.png
│   │   ├── ptu-logo-clean.png
│   │   └── vite.svg
│   ├── components/
│   │   ├── admin/
│   │   │   └── AdminRouteGuard.tsx
│   │   ├── candidates/
│   │   │   └── DepartmentCandidateEligibility.tsx
│   │   ├── dashboards/
│   │   │   ├── AdminMasterDashboard.tsx
│   │   │   ├── AssociateDeanDashboard.tsx
│   │   │   ├── DeptInchargeDashboard.tsx
│   │   │   ├── EntranceInchargeDashboard.tsx
│   │   │   └── ResearchDirectorDashboard.tsx
│   │   ├── evaluation/
│   │   │   └── EvaluationDetailModal.tsx
│   │   ├── layout/
│   │   │   ├── AppLayout.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   └── TopHeader.tsx
│   │   ├── reminders/
│   │   │   └── ReminderBanner.tsx
│   │   ├── results/
│   │   │   ├── ConsolidatedResultPreviewModal.tsx
│   │   │   └── ResultProcessingModal.tsx
│   │   ├── scheduling/
│   │   │   ├── ConfigurationCard.tsx
│   │   │   ├── DepartmentTable.tsx
│   │   │   ├── EditModal.tsx
│   │   │   ├── HallTicketManagementCard.tsx
│   │   │   ├── TimetablePreview.tsx
│   │   │   └── ValidationPanel.tsx
│   │   ├── student/
│   │   │   └── StudentProtectedRoute.tsx
│   │   └── ui/
│   │       ├── Button.tsx
│   │       ├── Modal.tsx
│   │       ├── PageHeader.tsx
│   │       ├── StatusBadge.tsx
│   │       ├── SummaryCard.tsx
│   │       └── Toast.tsx
│   ├── context/
│   │   ├── AuthContext.tsx
│   │   ├── ExamContext.tsx
│   │   └── StudentContext.tsx
│   ├── data/
│   │   ├── departments.ts
│   │   ├── mockConductionData.ts
│   │   ├── mockData.ts
│   │   ├── mockEvaluationData.ts
│   │   ├── mockResultProcessingData.ts
│   │   ├── questionBankData.ts
│   │   └── studentQuestions.ts
│   ├── hooks/
│   │   └── useToast.ts
│   ├── pages/
│   │   ├── CandidateAccess.tsx
│   │   ├── CommonLogin.tsx
│   │   ├── Dashboard.tsx
│   │   ├── EligibleCandidates.tsx
│   │   ├── EvaluationManagement.tsx
│   │   ├── ExamConduction.tsx
│   │   ├── ExamScheduling.tsx
│   │   ├── HallTicketVerification.tsx
│   │   ├── QuestionPaperManagement.tsx
│   │   ├── ResultPublishing.tsx
│   │   ├── Results.tsx
│   │   ├── Settings.tsx
│   │   ├── TimetableDetails.tsx
│   │   ├── rd/
│   │   │   ├── RDConsolidatedResults.tsx
│   │   │   ├── RDDepartmentResults.tsx
│   │   │   ├── RDMonitoring.tsx
│   │   │   ├── RDOverview.tsx
│   │   │   ├── RDQuestionPapers.tsx
│   │   │   ├── RDReports.tsx
│   │   │   └── RDTimetable.tsx
│   │   └── student/
│   │       ├── StudentExam.tsx
│   │       ├── StudentInstructions.tsx
│   │       ├── StudentLogin.tsx
│   │       ├── StudentResult.tsx
│   │       └── StudentSubmission.tsx
│   ├── services/
│   │   └── api.ts
│   ├── types/
│   │   └── index.ts
│   ├── utils/
│   │   └── pdfGenerator.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vercel.json
└── vite.config.ts
```

---

## 3. Backend Folder Structure

```
server/
├── scripts/
│   ├── check-cs-ece.js
│   ├── check-sessions-and-papers.js
│   ├── delete-department-marks-collections.js
│   ├── delete-exam-notcleared-collections.js
│   ├── fix-all-numeric-dept-id.js
│   ├── scan-numeric-dept-id.js
│   ├── sync-clearance-tables.js
│   ├── sync-workflow-states.js
│   └── test-workflow-status.js
├── src/
│   ├── assets/
│   │   └── ptu_logo.png
│   ├── config/
│   │   ├── db.js
│   │   ├── env.js
│   │   └── memoryMongo.js
│   ├── controllers/
│   │   ├── applicantController.js
│   │   ├── authController.js
│   │   ├── conductionController.js
│   │   ├── hallTicketController.js
│   │   ├── questionPaperController.js
│   │   ├── reminderController.js
│   │   ├── resultController.js
│   │   ├── schedulingController.js
│   │   └── settingsController.js
│   ├── middleware/
│   │   └── authMiddleware.js
│   ├── models/
│   │   ├── departmentsData.js
│   │   └── questionBankData.js
│   ├── routes/
│   │   ├── admissionRoutes.js
│   │   ├── authRoutes.js
│   │   ├── conductionRoutes.js
│   │   ├── hallTicketRoutes.js
│   │   ├── questionPaperRoutes.js
│   │   ├── reminderRoutes.js
│   │   ├── resultRoutes.js
│   │   ├── schedulingRoutes.js
│   │   ├── settingsRoutes.js
│   │   ├── studentExamRoutes.js
│   │   └── studentResultRoutes.js
│   ├── services/
│   │   ├── applicantService.js
│   │   ├── authService.js
│   │   ├── canExamMarksService.js
│   │   ├── clearanceMigrationService.js
│   │   ├── conductionService.js
│   │   ├── departmentDataService.js
│   │   ├── distributionService.js
│   │   ├── evaluationService.js
│   │   ├── hallTicketService.js
│   │   ├── notificationService.js
│   │   ├── pdfService.js
│   │   ├── questionPaperService.js
│   │   ├── reminderService.js
│   │   ├── resultService.js
│   │   ├── schedulingService.js
│   │   ├── settingsService.js
│   │   └── verificationService.js
│   ├── utils/
│   │   └── networkUtils.js
│   ├── app.js
│   └── server.js
├── .env.example
├── package.json
└── package-lock.json
```

---

## 4. Main Backend Entry Point

- **Entry Point File**: `server/src/server.js`
- **Application Factory**: `server/src/app.js`
- **Lifecycle Sequence**:
  1. Executes `server/src/config/env.js` to load `.env` and validate mandatory environment variables.
  2. Executes `connect()` from `server/src/config/db.js` to establish connection with MongoDB Atlas cluster (with local in-memory fallback for offline testing).
  3. Binds the Express app instance (`app.js`) to configured `HOST` (default `0.0.0.0`) and `PORT` (default `5000`).
  4. Initiates asynchronous background index creation for candidate marks and clearance collections.
  5. Registers process handlers for graceful shutdown (`SIGTERM`, `SIGINT`).

---

## 5. All API Endpoints with HTTP Methods and Their Purpose

### Health Check
- `GET /api/health` — System health check, service name, and timestamp.

### 5.1 Authentication (`/api/auth`)
- `POST /api/auth/admin/login` — Administrator & operational stakeholder login (Entrance In-charge, Research Director, Associate Deans, Dept In-charge).
- `POST /api/auth/candidate/login` — Candidate credential login using application ID/email and password.
- `POST /api/auth/candidate/access-token` — Candidate passwordless one-click token login.
- `POST /api/auth/candidate/change-password` — Candidate voluntary or first-login password update.
- `POST /api/auth/verify` — Validates existing Bearer JWT and extracts caller identity.

### 5.2 Admission & Applicants (`/api/admission`)
- `GET /api/admission/schema` — Inspects applicant collection field names (metadata only).
- `GET /api/admission/applicants` — Paginated list of candidate applications with projection limits.
- `GET /api/admission/eligible-candidates` — Department-wise eligible candidates sourced strictly from `phd_admission_system`.
- `GET /api/admission/count` — Aggregated count of candidate applications.

### 5.3 Examination Scheduling (`/api/scheduling`)
- `GET /api/scheduling/timetable` — Retrieves active timetable and revision history.
- `POST /api/scheduling/generate` — Generates optimized conflict-free examination timetable for 13 departments across 4 weekend sessions.
- `POST /api/scheduling/publish` — Publishes generated timetable and locks official schedule.
- `POST /api/scheduling/unpublish-amend` — Reverts published timetable to draft state for modifications with audit justification.
- `GET /api/scheduling/notifications` — Retrieves timetable email dispatch audit logs.
- `POST /api/scheduling/notifications/retry` — Retries timetable notification dispatch for failed recipients.
- `POST /api/scheduling/notifications/resend-all` — Triggers complete re-dispatch of timetable notices to examinees.

### 5.4 Question Paper Management (`/api/question-papers`)
- `GET /api/question-papers` — Dashboard summary of all 13 department question papers (questions redacted).
- `GET /api/question-papers/workflow/status` — Complete 13-department question paper lifecycle status.
- `GET /api/question-papers/workflow/audit` — Audit logs of question paper workflow transitions.
- `POST /api/question-papers/:deptId/finalize` — Finalizes draft question paper (Entrance In-Charge).
- `POST /api/question-papers/transfer-to-director` — Transfers finalized question papers to Research Director.
- `POST /api/question-papers/unsend-transfer` — Recalls transferred question papers back to Entrance In-Charge.
- `POST /api/question-papers/release-to-deans` — Releases question papers to Associate Deans (Research Director; 15 mins prior).
- `POST /api/question-papers/unsend-release` — Recalls released paper from Associate Deans.
- `POST /api/question-papers/forward-to-dept` — Forwards paper to Department In-Charge (Associate Dean; 5 mins prior).
- `POST /api/question-papers/unsend-forward` — Recalls forwarded paper from Department In-Charge.
- `GET /api/question-papers/safe-view/:deptId` — Gated role-based paper view with questions redacted until authorized window.
- `GET /api/question-papers/sessions/overview` — Overview of papers assigned to 4 weekend sessions.
- `GET /api/question-papers/sessions/:sessionSlotKey` — Retrieves Section A shared paper for session slot.
- `POST /api/question-papers/sessions/:sessionSlotKey/generate` — Generates Section A question paper for session slot.
- `POST /api/question-papers/sessions/:sessionSlotKey/regenerate` — Regenerates Section A question paper.
- `GET /api/question-papers/bank/analytics` — Question bank distribution, taxonomy, and difficulty analytics.
- `GET /api/question-papers/:deptId` — Full paper details with questions (Entrance In-Charge / Tech Admin only).
- `POST /api/question-papers/:deptId/questions` — Adds new question to department paper.
- `PUT /api/question-papers/:deptId/questions/:questionId` — Updates existing question.
- `POST /api/question-papers/:deptId/validate` — Validates 100-question rule compliance and seals paper as Ready.
- `GET /api/question-papers/:deptId/candidate-delivery` — Delivers randomized examination questions to candidate during active exam.

### 5.5 Examination Conduction (`/api/conduction/sessions`)
- `POST /api/conduction/sessions/initialize` — Generates active examination session instances from published timetable.
- `GET /api/conduction/sessions` — Retrieves list of examination sessions filtered by caller role/department.
- `GET /api/conduction/sessions/:sessionId` — Retrieves single session details.
- `POST /api/conduction/sessions/:sessionId/open` — Department In-Charge opens examination session for candidates.
- `POST /api/conduction/sessions/:sessionId/close` — Department In-Charge closes examination session.
- `GET /api/conduction/sessions/:sessionId/attendance` — Retrieves candidate attendance list for session.
- `POST /api/conduction/sessions/:sessionId/attendance` — Records candidate attendance status (`Present` / `Absent`).

### 5.6 Candidate Examination (`/api/student/exam`)
- `GET /api/student/exam/available-session` — Retrieves current active exam session for authenticated candidate.
- `POST /api/student/exam/start-or-resume` — Initiates exam attempt, establishes 120-minute countdown, delivers questions.
- `POST /api/student/exam/attempts/:attemptId/answers` — Auto-saves candidate responses during exam.
- `POST /api/student/exam/attempts/:attemptId/submit` — Final submission of exam attempt (manual or timer auto-submit).
- `GET /api/student/exam/attempts/:attemptId/status` — Retrieves remaining time, answer counts, and submission state.

### 5.7 Institutional Results & Publication (`/api/results`)
- `GET /api/results/workflow-state` — Retrieves global result workflow state.
- `GET /api/results/evaluations/pending` — Evaluated papers awaiting verification.
- `GET /api/results/evaluations/:evaluationId` — Detailed question-by-question candidate evaluation breakdown.
- `POST /api/results/evaluations/:evaluationId/draft` — Saves draft score evaluation.
- `POST /api/results/evaluations/:evaluationId/finalize` — Finalizes score evaluation (Entrance In-Charge).
- `POST /api/results/evaluations/:evaluationId/verify` — Approves and verifies candidate evaluation (Associate Dean).
- `POST /api/results/evaluations/:evaluationId/correct` — Modifies candidate evaluation with mandatory audit justification.
- `POST /api/results/mark-ready` — Flags all verified evaluations as Ready for Publishing (Entrance In-Charge).
- `POST /api/results/process` — Converts scores (150 $\rightarrow$ 30), generates ranks, updates clearance records.
- `POST /api/results/unprocess` — Reverts processed results back to verified state.
- `GET /api/results/consolidated-review` — Pre-publication ranking and statistical review.
- `GET /api/results/readiness` — Evaluates department publication readiness criteria.
- `GET /api/results/departments` — 13-department result summaries.
- `GET /api/results/departments/:departmentCode/cleared` — Cleared candidate results for department (score $> 60$).
- `GET /api/results/departments/:departmentCode/complete` — Complete candidate results for department (cleared + not cleared).
- `POST /api/results/migration/clearance-groups` — Migrates records into 26 department clearance collections.
- `GET /api/results/migration/clearance-groups/summary` — Summary metrics across all clearance collections.
- `DELETE /api/results/migration/department-marks-collections` — Drops deprecated intermediate marks collections.
- `DELETE /api/results/migration/legacy-not-cleared-collections` — Drops deprecated legacy collections.
- `GET /api/results/departments/:departmentCode/cleared-candidates` — Reads strictly from `cleared_exam_can_<dept>`.
- `GET /api/results/departments/:departmentCode/not-cleared-candidates` — Reads strictly from `not_cleared_exam_can_<dept>`.
- `POST /api/results/publish` — Publishes results independently by department or institution-wide.
- `POST /api/results/unpublish` — Revokes publication for department with audit justification.
- `GET /api/results/published-candidates` — Lists candidates whose results are officially published.
- `GET /api/results/consolidated-pdf` — Downloads official consolidated university result PDF.
- `GET /api/results/can-exam-marks` — Exports legacy output dataset.

### 5.8 Candidate Result Access (`/api/student/results`)
- `GET /api/student/results/my-result` — Authenticated candidate view of published result and rank.
- `GET /api/student/results/scorecard-pdf` — Downloads official digitally formatted candidate scorecard PDF.

### 5.9 Hall Tickets & Verification (`/api/hall-tickets`)
- `GET /api/hall-tickets/verify/:token` — Public QR code verification endpoint for invigilator scanning.
- `GET /api/hall-tickets/:hallTicketNumber/pdf` — Generates and streams official PDF Hall Ticket with QR code.
- `GET /api/hall-tickets/summary` — Candidate registration, hall ticket generation, and delivery metrics.
- `GET /api/hall-tickets` — Filtered list of all generated hall tickets.
- `GET /api/hall-tickets/dispatch-status/latest` — Status of the most recent email dispatch job.
- `GET /api/hall-tickets/dispatch-status/:jobId` — Progress of specific dispatch job.
- `GET /api/hall-tickets/test-smtp` — Validates live SMTP transport connectivity.
- `POST /api/hall-tickets/sync` — Synchronizes newly eligible applicants into candidate accounts.
- `POST /api/hall-tickets/generate` — Generates candidate credentials and hall tickets.
- `POST /api/hall-tickets/dispatch-notifications` — Dispatches hall tickets and credentials via email.
- `POST /api/hall-tickets/:hallTicketNumber/revoke` — Revokes hall ticket with administrative reason.
- `POST /api/hall-tickets/test-email` — Sends test hall ticket email with PDF attachment.
- `POST /api/hall-tickets/resend-notification` — Resends credentials and hall ticket to single candidate.
- `POST /api/hall-tickets/resend-all` — Triggers complete re-dispatch to all eligible candidates.
- `POST /api/hall-tickets/retry-notifications` — Retries delivery only to failed recipients.

### 5.10 Portal Settings (`/api/settings`)
- `GET /api/settings` — Retrieves current examination and system parameters.
- `PUT /api/settings/exam` — Updates academic year, exam duration, pass criteria, and release offsets.
- `PUT /api/settings/system` — Updates system parameters (maintenance mode, support email).

### 5.11 Operational Reminders (`/api/reminders`)
- `GET /api/reminders` — Lists operational reminders and deadlines for authenticated role.
- `GET /api/reminders/:sessionId` — Specific session countdown alerts (transfer, release, forward deadlines).

---

## 6. Request Body and Response Structure for Each API

### 6.1 Authentication

#### `POST /api/auth/admin/login`
- **Request Body**:
```json
{
  "username": "dean_circuit",
  "password": "Password123",
  "role": "associate_dean"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5c...",
  "role": "associate_dean",
  "roleName": "Associate Dean (Circuit)",
  "user": {
    "username": "dean_circuit",
    "role": "associate_dean",
    "assignedDepartments": ["EEE", "EIE", "ECE"]
  },
  "username": "dean_circuit",
  "expiresIn": "24h"
}
```

#### `POST /api/auth/candidate/login`
- **Request Body**:
```json
{
  "applicationId": "PHD20260001",
  "password": "CandidatePassword"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5c...",
  "role": "candidate",
  "expiresIn": "24h",
  "applicationId": "PHD20260001",
  "departmentCode": "IT",
  "department": "Information Technology",
  "year": "2026-27",
  "status": "ELIGIBLE",
  "eligibleApplications": []
}
```

#### `POST /api/auth/candidate/access-token`
- **Request Body**:
```json
{
  "token": "a1b2c3d4e5f6..."
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5c...",
  "role": "candidate",
  "expiresIn": "24h",
  "candidate": {
    "appId": "PHD20260001",
    "name": "Candidate Name",
    "departmentCode": "IT"
  }
}
```

#### `POST /api/auth/candidate/change-password`
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
```json
{
  "currentPassword": "OldPassword123",
  "newPassword": "NewStrongPassword123"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "message": "Password changed successfully."
}
```

#### `POST /api/auth/verify`
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**: `{}`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "role": "admin",
  "sub": "admin",
  "exp": 1793500000
}
```

---

### 6.2 Admission & Applicants

#### `GET /api/admission/schema`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "data": {
    "collectionName": "applicants",
    "totalSampled": 10,
    "fields": ["_id", "app_id", "dept_id", "name", "mail_id", "phone_no", "dept", "dept_code", "eligibility", "remarks", "pg_marks_20"]
  }
}
```

#### `GET /api/admission/applicants?department=IT&limit=50&skip=0`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "meta": {
    "collectionName": "applicants",
    "appliedFilter": { "dept_code": "IT" },
    "returnedCount": 24,
    "limit": 50,
    "skip": 0
  },
  "data": [
    {
      "app_id": "PHD20260007",
      "dept_id": "26IT1001",
      "name": "Candidate Name",
      "mail_id": "candidate@example.com",
      "phone_no": "9876543210",
      "dept": "Information Technology",
      "dept_code": "IT",
      "eligibility": "ELIGIBLE",
      "remarks": "Verified",
      "pg_marks_20": 17.5
    }
  ]
}
```

#### `GET /api/admission/eligible-candidates?department=IT`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "meta": {
    "collectionName": "eligible_candidates",
    "filter": { "dept_code": "IT" },
    "count": 24,
    "total": 24,
    "limit": 100,
    "skip": 0
  },
  "data": [
    {
      "app_id": "PHD20260007",
      "dept_id": "26IT1001",
      "name": "Candidate Name",
      "mail_id": "candidate@example.com",
      "phone_no": "9876543210",
      "dept": "Information Technology",
      "dept_code": "IT",
      "eligibility": "ELIGIBLE",
      "remarks": "Documents verified",
      "pg_marks_20": 17.5
    }
  ]
}
```

#### `GET /api/admission/count`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "data": {
    "collectionName": "applicants",
    "totalCount": 88
  }
}
```

---

### 6.3 Scheduling

#### `GET /api/scheduling/timetable`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "data": {
    "academicYear": "2026-27",
    "revision": 1,
    "status": "PUBLISHED",
    "publishedAt": "2026-10-31T08:00:00.000Z",
    "entries": [
      {
        "departmentId": 1,
        "departmentName": "Information Technology",
        "shortName": "IT",
        "date": "2026-09-27",
        "session": "AN",
        "startTime": "14:00",
        "endTime": "16:00",
        "candidateCount": 24
      }
    ]
  }
}
```

#### `POST /api/scheduling/generate`
- **Request Body**:
```json
{
  "replaceApproved": false,
  "config": {}
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "timetable": {
    "academicYear": "2026-27",
    "revision": 1,
    "status": "DRAFT",
    "entries": []
  },
  "validation": {
    "isValid": true,
    "hardRuleViolations": [],
    "softRuleWarnings": []
  }
}
```

#### `POST /api/scheduling/publish`
- **Request Body**: `{}`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "status": "PUBLISHED",
  "publishedAt": "2026-10-31T08:00:00.000Z",
  "publishedBy": "entrance_exam_incharge",
  "timetable": {}
}
```

#### `POST /api/scheduling/unpublish-amend`
- **Request Body**:
```json
{
  "amendmentReason": "Rescheduling due to administrative overlap"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "status": "DRAFT",
  "previousRevision": 1,
  "currentRevision": 2,
  "amendedAt": "2026-10-31T09:00:00.000Z"
}
```

---

### 6.4 Question Papers

#### `GET /api/question-papers/workflow/status`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "data": [
    {
      "departmentId": 4,
      "departmentCode": "ECE",
      "departmentName": "Electronics and Communication Engineering",
      "branchGroup": "circuit",
      "workflowState": "RELEASED_TO_ASSOCIATE_DEANS",
      "paperStatus": "Ready",
      "paperVersion": 1,
      "totalQuestions": 100,
      "sessionId": "SES-2026-09-26-SaturdayFN-D4",
      "sessionStatus": "SCHEDULED",
      "sessionDate": "2026-09-26",
      "sessionStartTime": "10:00",
      "transferredToDirectorAt": "2026-09-25T18:00:00.000Z",
      "releasedToDeansAt": "2026-09-26T09:45:00.000Z",
      "forwardedToDeptAt": null,
      "openedAt": null,
      "closedAt": null
    }
  ]
}
```

#### `POST /api/question-papers/release-to-deans`
- **Request Body**:
```json
{
  "sessionId": "SES-2026-09-26-SaturdayFN-D4",
  "isEmergencyOverride": true,
  "overrideReason": "Director authorization"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "sessionId": "SES-2026-09-26-SaturdayFN-D4",
  "departmentCode": "ECE",
  "workflowState": "RELEASED_TO_ASSOCIATE_DEANS",
  "releasedAt": "2026-09-26T09:45:00.000Z"
}
```

#### `POST /api/question-papers/forward-to-dept`
- **Request Body**:
```json
{
  "sessionId": "SES-2026-09-26-SaturdayFN-D4"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "sessionId": "SES-2026-09-26-SaturdayFN-D4",
  "departmentCode": "ECE",
  "workflowState": "FORWARDED_TO_DEPARTMENTS",
  "forwardedAt": "2026-09-26T09:55:00.000Z"
}
```

#### `GET /api/question-papers/:deptId/candidate-delivery`
- **Headers**: `Authorization: Bearer <candidate_token>`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "departmentCode": "IT",
  "totalQuestions": 100,
  "durationMinutes": 120,
  "questions": [
    {
      "questionId": "Q001",
      "section": "A",
      "text": "What is the primary function of an operating system?",
      "options": {
        "A": "Hardware abstraction",
        "B": "Word processing",
        "C": "Spreadsheet calculation",
        "D": "Power supply"
      },
      "marks": 1.5
    }
  ]
}
```

---

### 6.5 Conduction & Candidate Exam

#### `POST /api/conduction/sessions/:sessionId/open`
- **Request Body**:
```json
{
  "isEmergencyOverride": false
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "sessionId": "SES-2026-09-27-SundayAN-D1",
  "departmentCode": "IT",
  "status": "IN_PROGRESS",
  "openedAt": "2026-09-27T13:58:00.000Z"
}
```

#### `POST /api/conduction/sessions/:sessionId/attendance`
- **Request Body**:
```json
{
  "records": [
    { "candidateAppId": "PHD20260007", "status": "Present" },
    { "candidateAppId": "PHD20260008", "status": "Absent" }
  ]
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "updatedCount": 2
}
```

#### `POST /api/student/exam/start-or-resume`
- **Headers**: `Authorization: Bearer <candidate_token>`
- **Request Body**:
```json
{
  "sessionId": "SES-2026-09-27-SundayAN-D1"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "attemptId": "ATT-2026-PHD20260007",
  "status": "IN_PROGRESS",
  "startedAt": "2026-09-27T14:00:00.000Z",
  "expiresAt": "2026-09-27T16:00:00.000Z",
  "remainingSeconds": 7200,
  "answers": {}
}
```

#### `POST /api/student/exam/attempts/:attemptId/answers`
- **Headers**: `Authorization: Bearer <candidate_token>`
- **Request Body**:
```json
{
  "questionId": "Q001",
  "selectedOption": "A"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "attemptId": "ATT-2026-PHD20260007",
  "answeredCount": 1
}
```

#### `POST /api/student/exam/attempts/:attemptId/submit`
- **Headers**: `Authorization: Bearer <candidate_token>`
- **Request Body**:
```json
{
  "answers": {
    "Q001": "A",
    "Q002": "C"
  },
  "autoSubmitted": false
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "attemptId": "ATT-2026-PHD20260007",
  "status": "SUBMITTED",
  "submittedAt": "2026-09-27T15:45:00.000Z",
  "totalAnswered": 85
}
```

---

### 6.6 Result Processing & Publication

#### `POST /api/results/process`
- **Request Body**:
```json
{
  "candidateAppId": "PHD20260007"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "totalProcessed": 1,
  "processedCandidates": ["PHD20260007"],
  "timestamp": "2026-10-31T12:00:00.000Z"
}
```

#### `POST /api/results/publish`
- **Request Body**:
```json
{
  "departmentCode": "ECE",
  "approvalNote": "Approved for Circuit branch",
  "examination": "Ph.D. Entrance Examination 2026-27"
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "status": "PUBLISHED",
  "workflowStatus": "PUBLISHED",
  "isPublished": true,
  "academicYear": "2026-27",
  "publishedAt": "2026-11-03T17:53:22.730Z",
  "publishedBy": "dean_circuit",
  "totalPublished": 5,
  "publishedDepartments": ["ECE"],
  "publishedCandidates": ["PHD20260017", "PHD20260033"]
}
```

#### `GET /api/results/departments/:departmentCode/cleared-candidates`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "departmentCode": "ECE",
  "total": 2,
  "candidates": [
    {
      "app_id": "PHD20260017",
      "dept_id": "26ECE1001",
      "name": "Ishaan R",
      "mail_id": "ishaan@example.com",
      "phone_no": "9876543210",
      "eligibility": "ELIGIBLE",
      "remarks": "-",
      "dept": "Electronics and Communication Engineering",
      "dept_code": "ECE",
      "pg_marks_20": 16.5,
      "attendance": "Present",
      "exam_score": 20.8,
      "examinationScore150": 104,
      "isCleared": true,
      "resultStatus": "CLEARED"
    }
  ]
}
```

#### `GET /api/student/results/my-result`
- **Headers**: `Authorization: Bearer <candidate_token>`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "isPublished": true,
  "resultId": "RES-2026-PHD20260017",
  "candidateAppId": "PHD20260017",
  "departmentName": "Electronics and Communication Engineering",
  "departmentShortName": "ECE",
  "academicYear": "2026–27",
  "examinationScore150": 104,
  "convertedScore30": 20.8,
  "departmentRank": 1,
  "percentage": 69.33,
  "resultStatus": "CLEARED",
  "publishedAt": "2026-11-03T17:53:22.730Z"
}
```

---

### 6.7 Hall Tickets & Verification

#### `GET /api/hall-tickets/verify/:token`
- **Response Structure (200 OK)**:
```json
{
  "valid": true,
  "hallTicketNumber": "HT-2026-IT-1001",
  "appId": "PHD20260007",
  "candidateName": "Candidate Name",
  "departmentName": "Information Technology",
  "departmentCode": "IT",
  "examDate": "2026-09-27",
  "session": "AN",
  "startTime": "14:00",
  "endTime": "16:00",
  "venue": "Lab 1, Dept of Computer Science",
  "status": "VALID",
  "verificationTimestamp": "2026-09-27T13:45:00.000Z"
}
```

#### `POST /api/hall-tickets/generate`
- **Request Body**:
```json
{
  "revision": 1,
  "dispatchNotifications": false
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "message": "Candidate accounts and hall tickets generated successfully.",
  "generation": {
    "timetableRevision": 1,
    "totalEligibleCandidates": 88,
    "generatedHallTickets": 88,
    "createdAccounts": 88
  }
}
```

#### `POST /api/hall-tickets/dispatch-notifications`
- **Request Body**:
```json
{
  "channel": "EMAIL",
  "revision": 1,
  "forceResend": false
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "jobId": "JOB-1793500000",
  "channel": "EMAIL",
  "totalEligible": 88,
  "sentCount": 88,
  "failedCount": 0,
  "skippedCount": 0
}
```

---

### 6.8 Portal Settings

#### `GET /api/settings`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "data": {
    "examSettings": {
      "academicYear": "2026–27",
      "examinationName": "Ph.D. Entrance Examination",
      "examDurationMinutes": 120,
      "passScoreThreshold": 60,
      "rdReleaseOffsetMinutes": 20,
      "deanForwardOffsetMinutes": 5
    },
    "systemSettings": {
      "maintenanceMode": false,
      "contactSupportEmail": "ptuphdexamination@gmail.com"
    }
  }
}
```

#### `PUT /api/settings/exam`
- **Request Body**:
```json
{
  "examDurationMinutes": 120,
  "passScoreThreshold": 60,
  "rdReleaseOffsetMinutes": 20,
  "deanForwardOffsetMinutes": 5
}
```
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "message": "Examination settings saved successfully.",
  "data": {}
}
```

---

### 6.9 Operational Reminders

#### `GET /api/reminders`
- **Headers**: `Authorization: Bearer <operational_token>`
- **Response Structure (200 OK)**:
```json
{
  "success": true,
  "role": "research_director",
  "sessions": [
    {
      "sessionId": "SES-2026-09-26-SaturdayFN-D4",
      "departmentCode": "ECE",
      "status": "DUE",
      "action": "RELEASE_TO_DEANS",
      "deadline": "2026-09-26T09:45:00.000Z",
      "minutesRemaining": 15
    }
  ]
}
```

---

## 7. Database Name, Collection Names, and Field Structures

### Databases
1. **`phd_admission_system`** (Read-Only Source Database)
2. **`poe_rp_db`** (Primary POE-RP Operational Database)

---

### Collections in `phd_admission_system`

#### 1. `eligible_candidates` / `eligible_candidates_<dept>`
- `_id`: ObjectId
- `app_id`: String (e.g., `"PHD20260007"`)
- `dept_id`: String (e.g., `"26IT1001"`, `"26ECE1001"`, `"26CE1005"`)
- `name`: String
- `mail_id`: String
- `phone_no`: String
- `dept`: String
- `dept_code`: String
- `eligibility`: String (`"ELIGIBLE"`)
- `remarks`: String
- `pg_marks_20`: Number

---

### Collections in `poe_rp_db`

#### 1. `candidate_accounts`
- `_id`: ObjectId
- `candidateAppId`: String (unique index)
- `appId`: String
- `name`: String
- `candidateName`: String
- `email`: String
- `mailId`: String
- `departmentId`: Number
- `departmentName`: String
- `departmentCode`: String
- `passwordHash`: String (bcrypt hash)
- `temporaryPassword`: String
- `role`: String (`"candidate"`)
- `isPasswordChanged`: Boolean
- `mustChangePassword`: Boolean
- `createdAt`: Date
- `updatedAt`: Date

#### 2. `timetables`
- `_id`: ObjectId
- `academicYear`: String (`"2026-27"`)
- `revision`: Number
- `status`: String (`"DRAFT"` | `"PUBLISHED"`)
- `publishedAt`: Date
- `publishedBy`: String
- `replacedApproved`: Boolean
- `amendmentReason`: String
- `entries`: Array of Objects:
  - `departmentId`: Number
  - `departmentName`: String
  - `shortName`: String
  - `date`: String (`YYYY-MM-DD`)
  - `session`: String (`"FN"` | `"AN"`)
  - `startTime`: String (`"10:00"` | `"14:00"`)
  - `endTime`: String (`"12:00"` | `"16:00"`)
  - `candidateCount`: Number
- `createdAt`: Date
- `updatedAt`: Date

#### 3. `question_papers`
- `_id`: ObjectId
- `departmentId`: Number
- `departmentName`: String
- `departmentShortName`: String (e.g., `"IT"`, `"ECE"`, `"CSE"`)
- `status`: String (`"Draft"` | `"Ready"`)
- `version`: Number
- `workflowState`: String (`"DRAFT"` | `"FINALIZED"` | `"TRANSFERRED_TO_RESEARCH_DIRECTOR"` | `"RELEASED_TO_ASSOCIATE_DEANS"` | `"FORWARDED_TO_DEPARTMENTS"` | `"READY_TO_OPEN"` | `"IN_PROGRESS"` | `"CLOSED"`)
- `totalQuestions`: Number (100)
- `maxScore`: Number (150)
- `questions`: Array of Objects:
  - `questionId`: String
  - `text`: String
  - `options`: Object (`{ A, B, C, D }`)
  - `correctOption`: String (`"A"` | `"B"` | `"C"` | `"D"`)
  - `section`: String (`"A"` | `"B"`)
  - `marks`: Number (1.5)
- `sealedAt`: Date
- `transferredToDirectorAt`: Date
- `releasedToDeansAt`: Date
- `forwardedToDeptAt`: Date
- `createdAt`: Date
- `updatedAt`: Date

#### 4. `exam_sessions`
- `_id`: ObjectId
- `sessionId`: String (unique, e.g., `"SES-2026-09-27-SundayAN-D1"`)
- `departmentId`: Number
- `departmentName`: String
- `departmentShortName`: String
- `date`: String (`YYYY-MM-DD`)
- `session`: String (`"FN"` | `"AN"`)
- `startTime`: String (`"10:00"` | `"14:00"`)
- `endTime`: String (`"12:00"` | `"16:00"`)
- `status`: String (`"SCHEDULED"` | `"ACTIVE"` | `"CONCLUDED"`)
- `workflowState`: String (aligned with question paper distribution)
- `paperWorkflowState`: String
- `candidateCount`: Number
- `openedAt`: Date
- `openedBy`: String
- `closedAt`: Date
- `closedBy`: String
- `releasedToDeansAt`: Date
- `forwardedToDeptAt`: Date
- `createdAt`: Date
- `updatedAt`: Date

#### 5. `exam_attempts`
- `_id`: ObjectId
- `attemptId`: String (unique, e.g., `"ATT-2026-PHD20260007"`)
- `candidateAppId`: String
- `candidateName`: String
- `sessionId`: String
- `departmentId`: Number
- `departmentShortName`: String
- `status`: String (`"IN_PROGRESS"` | `"SUBMITTED"` | `"EXPIRED"`)
- `answers`: Object (key-value mapping: `questionId` $\rightarrow$ `selectedOption`)
- `startedAt`: Date
- `expiresAt`: Date
- `submittedAt`: Date
- `submissionType`: String (`"MANUAL"` | `"AUTO_EXPIRED"`)

#### 6. `candidate_evaluations`
- `_id`: ObjectId
- `evaluationId`: String (unique, e.g., `"EVAL-2026-PHD20260007"`)
- `attemptId`: String
- `candidateAppId`: String
- `candidateName`: String
- `sessionId`: String
- `departmentId`: Number
- `departmentName`: String
- `departmentShortName`: String
- `academicYear`: String (`"2026–27"`)
- `totalQuestions`: Number (100)
- `maxScore`: Number (150)
- `correctCount`: Number
- `incorrectCount`: Number
- `unansweredCount`: Number
- `sectionA`: Object (`{ score, maxScore }`)
- `sectionB`: Object (`{ score, maxScore }`)
- `totalScore`: Number (Score out of 150)
- `examinationScore150`: Number
- `convertedScore30`: Number (Score out of 30)
- `evaluationStatus`: String (`"Evaluated"` | `"Verified"`)
- `processingStatus`: String (`"Processed"` | `"Ready for Publishing"`)
- `verified`: Boolean
- `verifiedBy`: String
- `verifiedAt`: Date
- `verificationRemarks`: String
- `published`: Boolean
- `publishedAt`: Date
- `updatedAt`: Date

#### 7. `student_attendance`
- `_id`: ObjectId
- `sessionId`: String
- `candidateAppId`: String
- `departmentCode`: String
- `status`: String (`"Present"` | `"Absent"` | `"-"`)
- `markedAt`: Date
- `markedBy`: String

#### 8. `hall_tickets`
- `_id`: ObjectId
- `hallTicketNumber`: String (unique, e.g., `"HT-2026-IT-1001"`)
- `token`: String (unique secure QR token)
- `appId`: String
- `candidateName`: String
- `email`: String
- `phone`: String
- `departmentId`: Number
- `departmentName`: String
- `departmentCode`: String
- `examDate`: String
- `session`: String
- `startTime`: String
- `endTime`: String
- `venue`: String
- `qrCodeDataUrl`: String (base64 image data)
- `status`: String (`"VALID"` | `"REVOKED"`)
- `timetableRevision`: Number
- `generatedAt`: Date
- `emailSent`: Boolean
- `emailSentAt`: Date
- `emailMessageId`: String

#### 9. `hall_ticket_dispatch_jobs`
- `_id`: ObjectId
- `jobId`: String (unique, e.g., `"JOB-1793500000"`)
- `status`: String (`"PENDING"` | `"RUNNING"` | `"COMPLETED"` | `"FAILED"`)
- `channel`: String (`"EMAIL"` | `"WHATSAPP"`)
- `totalCount`: Number
- `processedCount`: Number
- `sentCount`: Number
- `failedCount`: Number
- `skippedCount`: Number
- `startedAt`: Date
- `completedAt`: Date
- `error`: String
- `recipients`: Array of recipient audit records

#### 10. `examination_results`
- `_id`: ObjectId
- `resultId`: String (unique, e.g., `"RES-2026-PHD20260007"`)
- `candidateAppId`: String
- `candidateName`: String
- `dept_id`: String (e.g., `"26IT1001"`)
- `attemptId`: String
- `sessionId`: String
- `departmentId`: Number
- `departmentName`: String
- `departmentShortName`: String
- `academicYear`: String
- `totalQuestions`: Number
- `maxScore`: Number (150)
- `totalScore`: Number
- `examinationScore150`: Number
- `convertedScore30`: Number
- `convertedScoreFormatted`: String
- `correctCount`: Number
- `incorrectCount`: Number
- `unansweredCount`: Number
- `percentage`: Number
- `percentageFormatted`: String
- `isCleared`: Boolean (true if score > 60)
- `resultStatus`: String (`"CLEARED"` | `"NOT_CLEARED"`)
- `departmentRank`: Number
- `verified`: Boolean
- `verifiedBy`: String
- `verifiedAt`: Date
- `published`: Boolean
- `publishedAt`: Date
- `updatedAt`: Date

#### 11. `department_complete_results`
- `_id`: ObjectId
- Comprehensive evaluated results record for all examinees per department containing identical schema to `examination_results` with full candidate demographics.

#### 12. `department_cleared_results`
- `_id`: ObjectId
- Stores records identical in structure to `department_complete_results`, but filtered strictly for examinees who cleared (`isCleared: true`, examination score $> 60$).

#### 13. `cleared_exam_can_<dept>` (13 Department Collections)
*(e.g., `cleared_exam_can_it`, `cleared_exam_can_cse`, `cleared_exam_can_ece`, `cleared_exam_can_eee`, `cleared_exam_can_me`, `cleared_exam_can_ce`, `cleared_exam_can_che`, `cleared_exam_can_cs`, `cleared_exam_can_mat`, `cleared_exam_can_phy`, `cleared_exam_can_chem`, `cleared_exam_can_eng`, `cleared_exam_can_eie`)*
- `_id`: ObjectId
- **Exact 15-Column Field Structure**:
  1. `app_id`: String (Application ID, e.g., `"PHD20260017"`)
  2. `dept_id`: String (Authoritative alphanumeric registration code, e.g., `"26ECE1001"`)
  3. `name`: String
  4. `mail_id`: String
  5. `phone_no`: String
  6. `eligibility`: String (`"ELIGIBLE"`)
  7. `remarks`: String
  8. `dept`: String
  9. `dept_code`: String
  10. `pg_marks_20`: Number
  11. `attendance`: String (`"Present"` | `"Absent"`)
  12. `exam_score`: Number (Converted score out of 30)
  13. `examinationScore150`: Number (Original score out of 150)
  14. `isCleared`: Boolean (`true`)
  15. `resultStatus`: String (`"CLEARED"`)

#### 14. `not_cleared_exam_can_<dept>` (13 Department Collections)
*(e.g., `not_cleared_exam_can_it`, `not_cleared_exam_can_cse`, etc.)*
- `_id`: ObjectId
- **Exact 15-Column Field Structure**:
  - Identical to `cleared_exam_can_<dept>`, but with:
    - `isCleared`: Boolean (`false`)
    - `resultStatus`: String (`"NOT_CLEARED"` or `"ABSENT"`)

#### 15. `department_publication_state`
- `_id`: ObjectId
- `departmentCode`: String
- `academicYear`: String
- `isPublished`: Boolean
- `publishedAt`: Date
- `publishedBy`: String
- `totalPublished`: Number
- `approvalNote`: String
- `updatedAt`: Date

#### 16. `publication_state`
- `_id`: ObjectId
- `academicYear`: String
- `examinationName`: String
- `isPublished`: Boolean
- `isBranchScoped`: Boolean
- `publishedAt`: Date
- `publishedBy`: String
- `approvalNote`: String
- `totalPublished`: Number
- `lastPublishedDepartments`: Array of Strings
- `updatedAt`: Date

#### 17. `result_workflow_state`
- `_id`: String (`"active_result_workflow"`)
- `academicYear`: String
- `status`: String (`"DRAFT"` | `"PROCESSED"` | `"READY_FOR_PUBLISHING"` | `"PUBLISHED"`)
- `publishedBy`: String
- `publishedAt`: Date
- `approvalNote`: String
- `totalPublished`: Number
- `lastPublishedDepartments`: Array of Strings
- `updatedAt`: Date

#### 18. Audit and Logging Collections
- **`publication_audit_logs`**: `_id, academicYear, action, publishedBy, approvalNote, totalPublished, publishedDepartments, publishedCandidates, timestamp`
- **`distribution_audit_logs`**: `_id, actor, role, action, departmentCode, sessionId, paperId, paperVersion, previousState, newState, isLate, submittedOnTime, isEmergencyOverride, overrideReason, timestamp`
- **`session_audit_logs`**: `_id, sessionId, action, actor, timestamp, details`
- **`notification_logs`**: `_id, channel, revision, candidateCount, successCount, failureCount, triggeredBy, timestamp, details`

#### 19. `portal_settings`
- `_id`: String (`"active_settings"`)
- `examSettings`: Object:
  - `academicYear`: String
  - `examinationName`: String
  - `examDurationMinutes`: Number
  - `passScoreThreshold`: Number (60)
  - `sectionAPercentage`: Number
  - `sectionBPercentage`: Number
  - `rdReleaseOffsetMinutes`: Number (20)
  - `deanForwardOffsetMinutes`: Number (5)
- `systemSettings`: Object:
  - `defaultRecordsPerPage`: Number
  - `enableRealtimeReminders`: Boolean
  - `maintenanceMode`: Boolean
  - `contactSupportEmail`: String
- `updatedAt`: Date
- `updatedBy`: String

---

## 8. Required Dependencies

### Backend Dependencies (`server/package.json`)
```json
{
  "dependencies": {
    "bcryptjs": "^3.0.3",
    "dotenv": "^16.4.5",
    "express": "^4.19.2",
    "jsonwebtoken": "^9.0.3",
    "mongodb": "^6.8.0",
    "nodemailer": "^10.1.0",
    "pdfkit": "^0.20.2",
    "qrcode": "^1.5.4",
    "resend": "^6.37.0"
  }
}
```

### Frontend Dependencies (`phd-exam-portal/package.json`)
```json
{
  "dependencies": {
    "date-fns": "^4.4.0",
    "jspdf": "^4.2.1",
    "jspdf-autotable": "^5.0.8",
    "lucide-react": "^1.45.0",
    "react": "^19.2.8",
    "react-dom": "^19.2.8",
    "react-router-dom": "^7.18.3"
  },
  "devDependencies": {
    "@types/node": "^24.13.4",
    "@types/react": "^19.2.18",
    "@types/react-dom": "^19.2.7",
    "@vitejs/plugin-react": "^6.1.1",
    "autoprefixer": "^10.5.6",
    "oxlint": "^1.81.0",
    "postcss": "^8.5.28",
    "tailwindcss": "^3.4.19",
    "typescript": "~6.0.2",
    "vite": "^8.3.0"
  }
}
```

---

## 9. Environment Variable Names

*(Strictly variable names and definitions — no secrets or production credentials included)*

### Backend Environment Variables (`server/.env`)
- `PORT` — Port number for the Express server (e.g., `5000`).
- `HOST` — Network bind address (e.g., `0.0.0.0` or `127.0.0.1`).
- `NODE_ENV` — Runtime environment (`development` | `production`).
- `MONGODB_URI` — MongoDB Atlas connection string URI.
- `ADMISSION_DB_NAME` — Read-only admission database name (`phd_admission_system`).
- `POERP_DB_NAME` — Primary POE-RP examination database name (`poe_rp_db`).
- `APPLICANT_SOURCE_COLLECTION` — Collection name for candidate records (`eligible_candidates` or `applicants`).
- `MAX_RECORDS_PER_REQUEST` — Maximum candidate records returned per query limit.
- `ADMISSION_APPLICATION_STATUS_FILTER` — Extraction filter mode (`VALID_STATUSES` | `ELIGIBLE_ONLY` | `ALL`).
- `JWT_SECRET` — Signing secret for JSON Web Tokens.
- `ADMIN_USERNAME` — Default system administrator username.
- `ADMIN_PASSWORD_HASH` — Bcrypt password hash for administrator account.
- `SMTP_HOST` — SMTP server hostname (e.g., `smtp.gmail.com`).
- `SMTP_PORT` — SMTP server port (e.g., `587`).
- `SMTP_SECURE` — Use TLS/SSL boolean flag (`true` | `false`).
- `SMTP_USER` — SMTP authentication username/email address.
- `SMTP_PASS` / `SMTP_PASSWORD` — SMTP authentication password or App Password.
- `SMTP_FROM` / `EMAIL_FROM` — Outgoing notification sender display header.
- `EMAIL_MOCK` — Boolean flag to bypass live email dispatch for testing (`true` | `false`).
- `FRONTEND_BASE_URL` — Origin URL for local frontend client (e.g., `http://localhost:5173`).
- `PUBLIC_FRONTEND_URL` — Public HTTPS deployment URL for candidate verification access (e.g., `https://poe-rp-new.onrender.com`).

### Frontend Environment Variables (`phd-exam-portal/.env`)
- `VITE_API_BASE_URL` — Optional custom backend API endpoint override (leave empty for automatic relative proxy).

---

## 10. Commands to Install Dependencies and Run the Project

### Prerequisites
- Node.js version 18.0.0 or higher.
- npm version 9.0.0 or higher.
- Internet connectivity for MongoDB Atlas access.

---

### Step 1: Install Backend Dependencies
```bash
cd server
npm install
```

### Step 2: Install Frontend Dependencies
```bash
cd ../phd-exam-portal
npm install
```

---

### Step 3: Run the Backend Server
```bash
cd server
# Production execution:
npm start

# Development execution with auto-restart:
npm run dev
```
*Backend runs by default at `http://localhost:5000`.*

---

### Step 4: Run the Frontend Application
```bash
cd phd-exam-portal
# Development server with Hot Module Replacement (HMR):
npm run dev

# Production build:
npm run build

# Preview production build:
npm run preview
```
*Frontend runs by default at `http://localhost:5173`.*

---

### Step 5: Single-Command Full-Stack Setup (From Project Root)
```bash
# Install both modules
npm --prefix server install
npm --prefix phd-exam-portal install

# Build frontend assets
npm --prefix phd-exam-portal run build

# Start backend server (serves both API and compiled portal)
npm --prefix server start
```
