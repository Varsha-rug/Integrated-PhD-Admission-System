# MODULE_INFO

## 1. Project Technology

- **Runtime & Language**: Node.js (CommonJS module standard)
- **Backend Framework**: Express.js
- **Frontend Architecture**: Vanilla JavaScript (ES6+), HTML5, CSS3 (Bootstrap & custom styles)
- **Primary Database**: SQLite3 (relational local database via `sqlite3` driver)
- **Secondary / External Database**: MongoDB (Atlas cloud cluster via official `mongodb` Node.js driver)
- **File Handling & Multipart Uploads**: Multer (disk storage engine saving files to `backend/uploads/`)
- **Email Service**: Nodemailer (Gmail SMTP integration for password reset OTPs)

---

## 2. Frontend Folder Structure

```
frontend/
├── css/
│   ├── dashboard.css
│   └── style.css
├── dashboards/
│   ├── admin_dashboard.html
│   ├── associate_dean_dashboard.html
│   ├── committee_dashboard.html
│   ├── consolidated_marks_dashboard.html
│   ├── course_registration.html
│   ├── coursework_registration.html
│   ├── external_expert_1_dashboard.html
│   ├── external_expert_2_dashboard.html
│   ├── hod_chairman_dashboard.html
│   ├── internal_expert_1_dashboard.html
│   ├── internal_expert_2_dashboard.html
│   ├── notifications.html
│   ├── qec_scrutinizer-dashboard.html
│   ├── rac_confirmation.html
│   ├── rac_registration.html
│   ├── research_director_dashboard.html
│   ├── scholar_dashboard.html
│   ├── scholar_details.html
│   ├── scholar_profile.html
│   ├── status.html
│   ├── supervisor_coursework_review.html
│   ├── supervisor_dashboard.html
│   ├── supervisor_dashboard_new.html
│   ├── upload_documents.html
│   ├── upload_initial_docs.html
│   └── validation.html
├── images/
│   └── PTU_logo.jpeg
├── js/
│   ├── admin.js
│   ├── api.js
│   ├── auth.js
│   ├── committee.js
│   ├── coursework_registration.js
│   ├── forgot_password.js
│   ├── login.js
│   ├── rac_coursework.js
│   ├── reset_password.js
│   ├── scholar.js
│   ├── supervisor.js
│   ├── upload_documents.js
│   └── validation.js
├── forgot_password.html
├── index.html
├── reset_password.html
├── test_api.html
├── test_suggest_coursework.html
└── verify_otp.html
```

---

## 3. Backend Folder Structure

```
backend/
├── config/
│   ├── db.js
│   └── mailer.js
├── controllers/
│   ├── adminController.js
│   ├── authController.js
│   ├── committeeController.js
│   ├── committeeMarksController.js
│   ├── emailController.js
│   ├── passwordController.js
│   ├── scholarController.js
│   ├── scholarProfileController.js
│   └── supervisorController.js
├── data/
│   ├── faculty-identifiers.js
│   └── faculty-specializations.js
├── routes/
│   ├── adminRoutes.js
│   ├── authRoutes.js
│   ├── committeeRoutes.js
│   ├── emailRoutes.js
│   ├── passwordRoutes.js
│   ├── scholarRoutes.js
│   ├── supervisorRoutes.js
│   └── testRoute
├── scripts/
│   ├── migrate-sqlite-to-mongodb.js
│   └── sync-eligible-candidates.js
├── services/
│   ├── eligible-candidate-accounts.js
│   ├── eligible-candidates.js
│   ├── rac-assignments.js
│   └── rac-faculty.js
├── test/
│   ├── database-integrity.test.js
│   ├── eligible-candidate-accounts.test.js
│   ├── eligible-candidate-pipeline.test.js
│   ├── eligible-candidates-sync.test.js
│   ├── eligible-candidates.test.js
│   ├── faculty-identifiers.test.js
│   ├── migration-mapping.test.js
│   ├── rac-assignments.test.js
│   └── rac-faculty.test.js
├── uploads/
├── .env
├── .env.example
├── .env.txt
├── add_missing_users.js
├── check_scholars.js
├── database.db
├── db.js
├── db_alter.js
├── debug_supervisor_routes.js
├── delete_db.js
├── emailTest.js
├── fix_scholar2.js
├── fix_supervisor_names.js
├── migrate_steps.js
├── package.json
├── package-lock.json
├── package.js
├── phd_flow_migration.js
├── server.js
├── subjects.json
├── test_assignment.js
├── test_flow.js
└── test_supervisor_cse_2.js

models/ (Shared Models Directory)
├── exammodel.js
└── usermodel.js
```

---

## 4. Main Backend Entry Point

- **File**: `PTU PHD QUALIFICATION PROCESS/backend/server.js`
- **Description**: Configures Express middleware (CORS, body-parser, static file serving for `uploads` and `frontend`), initializes and migrates database tables, synchronizes eligible candidate user accounts from the cache, mounts all API route handlers, and starts the HTTP server on `process.env.PORT || 5000`.

---

## 5. All API Endpoints with HTTP Methods and Their Purpose

