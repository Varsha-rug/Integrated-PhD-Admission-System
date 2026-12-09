# POE-RP System Architecture and API Specification Reference

**Document Identifier:** PTU-POE-RP-ARCH-SPEC-V1  
**Project:** Ph.D. Online Exam Conduction and Result Publishing (POE-RP)  
**Institution:** Puducherry Technological University (PTU)  
**Security Classification:** Restricted — University Administrative & Academic Division  

---

## 1. Architectural Overview & Boundaries

The POE-RP platform separates concerns across two isolated database contexts:
- **Admission Database (`phd_admission_system`)**: Strictly read-only. Houses foundational applicant records (`applicants` collection) with embedded application arrays (`applications`). Accessed strictly via minimal cursor projections.
- **Examination Database (`poe_rp_db`)**: Dedicated operational database for all POE-RP state, timetables, question papers, sessions, attempts, evaluations, and publications.

```
+-------------------------------------------------------------------------+
|                         EXPRESS.JS REST API                             |
|                                                                         |
|  /api/auth/*              Authentication & Token Verification           |
|  /api/admission/*         Read-Only Applicant & Schema Probing          |
|  /api/scheduling/*        Timetable Generation & Publishing             |
|  /api/question-papers/*   Question Paper Management & Delivery Gate     |
|  /api/conduction/sessions Session Management (Admin)                    |
|  /api/student/exam/*      Exam Attempt & Answers (Candidate)            |
|  /api/results/*           Verification & Consolidated Results (Admin)   |
|  /api/student/results/*   Candidate Result & Scorecard PDF              |
+-------------------------------------------------------------------------+
```

---

## 2. Authentication & Authorization Middleware

### 2.1 JSON Web Token (JWT) Schema
- **Algorithm**: HS256
- **Secret Requirement**: `JWT_SECRET` environment variable with length $\ge 32$ characters (256-bit entropy).
- **Admin Payload**:
  ```json
  {
    "sub": "admin",
    "role": "admin",
    "iat": 1728739200,
    "exp": 1728768000
  }
  ```
- **Candidate Payload**:
  ```json
  {
    "sub": "26IT2001",
    "role": "candidate",
    "candidateId": "26IT2001",
    "departmentCode": "IT",
    "iat": 1728739200,
    "exp": 1728753600
  }
  ```

### 2.2 Middleware Implementations (`src/middleware/authMiddleware.js`)
- `requireAdmin(req, res, next)`:
  - Validates `Authorization: Bearer <token>`.
  - Verifies token signature and expiration.
  - Checks `req.auth.role === 'admin'`. Rejects candidate tokens with `403 Forbidden` (`FORBIDDEN`).
- `requireCandidate(req, res, next)`:
  - Validates `Authorization: Bearer <token>`.
  - Verifies token signature and expiration.
  - Checks `req.auth.role === 'candidate'`. Rejects admin tokens with `403 Forbidden` (`FORBIDDEN`).
  - Sets `req.auth.candidateId` and `req.auth.departmentCode`.

---

## 3. Complete API Endpoint Specification

### 3.1 Authentication Routes (`/api/auth`)

#### `POST /api/auth/admin/login`
- **Access**: Public
- **Request Body**:
  ```json
  {
    "username": "admin",
    "password": "<AdminPassword>"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "token": "<JWT_STRING>",
    "role": "admin",
    "expiresIn": "8h"
  }
  ```
- **Error Codes**: `400` (missing fields), `401` (invalid credentials), `503` (unconfigured credentials).

#### `POST /api/auth/candidate/login`
- **Access**: Public
- **Request Body**:
  ```json
  {
    "applicationId": "26IT2001",
    "password": "<CandidatePassword>"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "token": "<JWT_STRING>",
    "role": "candidate",
    "candidateId": "26IT2001",
    "departmentCode": "IT",
    "department": "Information Technology",
    "expiresIn": "4h"
  }
  ```
- **Error Codes**: `400` (missing fields), `401` (invalid ID or password), `403` (`APPLICATION_NOT_ELIGIBLE`).

#### `POST /api/auth/verify`
- **Access**: Bearer Token
- **Headers**: `Authorization: Bearer <token>`
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "role": "admin",
    "sub": "admin",
    "exp": 1728768000
  }
  ```
- **Error Codes**: `401` (no token, expired, or invalid signature).

---

### 3.2 Scheduling Routes (`/api/scheduling`)

#### `GET /api/scheduling/timetable`
- **Access**: Public / Read-Only
- **Description**: Returns active timetable and publishing status.
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "timetable": {
      "academicYear": "2026-27",
      "status": "PUBLISHED",
      "revision": 1,
      "entries": [
        {
          "departmentCode": "CSE",
          "departmentName": "Computer Science and Engineering",
          "examDate": "2026-09-12",
          "slotNumber": 1,
          "slotLabel": "Slot 1 (09:00 - 12:00)",
          "startTime": "09:00",
          "endTime": "12:00"
        }
      ]
    }
  }
  ```