### Authentication & Password Management
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticate users across all roles (scholar, supervisor, committee, admin, qec_scrutinizer, associate_dean, research_director, faculty) and disambiguate scholar department applications. |
| `POST` | `/api/auth/send-otp` | Generate and dispatch a 6-digit OTP to the user's email for password recovery. |
| `POST` | `/api/auth/verify-otp` | Validate the OTP provided by the user against the memory store. |
| `POST` | `/api/auth/reset-password` | Update the user's password following successful OTP verification. |
| `POST` | `/api/forgot-password` | Direct server route to trigger a password reset OTP email. |
| `POST` | `/api/verify-otp` | Direct server route to verify a password reset OTP. |
| `POST` | `/api/reset-password` | Direct server route to update the password. |

### Scholar Management & Workflows
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/scholar/dashboard` | Verify scholar dashboard availability. |
| `GET` | `/api/scholar/profile/:username` | Retrieve full scholar profile, registration data, and confirmed RAC details. |
| `POST` | `/api/scholar/profile` | Create or update a scholar profile record. |
| `PUT` | `/api/scholar/profile/:username` | Update an existing scholar profile record. |
| `POST` | `/api/scholar/register-courseworks` | Register 4 selected coursework subjects and faculty for a scholar. |
| `GET` | `/api/scholar/registered-courseworks/:username` | Fetch registered coursework subjects for a specific scholar. |
| `POST` | `/api/scholar/upload-document` | Upload an academic document (synopsis, certificate, etc.) with guide mapping. |
| `GET` | `/api/scholar/documents/:scholar_username` | List all documents uploaded by/for a specific scholar. |
| `DELETE` | `/api/scholar/document/:document_id` | Delete an uploaded document file and its corresponding database record. |
| `GET` | `/api/scholar/guide/:guide_username/documents` | Retrieve documents for all scholars assigned to a specific guide supervisor. |
| `GET` | `/api/scholar/guide/:guide_username/scholars` | List all scholars supervised by a specific guide. |
| `GET` | `/api/scholar/guide/:guide_username/scholar/:scholar_username` | Retrieve scholar profile and associated documents for an authorized guide. |
| `GET` | `/api/scholar/department/:department/scholars` | Retrieve all scholars belonging to a specific department. |
| `GET` | `/api/scholar/all/scholars` | Fetch all scholars with confirmed RAC status (for admin overview). |
| `POST` | `/api/scholar/submit-exam` | Submit PhD qualifying examination application title and domain. |
| `GET` | `/api/scholar/status/:username` | Fetch exam application status for a scholar. |
| `GET` | `/api/scholar/initial-document-details/:username` | Get supervisor-confirmed RAC coursework and Minutes of Meeting (MOM) file before document submission. |
| `POST` | `/api/scholar/upload-initial-docs` | Submit supervisor-confirmed RAC document details for scrutiny. |
| `GET` | `/api/scholar/coursework/:username` | Get assigned RAC coursework list and current submission/verification status. |
| `POST` | `/api/scholar/coursework/submit` | Submit marks, exam year, exam date, and certificate files for 4 RAC courses. |
| `POST` | `/api/scholar/upload-docs` | Submit coursework grades and calculate qualifying eligibility (JSON payload). |
| `POST` | `/api/scholar/upload-with-files` | Submit coursework grades, CGPA, and certificate files (Multipart payload). |
| `GET` | `/api/scholar/grades/:username` | Retrieve the latest uploaded coursework grades and eligibility for a scholar. |
| `GET` | `/api/scholar/uploads` | Fetch all scholar coursework uploads for a specific department. |
| `POST` | `/api/scholar/edit-upload` | Modify existing coursework marks and grades for a grade submission entry. |
| `POST` | `/api/scholar/submit-documents` | Submit coursework marks, grades, and documents for QEC qualifying validation. |
| `GET` | `/api/scholar/submission-status/:username` | Check document submission and validation status for a scholar. |
| `GET` | `/api/scholar/submissions-for-qec/:department` | Fetch pending document submissions for QEC evaluators of a department. |
| `GET` | `/api/scholar/validated-submissions-for-qec/:department` | Fetch completed validations for QEC evaluators of a department. |
| `PUT` | `/api/scholar/start-validation/:username` | Mark a scholar's document submission as "Validation On Process" by QEC. |
| `PUT` | `/api/scholar/complete-validation/:username` | Finalize QEC validation decision (Eligible/Not eligible) with validator notes. |
| `PUT` | `/api/scholar/update-courseworks/:username` | Update coursework marks, grades, and passing years by QEC evaluators. |
| `PUT` | `/api/scholar/consolidated-scores` | Save consolidated committee marks in document submissions. |
| `POST` | `/api/scholar/verify-docs` | QEC marks verification for scholar initial uploaded documents (Step 2). |
| `POST` | `/api/scholar/submit-interview-marks` | Submit interview marks (m1-m4) and calculate qualifying status (Step 3). |
| `POST` | `/api/scholar/schedule-dc` | Schedule Doctoral Committee (DC) meeting date, time, and venue (Step 5). |
| `POST` | `/api/scholar/finalize-coursework` | Finalize approved coursework subjects for a scholar (Step 8 & 9). |
| `POST` | `/api/scholar/final-approval` | Grant final administrative approval for coursework assignment (Step 10). |
| `POST` | `/api/scholar/upload-results` | Upload PhD qualification examination results (Step 11). |

### Supervisor & RAC Workflows
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supervisor/test` | Supervisor test endpoint. |
| `GET` | `/api/supervisor/dashboard` | Supervisor dashboard health check. |
| `GET` | `/api/supervisor/available-courses` | Retrieve the list of available academic subjects from `subjects.json`. |
| `GET` | `/api/supervisor/verify/:supervisor_username` | Verify supervisor identity, role, and department. |
| `GET` | `/api/supervisor/:supervisor_username/scholars` | Get all scholars assigned to a supervisor as guide. |
| `GET` | `/api/supervisor/:supervisor_username/department/:department/scholars` | Retrieve all scholars within the supervisor's department. |
| `GET` | `/api/supervisor/:supervisor_username/scholar/:scholar_username` | Retrieve scholar profile and documents for guide review. |
| `GET` | `/api/supervisor/:supervisor_username/view-scholar-card/:scholar_username` | Fetch full scholar card including profile, registered coursework, and files. |
| `GET` | `/api/supervisor/:supervisor_username/guide-students` | Get supervised scholars with their total uploaded document count. |
| `POST` | `/api/supervisor/suggest-courses` | Propose 4 coursework subjects for a scholar (Step 7). |
| `GET` | `/api/supervisor/rac/options/:supervisor_username` | Retrieve dropdown options for RAC panel creation (candidates, faculty, areas). |
| `POST` | `/api/supervisor/rac` | Submit Research Advisory Committee (RAC) panel nominations to Research Director. |
| `GET` | `/api/supervisor/rac/inbox/:associate_dean_username` | Get pending RAC panel submissions for an Associate Dean's department. |
| `POST` | `/api/supervisor/rac/select-members` | Associate Dean selects 1 parent and 1 other RAC member from nominations. |
| `GET` | `/api/rac/director/inbox/:director_username` | Get RAC submissions requiring Research Director approval or final sign-off. |
| `POST` | `/api/rac/director/review` | Research Director verifies RAC proposal or confirms final panel selection. |
| `GET` | `/api/supervisor/rac/confirmations/:supervisor_username` | Get approved RAC panels ready for supervisor course and credit assignment. |
| `GET` | `/api/supervisor/rac/assignments/:supervisor_username` | Get RAC assignment details for supervisor or faculty member. |
| `POST` | `/api/supervisor/rac/confirm` | Confirm 4 assigned coursework courses, credits, and upload Minutes of Meeting (MOM) PDF. |
| `GET` | `/api/supervisor/coursework/:supervisor_username` | Retrieve submitted scholar coursework marks and certificates awaiting verification. |
| `PUT` | `/api/supervisor/coursework/:submission_id/review` | Approve or request revision for submitted scholar coursework marks. |

### Committee & Evaluation
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/committee/dashboard` | Committee dashboard status check. |
| `POST` | `/api/committee/submit-interview-marks` | Enter selection interview marks for candidate scholars. |
| `GET` | `/api/committee/suggested-courseworks` | Fetch supervisor-suggested courseworks for committee evaluation. |
| `POST` | `/api/committee/coursework-decision` | Committee decision (`APPROVE` / `REQUEST_CHANGES`) on suggested coursework. |
| `POST` | `/api/committee/finalize-coursework` | Finalize approved coursework list. |
| `GET` | `/api/committee/scholars/:committee_role` | List all registered scholars along with marks submitted by a specific committee role. |
| `POST` | `/api/committee/submit-marks` | Insert or update evaluation marks and comments for a scholar by committee role. |
| `GET` | `/api/committee/consolidated-marks` | Retrieve all committee evaluations grouped by scholar for QEC Scrutinizer view. |
| `GET` | `/api/committee/scholar-marks/:scholar_username` | Retrieve marks and comments from all evaluators for a specific scholar. |
| `GET` | `/api/committee/statistics` | Compute scoring statistics (average, minimum, maximum, evaluator count) per scholar. |

### Administration
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard` | Admin dashboard verification endpoint. |
| `GET` | `/api/admin/all-scholars` | List all scholars and RAC assignment records for administration. |
| `POST` | `/api/admin/schedule-dc` | Admin scheduling of Doctoral Committee (DC) meetings. |
| `POST` | `/api/admin/final-approval` | Final administrative endorsement for PhD coursework progression. |