#### `POST /api/scheduling/generate`
- **Access**: Admin (`requireAdmin`)
- **Query Parameter**: `?filter=VALID_STATUSES` (or `ELIGIBLE_ONLY`, `ALL`)
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "status": "VALIDATED",
    "timetable": { ... },
    "validation": {
      "valid": true,
      "candidateClashes": 0,
      "clusterClashes": 0,
      "capacityViolations": 0
    }
  }
  ```

#### `POST /api/scheduling/publish`
- **Access**: Admin (`requireAdmin`)
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "status": "PUBLISHED",
    "publishedAt": "2026-10-12T16:00:00.000Z"
  }
  ```

#### `POST /api/scheduling/unpublish-amend`
- **Access**: Admin (`requireAdmin`)
- **Request Body**:
  ```json
  {
    "amendmentReason": "Rescheduling ME session due to auditorium maintenance."
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "status": "GENERATED",
    "revision": 2,
    "message": "Timetable reverted to editable draft. Amendment log created."
  }
  ```

---

### 3.3 Question Paper Routes (`/api/question-papers`)

#### `GET /api/question-papers`
- **Access**: Admin (`requireAdmin`)
- **Description**: Retrieves summary list of all 13 departments (questions and answer keys omitted).

#### `GET /api/question-papers/:deptId`
- **Access**: Admin (`requireAdmin`)
- **Description**: Retrieves detailed question paper including questions, options, and answer keys.

#### `POST /api/question-papers/:deptId/questions`
- **Access**: Admin (`requireAdmin`)
- **Description**: Adds question to paper. Reverts status to `Draft`.

#### `POST /api/question-papers/:deptId/validate`
- **Access**: Admin (`requireAdmin`)
- **Description**: Validates exactly 30 MCQs, 4 options, 1 answer key, 30 marks. Transitions status to `Ready`.

#### `GET /api/question-papers/:deptId/candidate-delivery`
- **Access**: Candidate (`requireCandidate`)
- **Description**: Delivers randomized questions to authenticated candidate. Answer keys strictly redacted.

---

### 3.4 Conduction & Student Exam Routes

#### `POST /api/conduction/sessions/init`
- **Access**: Admin (`requireAdmin`)
- **Description**: Initializes 13 department sessions from published timetable in `SCHEDULED` status.

#### `POST /api/conduction/sessions/:sessionId/open`
- **Access**: Admin (`requireAdmin`)
- **Description**: Opens session (`SCHEDULED` $\rightarrow$ `ACTIVE`) if paper is sealed `Ready`.

#### `POST /api/conduction/sessions/:sessionId/close`
- **Access**: Admin (`requireAdmin`)
- **Description**: Concludes session (`ACTIVE` $\rightarrow$ `CONCLUDED`).

#### `GET /api/student/exam/available-session`
- **Access**: Candidate (`requireCandidate`)
- **Description**: Fetches candidate's assigned active session details.

#### `POST /api/student/exam/start-or-resume`
- **Access**: Candidate (`requireCandidate`)
- **Description**: Starts attempt or resumes existing attempt. Returns randomized questions without answer keys and authoritative remaining seconds.

#### `POST /api/student/exam/attempts/:attemptId/answers`
- **Access**: Candidate (`requireCandidate`)
- **Request Body**:
  ```json
  {
    "questionId": 5,
    "selectedOption": "B"
  }
  ```
- **Response `200 OK`**:
  ```json
  {
    "success": true,
    "savedAnswer": { "questionId": 5, "selectedOption": "B" }
  }
  ```

#### `POST /api/student/exam/attempts/:attemptId/submit`
- **Access**: Candidate (`requireCandidate`)
- **Description**: Finalizes examination (`SUBMITTED`) and triggers automated evaluation.

---

### 3.5 Result Processing & Publishing Routes

#### `GET /api/results/evaluations/pending`
- **Access**: Admin (`requireAdmin`)
- **Description**: Returns automated candidate evaluations requiring verification.

#### `POST /api/results/evaluations/:evaluationId/verify`
- **Access**: Admin (`requireAdmin`)
- **Description**: Marks evaluation as verified following audit check.

#### `POST /api/results/process`
- **Access**: Admin (`requireAdmin`)
- **Description**: Tabulates verified scores into `examination_results`. Refuses unverified records.

#### `GET /api/results/consolidated-review`
- **Access**: Admin (`requireAdmin`)
- **Description**: Provides institutional overview of all candidate scores and ranks.

#### `POST /api/results/publish`
- **Access**: Admin (`requireAdmin`)
- **Description**: Sets global `is_published = true`. Releases results.

#### `GET /api/results/consolidated-pdf`
- **Access**: Admin (`requireAdmin`)
- **Description**: Streams binary PDF of institutional merit list.

#### `GET /api/student/results/my-result`
- **Access**: Candidate (`requireCandidate`)
- **Description**: Returns candidate's own score after publication. Blocked (`403/404`) prior to publication.

#### `GET /api/student/results/scorecard-pdf`
- **Access**: Candidate (`requireCandidate`)
- **Description**: Streams candidate's signed individual scorecard PDF.