### Scrutinizer & System Health
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/scrutinizer/scholars/:dept` | Retrieve all submitted scholar grade entries for a department. |
| `GET` | `/api/test` | Backend connection and operational health check. |

---

## 6. Request Body and Response Structure for Each API

### Authentication & Password APIs

#### `POST /api/auth/login`
- **Request Body**:
  ```json
  {
    "username": "scholar1",
    "password": "ptu123",
    "role": "scholar",
    "profile_username": "REG-001" // optional, used when registration has multiple department applications
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Login successful",
      "username": "scholar1",
      "login_username": "REG-001",
      "role": "scholar",
      "department": "IT",
      "registration_number": "REG-001",
      "full_name": "Rahul Kumar",
      "department_application_id": "APP-IT-01"
    }
    ```
  - *Ambiguous Application Conflict (409)*:
    ```json
    {
      "requires_application_selection": true,
      "applications": [
        {
          "profile_username": "REG-001__IT__APP01",
          "department": "IT",
          "department_application_id": "APP01"
        }
      ]
    }
    ```
  - *Unauthorized (401)*:
    ```json
    { "error": "Invalid credentials" }
    ```

#### `POST /api/auth/send-otp` / `POST /api/forgot-password`
- **Request Body**:
  ```json
  {
    "username": "scholar1",
    "email": "user@example.com"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    { "message": "OTP sent to email" }
    ```
  - *Bad Request (400)*:
    ```json
    { "error": "All fields required" }
    ```

#### `POST /api/auth/verify-otp` / `POST /api/verify-otp`
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "otp": 123456
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    { "message": "OTP verified" }
    ```
  - *Error (400)*:
    ```json
    { "error": "Invalid OTP" } // or "OTP expired" or "OTP not found"
    ```

#### `POST /api/auth/reset-password` / `POST /api/reset-password`
- **Request Body**:
  ```json
  {
    "email": "user@example.com",
    "newPassword": "newSecurePassword123"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    { "message": "Password updated successfully" }
    ```

---

### Scholar APIs

#### `GET /api/scholar/profile/:username`
- **Params**: `username` (URL parameter)
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "id": 1,
      "username": "scholar1",
      "full_name": "Rahul Kumar",
      "registration_number": "REG-001",
      "department": "IT",
      "programme": "PhD",
      "broad_area": "Artificial Intelligence",
      "research_title": "Deep Learning for Healthcare",
      "guide_username": "supervisor_it_1",
      "course_1": "IT-AI-01",
      "course_1_name": "Deep Learning Architectures",
      "course_2": "IT-AI-02",
      "course_2_name": "Advanced Neural Networks",
      "course_3": "IT-AI-03",
      "course_3_name": "Computer Vision",
      "course_4": "IT-AI-04",
      "course_4_name": "Natural Language Processing",
      "registered_broad_area": "Artificial Intelligence",
      "rac_confirmation": { ... }
    }
    ```
  - *Not Found (404)*:
    ```json
    { "error": "Scholar profile not found" }
    ```

#### `POST /api/scholar/profile`
- **Request Body**:
  ```json
  {
    "username": "scholar1",
    "full_name": "Rahul Kumar",
    "registration_number": "REG-001",
    "department": "IT",
    "programme": "PhD",
    "broad_area": "Artificial Intelligence",
    "research_title": "Deep Learning for Healthcare",
    "guide_username": "supervisor_it_1"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Scholar profile created successfully",
      "scholar_id": 1,
      "guide_username": "supervisor_it_1"
    }
    ```

#### `POST /api/scholar/register-courseworks`
- **Request Body**:
  ```json
  {
    "scholar_username": "scholar1",
    "department": "IT",
    "broad_area": "Artificial Intelligence",
    "courseworks": [
      { "subjectId": "IT801", "subjectName": "Advanced Algorithms", "faculty": "Dr. V. Geetha" },
      { "subjectId": "IT802", "subjectName": "Machine Learning", "faculty": "Dr. S. Kanmani" },
      { "subjectId": "IT803", "subjectName": "Deep Neural Networks", "faculty": "Dr. M. Ezhilarasan" },
      { "subjectId": "IT804", "subjectName": "Research Methodology", "faculty": "Dr. Santhi Baskaran" }
    ]
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Courseworks registered successfully",
      "scholar_username": "scholar1",
      "department": "IT",
      "broad_area": "Artificial Intelligence"
    }
    ```

#### `POST /api/scholar/upload-document`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `scholar_username`: `"scholar1"`
  - `guide_username`: `"supervisor_it_1"`
  - `document_type`: `"synopsis"`
  - `document`: `<binary file>`
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Document uploaded successfully",
      "document_id": 12,
      "document_info": {
        "name": "synopsis.pdf",
        "path": "backend/uploads/1730700000-synopsis.pdf",
        "type": "synopsis",
        "size": "245.50 KB"
      }
    }
    ```

#### `POST /api/scholar/coursework/submit`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `username`: `"scholar1"`
  - `exam_date`: `"2026-05-15"`
  - `coursework_1_marks`: `85`, `coursework_1_year`: `2025`, `mark1`: `<file>`
  - `coursework_2_marks`: `78`, `coursework_2_year`: `2025`, `mark2`: `<file>`
  - `coursework_3_marks`: `92`, `coursework_3_year`: `2025`, `mark3`: `<file>`
  - `coursework_4_marks`: `88`, `coursework_4_year`: `2025`, `mark4`: `<file>`
- **Response Structure**:
  - *Success (201)*:
    ```json
    {
      "message": "Four-course results submitted to your supervisor for verification.",
      "status": "PENDING_SUPERVISOR_REVIEW"
    }
    ```

#### `POST /api/scholar/submit-documents`
- **Request Body**:
  ```json
  {
    "scholar_username": "scholar1",
    "scholar_name": "Rahul Kumar",
    "registration_no": "REG-001",
    "programme": "PhD",
    "exam_date": "2026-06-10",
    "fees_status": "paid",
    "department": "IT",
    "coursework_1_dept": "IT", "coursework_1_subject_id": "IT801", "coursework_1_subject": "Advanced Algorithms", "coursework_1_marks": 85, "coursework_1_grade": "A", "coursework_1_year": 2025,
    "coursework_2_dept": "IT", "coursework_2_subject_id": "IT802", "coursework_2_subject": "Machine Learning", "coursework_2_marks": 92, "coursework_2_grade": "S", "coursework_2_year": 2025,
    "coursework_3_dept": "IT", "coursework_3_subject_id": "IT803", "coursework_3_subject": "Deep Neural Networks", "coursework_3_marks": 78, "coursework_3_grade": "B", "coursework_3_year": 2025,
    "coursework_4_dept": "IT", "coursework_4_subject_id": "IT804", "coursework_4_subject": "Research Methodology", "coursework_4_marks": 88, "coursework_4_grade": "A", "coursework_4_year": 2025,
    "document_path": "uploads/consolidated_cert.pdf"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Documents submitted successfully for validation",
      "submitted_at": "2026-11-04T11:30:00.000Z",
      "eligibility_status": "Eligible"
    }
    ```

#### `PUT /api/scholar/complete-validation/:username`
- **Params**: `username` (URL parameter)
- **Request Body**:
  ```json
  {
    "eligibility": "Eligible",
    "qec_validated_by": "qec_it",
    "qec_notes": "All coursework documents verified against university records."
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Validation completed for scholar1",
      "eligibility_status": "Eligible",
      "validated_by": "qec_it"
    }
    ```

---

### Supervisor & RAC APIs

#### `POST /api/supervisor/rac`
- **Request Body**:
  ```json
  {
    "supervisor_username": "supervisor_it_1",
    "supervisor_name": "Dr. Sharma",
    "scholar_name": "Rahul Kumar",
    "registration_number": "REG-001",
    "gmail_id": "scholar1@example.com",
    "broad_area": "Artificial Intelligence",
    "supervisor_designation": "Associate Professor",
    "co_supervisor_name": "Dr. A. Verma",
    "co_supervisor_institute": "IIT Madras",
    "co_supervisor_designation": "Professor",
    "parent_rac1": "Dr. V. Geetha",
    "parent_rac2": "Dr. S. Kanmani",
    "parent_rac3": "Dr. M. Ezhilarasan",
    "other_rac1": "Dr. E. Ilavarasan",
    "other_rac2": "Dr. K. Vivekanandan",
    "other_rac3": "Dr. N. Sreenath"
  }
  ```
- **Response Structure**:
  - *Success (201)*:
    ```json
    {
      "message": "RAC proposal submitted for Research Director verification",
      "id": 5,
      "recipient_username": "research_director",
      "status": "PENDING_DIRECTOR"
    }
    ```

#### `POST /api/supervisor/rac/select-members`
- **Request Body**:
  ```json
  {
    "associate_dean_username": "associate_dean_it",
    "submission_id": 5,
    "selected_parent_rac": "Dr. V. Geetha",
    "selected_other_rac": "Dr. E. Ilavarasan"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Selected members sent to Research Director for verification",
      "id": 5,
      "status": "PENDING_DIRECTOR_FINAL"
    }
    ```

#### `POST /api/rac/director/review`
- **Request Body**:
  ```json
  {
    "director_username": "research_director",
    "submission_id": 5,
    "decision": "APPROVE_TO_DEAN" // or "VERIFY_AND_SEND"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "RAC verified and sent to the department Associate Dean",
      "id": 5,
      "recipient_username": "associate_dean_it"
    }
    ```

#### `POST /api/supervisor/rac/confirm`
- **Content-Type**: `multipart/form-data`
- **Fields**:
  - `supervisor_username`: `"supervisor_it_1"`
  - `submission_id`: `5`
  - `course_code_1`: `"IT-AI-01"`, `course_subject_1`: `"Deep Learning"`, `course_credit_1`: `4`
  - `course_code_2`: `"IT-AI-02"`, `course_subject_2`: `"Machine Learning"`, `course_credit_2`: `4`
  - `course_code_3`: `"IT-AI-03"`, `course_subject_3`: `"Computer Vision"`, `course_credit_3`: `3`
  - `course_code_4`: `"IT-AI-04"`, `course_subject_4`: `"NLP"`, `course_credit_4`: `3`
  - `mom_file`: `<Minutes of Meeting PDF>`
- **Response Structure**:
  - *Success (201)*:
    ```json
    {
      "message": "RAC confirmation sent successfully",
      "id": 5
    }
    ```

#### `PUT /api/supervisor/coursework/:submission_id/review`
- **Params**: `submission_id` (URL parameter)
- **Request Body**:
  ```json
  {
    "supervisor_username": "supervisor_it_1",
    "decision": "APPROVED", // or "REVISION_REQUESTED"
    "notes": "Verified against original certificates."
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Coursework verified successfully.",
      "status": "APPROVED"
    }
    ```

---

### Committee & Evaluation APIs

#### `POST /api/committee/submit-marks`
- **Request Body**:
  ```json
  {
    "scholar_username": "scholar1",
    "marks": 88.5,
    "comments": "Strong domain knowledge and viable methodology.",
    "committee_member_username": "internal_expert_1",
    "committee_member_role": "internal_expert_1",
    "committee_member_name": "Internal Expert 1"
  }
  ```
- **Response Structure**:
  - *Success (200)*:
    ```json
    {
      "message": "Marks submitted successfully",
      "id": 1
    }
    ```

#### `GET /api/committee/consolidated-marks`
- **Response Structure**:
  - *Success (200)*:
    ```json
    [
      {
        "scholar_username": "scholar1",
        "scholar_name": "Rahul Kumar",
        "registration_no": "REG-001",
        "department": "IT",
        "marks_by_role": {
          "internal_expert_1": {
            "marks": 88.5,
            "comments": "Strong methodology",
            "updated_at": "2026-11-04 11:30:00"
          },
          "hod_chairman": {
            "marks": 84.0,
            "comments": "Approved",
            "updated_at": "2026-11-04 11:35:00"
          }
        }
      }
    ]
    ```

#### `GET /api/committee/statistics`
- **Response Structure**:
  - *Success (200)*:
    ```json
    [
      {
        "scholar_username": "scholar1",
        "scholar_name": "Rahul Kumar",
        "registration_no": "REG-001",
        "department": "IT",
        "average_marks": 86.25,
        "min_marks": 84.0,
        "max_marks": 88.5,
        "total_evaluators": 2
      }
    ]
    ```

---

## 7. Database Name, Collection/Table Names and Field Structures

### A. Primary Relational Database: SQLite (`database.db`)

#### 1. `users`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `username` | TEXT | UNIQUE |
| `password` | TEXT | |
| `role` | TEXT | |
| `department` | TEXT | NULLABLE |
| `full_name` | TEXT | |

#### 2. `scholars`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `username` | TEXT | UNIQUE |
| `full_name` | TEXT | |
| `registration_number` | TEXT | |
| `department_application_id` | TEXT | |
| `department` | TEXT | |
| `programme` | TEXT | |
| `broad_area` | TEXT | |
| `research_title` | TEXT | |
| `guide_username` | TEXT | |
| `document_status` | TEXT | DEFAULT 'None' |
| `qec_remark` | TEXT | |
| `interview_status` | TEXT | DEFAULT 'None' |
| `interview_marks_m1` | REAL | DEFAULT 0 |
| `interview_marks_m2` | REAL | DEFAULT 0 |
| `interview_marks_m3` | REAL | DEFAULT 0 |
| `interview_marks_m4` | REAL | DEFAULT 0 |
| `average_marks` | REAL | DEFAULT 0 |
| `dc_status` | TEXT | DEFAULT 'None' |
| `coursework_status` | TEXT | DEFAULT 'None' |
| `overall_status` | TEXT | DEFAULT 'Initial' |
| `course_1` | TEXT | |
| `course_2` | TEXT | |
| `course_3` | TEXT | |
| `course_4` | TEXT | |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

#### 3. `scholar_documents`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `scholar_username` | TEXT | REFERENCES scholars(username) |
| `guide_username` | TEXT | |
| `document_name` | TEXT | |
| `document_path` | TEXT | |
| `document_type` | TEXT | |
| `file_size` | TEXT | |
| `uploaded_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

#### 4. `scholar_coursework_registrations`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `scholar_username` | TEXT | UNIQUE |
| `department` | TEXT | |
| `broad_area` | TEXT | |
| `coursework_1_subject_id` | TEXT | |
| `coursework_1_subject` | TEXT | |
| `coursework_1_faculty` | TEXT | |
| `coursework_2_subject_id` | TEXT | |
| `coursework_2_subject` | TEXT | |
| `coursework_2_faculty` | TEXT | |
| `coursework_3_subject_id` | TEXT | |
| `coursework_3_subject` | TEXT | |
| `coursework_3_faculty` | TEXT | |
| `coursework_4_subject_id` | TEXT | |
| `coursework_4_subject` | TEXT | |
| `coursework_4_faculty` | TEXT | |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

#### 5. `scholar_grades`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `scholar_username` | TEXT | |
| `scholar_name` | TEXT | |
| `regNo` | TEXT | |
| `programme` | TEXT | |
| `exam_date` | TEXT | |
| `main_dept` | TEXT | |
| `subject1_dept`, `subject1_id`, `subject1_name` | TEXT | |
| `subject1_marks` | REAL | |
| `subject1_grade` | TEXT | |
| `subject1_markfile` | TEXT | |
| `subject2_dept`, `subject2_id`, `subject2_name` | TEXT | |
| `subject2_marks` | REAL | |
| `subject2_grade` | TEXT | |
| `subject2_markfile` | TEXT | |
| `subject3_dept`, `subject3_id`, `subject3_name` | TEXT | |
| `subject3_marks` | REAL | |
| `subject3_grade` | TEXT | |
| `subject3_markfile` | TEXT | |
| `subject4_dept`, `subject4_id`, `subject4_name` | TEXT | |
| `subject4_marks` | REAL | |
| `subject4_grade` | TEXT | |
| `subject4_markfile` | TEXT | |
| `cgpa` | REAL | |
| `eligible` | INTEGER | DEFAULT 0 |
| `created_at` | DATETIME | DEFAULT (datetime('now')) |

#### 6. `document_submissions`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `scholar_username` | TEXT | UNIQUE |
| `scholar_name` | TEXT | |
| `registration_no` | TEXT | |
| `programme` | TEXT | |
| `exam_date` | TEXT | |
| `fees_status` | TEXT | |
| `department` | TEXT | |
| `coursework_1_dept`, `coursework_1_subject_id`, `coursework_1_subject` | TEXT | |
| `coursework_1_marks` | INTEGER | |
| `coursework_1_grade` | TEXT | |
| `coursework_1_year` | INTEGER | |
| `coursework_2_dept`, `coursework_2_subject_id`, `coursework_2_subject` | TEXT | |
| `coursework_2_marks` | INTEGER | |
| `coursework_2_grade` | TEXT | |
| `coursework_2_year` | INTEGER | |
| `coursework_3_dept`, `coursework_3_subject_id`, `coursework_3_subject` | TEXT | |
| `coursework_3_marks` | INTEGER | |
| `coursework_3_grade` | TEXT | |
| `coursework_3_year` | INTEGER | |
| `coursework_4_dept`, `coursework_4_subject_id`, `coursework_4_subject` | TEXT | |
| `coursework_4_marks` | INTEGER | |
| `coursework_4_grade` | TEXT | |
| `coursework_4_year` | INTEGER | |
| `document_path` | TEXT | |
| `validation_status` | TEXT | DEFAULT 'Validation pending' |
| `eligibility_status` | TEXT | DEFAULT 'Not eligible' |
| `qec_validated_by` | TEXT | |
| `qec_notes` | TEXT | |
| `submitted_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| `validated_at` | DATETIME | |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| `chairman_marks` | INTEGER | |
| `internal_expert_1_marks` | INTEGER | |
| `internal_expert_2_marks` | INTEGER | |
| `supervisor_marks` | INTEGER | |

#### 7. `exam_confirmation`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `scholar_username` | TEXT | |
| `exam_title` | TEXT | |
| `subject` | TEXT | |
| `supervisor_status` | TEXT | DEFAULT 'PENDING' |
| `committee_status` | TEXT | DEFAULT 'PENDING' |
| `admin_status` | TEXT | DEFAULT 'PENDING' |
| `created_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

#### 8. `committee_marks`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `scholar_username` | TEXT | NOT NULL |
| `scholar_name` | TEXT | |
| `registration_no` | TEXT | |
| `department` | TEXT | |
| `committee_member_username` | TEXT | NOT NULL |
| `committee_member_role` | TEXT | NOT NULL |
| `committee_member_name` | TEXT | |
| `marks` | REAL | DEFAULT 0 |
| `comments` | TEXT | |
| `submitted_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| *Constraints* | | `UNIQUE(scholar_username, committee_member_role)` |

#### 9. `rac_submissions`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `supervisor_username` | TEXT | NOT NULL |
| `supervisor_name` | TEXT | NOT NULL |
| `supervisor_department` | TEXT | NOT NULL |
| `scholar_name` | TEXT | NOT NULL |
| `registration_number` | TEXT | |
| `gmail_id` | TEXT | NOT NULL |
| `broad_area` | TEXT | NOT NULL |
| `supervisor_designation` | TEXT | NOT NULL |
| `co_supervisor_name` | TEXT | NOT NULL |
| `co_supervisor_institute` | TEXT | NOT NULL |
| `co_supervisor_designation` | TEXT | NOT NULL |
| `parent_rac1`, `parent_rac2`, `parent_rac3` | TEXT | NOT NULL |
| `other_rac1`, `other_rac2`, `other_rac3` | TEXT | NOT NULL |
| `selected_parent_rac` | TEXT | |
| `selected_other_rac` | TEXT | |
| `selected_by` | TEXT | |
| `selected_at` | TEXT / DATETIME | |
| `director_verified_by` | TEXT | |
| `director_verified_at` | TEXT / DATETIME | |
| `mom_file` | TEXT | |
| `course_code`, `course_subject` | TEXT | |
| `course_code_1`, `course_subject_1`, `course_credit_1` | TEXT, TEXT, REAL | |
| `course_code_2`, `course_subject_2`, `course_credit_2` | TEXT, TEXT, REAL | |
| `course_code_3`, `course_subject_3`, `course_credit_3` | TEXT, TEXT, REAL | |
| `course_code_4`, `course_subject_4`, `course_credit_4` | TEXT, TEXT, REAL | |
| `confirmation_submitted_at` | TEXT / DATETIME | |
| `recipient_username` | TEXT | NOT NULL |
| `status` | TEXT | DEFAULT 'PENDING' |
| `submitted_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |

#### 10. `rac_coursework_submissions`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `rac_submission_id` | INTEGER | NOT NULL UNIQUE |
| `scholar_username` | TEXT | NOT NULL |
| `supervisor_username` | TEXT | NOT NULL |
| `department` | TEXT | NOT NULL |
| `exam_date` | TEXT | NOT NULL |
| `status` | TEXT | NOT NULL DEFAULT 'PENDING_SUPERVISOR_REVIEW' |
| `supervisor_notes` | TEXT | |
| `submitted_at` | DATETIME | DEFAULT CURRENT_TIMESTAMP |
| `reviewed_at` | DATETIME | |
| `reviewed_by` | TEXT | |

#### 11. `rac_coursework_items`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `submission_id` | INTEGER | NOT NULL REFERENCES rac_coursework_submissions(id) ON DELETE CASCADE |
| `course_index` | INTEGER | NOT NULL |
| `department` | TEXT | NOT NULL |
| `course_code` | TEXT | NOT NULL |
| `course_name` | TEXT | NOT NULL |
| `credits` | REAL | NOT NULL |
| `marks` | REAL | NOT NULL |
| `grade` | TEXT | NOT NULL |
| `exam_year` | INTEGER | NOT NULL |
| `mark_file` | TEXT | NOT NULL |
| *Constraints* | | `UNIQUE(submission_id, course_index)` |

#### 12. `eligible_candidates_cache`
| Column | Type | Constraints / Defaults |
| :--- | :--- | :--- |
| `source_collection` | TEXT | NOT NULL |
| `source_id` | TEXT | NOT NULL |
| `department` | TEXT | NOT NULL |
| `document_json` | TEXT | NOT NULL |
| `synced_at` | TEXT | NOT NULL DEFAULT CURRENT_TIMESTAMP |
| *Constraints* | | `PRIMARY KEY (source_collection, source_id)` |

---

### B. MongoDB Databases & Collections

#### 1. Exam Database: `phd_exam_confirmation` (Configured via `EXAM_DATABASE_NAME`)
- **Collections**:
  - `exam_confirmations` (migrated from SQLite `exam_confirmation`)
  - `users`
  - `scholars`
  - `scholar_documents`
  - `scholar_coursework_registrations`
  - `scholar_grades`
  - `committee_marks`
  - `document_submissions`
  - `rac_submissions`
  - `rac_coursework_submissions`
  - `rac_coursework_items`
  - `eligible_candidates_cache`
- **Field Structure**: Documents mirror the corresponding SQLite table schemas with `_id` set to the integer SQLite `id`.

#### 2. Admission Database: `phd_admission_system` (Configured via `ADMISSION_DATABASE_NAME`)
- **Department Collections**:
  - `eligible_candidates_ce` (Civil)
  - `eligible_candidates_che` (Chemical)
  - `eligible_candidates_cse` (Computer Science & Engineering)
  - `eligible_candidates_it` (Information Technology)
  - `eligible_candidates_ece` (Electronics & Communication Engineering)
  - `eligible_candidates_eee` (Electrical & Electronics Engineering)
  - `eligible_candidates_eie` (Electronics & Instrumentation Engineering)
  - `eligible_candidates_me` (Mechanical Engineering)
  - `eligible candidates` (Default candidate collection)
- **Candidate Document Schema**:
  - `_id`: ObjectId / String (Unique Candidate Document ID)
  - `name`: String (Candidate Full Name)
  - `app_id`: String / Number (University Application / Registration ID)
  - `dept_id`: String (Department Application ID)
  - `dept_code`: String (Department Code, e.g., "CSE", "IT")
  - `department`: String (Department Name)

---

## 8. Required Dependencies

From `PTU PHD QUALIFICATION PROCESS/backend/package.json`:

- `express` (`^5.2.1`): Web routing framework for building HTTP REST endpoints.
- `body-parser` (`^2.2.2`): JSON and URL-encoded request body parsing middleware.
- `cors` (`^2.8.6`): Cross-Origin Resource Sharing middleware enabling browser access.
- `dotenv` (`^17.2.4`): Loads environment configuration from `.env` files into `process.env`.
- `sqlite3` (`^5.1.7`): Asynchronous SQLite client driver for local database persistence.
- `mongodb` (`^7.7.0`): Official Node.js driver for connecting to MongoDB databases.
- `multer` (`^1.4.4`): Node.js middleware for handling `multipart/form-data` and file uploads.
- `nodemailer` (`^8.0.1`): Module for sending email messages and password reset OTPs.

*Note: The frontend operates as a native web client without external npm build tools or dependencies.*

---

## 9. Environment Variable Names

*Note: Variable names only; no secret values.*

- `PORT`: HTTP port number on which the backend server listens (default: `5000`).
- `SMTP_USER`: Gmail/SMTP email address for sending password reset OTP emails.
- `SMTP_PASS`: Gmail App Password / SMTP authentication token.
- `EMAIL_USER`: Secondary/fallback email account username.
- `EMAIL_PASS`: Secondary/fallback email account password.
- `EXAM_MONGODB_URI`: MongoDB connection string URI for the exam confirmation database.
- `EXAM_DATABASE_NAME`: Target MongoDB database name for the application (default: `phd_exam_confirmation`).
- `ADMISSION_MONGODB_URI`: Read-only MongoDB connection URI for the external admission database.
- `ADMISSION_DATABASE_NAME`: Database name for the external admission system (default: `phd_admission_system`).
- `ADMISSION_CANDIDATES_COLLECTION`: Default collection name in the admission database (default: `eligible candidates`).
- `ELIGIBLE_CANDIDATES_MONGODB_URI`: MongoDB connection URI for syncing candidate accounts into local SQLite cache.
- `ELIGIBLE_CANDIDATES_DATABASE_NAME`: Database name for eligible candidate synchronization.

---

## 10. Commands to Install Dependencies and Run the Project

### 1. Install Backend Dependencies
Open PowerShell or a terminal and navigate to the backend directory:
```bash
cd "PTU PHD QUALIFICATION PROCESS/backend"
npm install
```

### 2. Configure Environment Variables
Create or verify the `.env` file in `PTU PHD QUALIFICATION PROCESS/backend/`:
```bash
cp .env.example .env
```
*(Populate required database URIs and email credentials in `.env`)*

### 3. Synchronize External Candidates (Optional / First Run)
```bash
npm run sync:eligible-candidates
```

### 4. Run SQLite to MongoDB Migration (Optional)
```bash
npm run migrate:mongodb
```

### 5. Start the Server
```bash
npm start
```
*(Or directly using Node: `node server.js`)*

The server will initialize SQLite database tables, synchronize candidate accounts, and start listening on port `5000`.

### 6. Run Automated Tests
```bash
npm test
```

### 7. Access the Application
- **Frontend via Express**: Navigate to `http://localhost:5000` or `http://localhost:5000/index.html` in your web browser.
- **Frontend Standalone**: Open `PTU PHD QUALIFICATION PROCESS/frontend/index.html` via VS Code Live Server or any static web server pointing to the backend API at `http://localhost:5000`.
