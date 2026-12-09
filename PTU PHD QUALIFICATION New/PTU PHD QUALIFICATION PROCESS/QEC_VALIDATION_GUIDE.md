# QEC Validation Workflow - Complete Implementation Guide

## Overview
The QEC (Quality Enhancement Cell) Scrutinizer validation system allows QEC staff from each department to review and validate coursework documents submitted by scholars, determining their eligibility for the PhD qualifying exam.

---

## System Architecture

### Database Schema
```
document_submissions table
├── Scholar Information
│   ├── scholar_username (UNIQUE)
│   ├── scholar_name
│   ├── registration_no
│   ├── programme
│   └── department
│
├── Coursework Submissions (4 courseworks)
│   ├── coursework_1_dept, subject, marks, grade
│   ├── coursework_2_dept, subject, marks, grade
│   ├── coursework_3_dept, subject, marks, grade
│   └── coursework_4_dept, subject, marks, grade
│
├── Validation Fields
│   ├── validation_status (Validation pending → Validation On Process → Validation Complete)
│   ├── eligibility_status (Not eligible → Eligible)
│   ├── qec_validated_by (QEC staff username)
│   ├── qec_notes (Feedback/reason for decision)
│   ├── submitted_at (timestamp)
│   └── validated_at (timestamp)
```

---

## Workflow Steps

### 1️⃣ Scholar Submission Phase

**Location**: `frontend/dashboards/upload_documents.html`

**Process**:
```
Scholar logs in → Dashboard → Upload Documents → 
Enter coursework details (4 required) → Submit →
Data sent to: POST /api/scholar/submit-documents
                ↓
Database: document_submissions table updated
Status: "Validation pending"
```

**Required Fields**:
- Username, Name, Reg Number, Programme
- Exam Date, Department
- **4 Courseworks with**:
  - Department (at least 1 different from main dept)
  - Subject
  - Marks (0-100)
  - Grade (S, A, B, C, D, E, F)

**Validation Rules**:
- ✅ All 4 courseworks must be completed
- ✅ At least 1 coursework from a different department (mandatory)
- ✅ Grades calculated from marks
- ✅ All fields required before submission

---

### 2️⃣ QEC Scrutinizer Review Phase

**Location**: `frontend/dashboards/qec_scrutinizer-dashboard.html`

**Process**:
```
QEC staff logs in → Dashboard loads →
Department extracted from username (qec_it → IT) →
Fetches: GET /api/scholar/submissions-for-qec/{DEPARTMENT}
                ↓
Shows pending submissions for their department only →
QEC reviews all 4 courseworks →
Makes eligibility decision →
Submits validation: PUT /api/scholar/complete-validation/{username}
                ↓
Database updated with decision
Status: "Validation Complete"
```

**What QEC Sees**:
- Scholar name, registration, programme
- All 4 submitted courseworks with marks & grades
- Department, exam date, submission time
- Validation criteria checklist

**QEC Actions**:
1. Review all coursework details
2. Verify at least 1 coursework from different dept
3. Check minimum score (65 out of 100 is standard)
4. Decide: **Eligible** or **Not Eligible**
5. Add optional notes/feedback
6. Click Approve/Reject button
7. Submission moves to "Validation Complete"

---

### 3️⃣ Scholar Status Check Phase

**Location**: Scholar Dashboard → Qualifying Exam Status

**Process**:
```
Scholar logs in → Dashboard → Click "Qualifying Exam Status" →
Fetches: GET /api/scholar/submission-status/{username}
                ↓
Shows:
├── Validation Status: "Validation Complete"
├── Eligibility: "Eligible" or "Not Eligible"
├── Validated by: QEC staff username
├── Validation Date: timestamp
└── Notes: (if added by QEC)
```

---

## API Endpoints

### Scholar Submission Endpoint
```
POST /api/scholar/submit-documents

Request Body:
{
  scholar_username: "scholar1",
  scholar_name: "Rahul Kumar",
  registration_no: "REG-001",
  programme: "PhD",
  exam_date: "2024-03-15",
  department: "IT",
  coursework_1_dept: "IT",
  coursework_1_subject: "Machine Learning",
  coursework_1_marks: 75,
  coursework_1_grade: "B",
  coursework_2_dept: "IT",
  coursework_2_subject: "Data Mining",
  coursework_2_marks: 80,
  coursework_2_grade: "B",
  coursework_3_dept: "IT",
  coursework_3_subject: "Cloud Computing",
  coursework_3_marks: 78,
  coursework_3_grade: "B",
  coursework_4_dept: "ECE",        // Different department
  coursework_4_subject: "Signals",
  coursework_4_marks: 72,
  coursework_4_grade: "B",
  document_path: "documents_scholar1_1234567890"
}

Response:
{
  message: "Documents submitted successfully for validation",
  submitted_at: "2024-03-04T10:30:00Z"
}
```

### QEC Get Submissions Endpoint
```
GET /api/scholar/submissions-for-qec/IT

Response:
{
  count: 2,
  submissions: [
    {
      id: 1,
      scholar_username: "scholar1",
      scholar_name: "Rahul Kumar",
      registration_no: "REG-001",
      programme: "PhD",
      department: "IT",
      exam_date: "2024-03-15",
      coursework_1_dept: "IT",
      coursework_1_subject: "Machine Learning",
      coursework_1_marks: 75,
      coursework_1_grade: "B",
      /*... etc for courseworks 2, 3, 4 ... */
      validation_status: "Validation pending",
      eligibility_status: "Not eligible",
      submitted_at: "2024-03-04T10:30:00Z",
      validated_at: null
    },
    /* Additional submissions... */
  ]
}
```

### QEC Complete Validation Endpoint
```
PUT /api/scholar/complete-validation/scholar1

Request Body:
{
  eligibility: "Eligible",          // OR "Not eligible"
  qec_validated_by: "qec_it",
  qec_notes: "All criteria met. Excellent coursework scores."
}

Response:
{
  message: "Validation completed for scholar1",
  eligibility_status: "Eligible",
  validated_by: "qec_it"
}
```

### Scholar Check Status Endpoint
```
GET /api/scholar/submission-status/scholar1

Response:
{
  scholar_username: "scholar1",
  scholar_name: "Rahul Kumar",
  registration_no: "REG-001",
  programme: "PhD",
  department: "IT",
  /* ... coursework details ... */
  validation_status: "Validation Complete",
  eligibility_status: "Eligible",
  qec_validated_by: "qec_it",
  qec_notes: "All criteria met. Excellent coursework scores.",
  submitted_at: "2024-03-04T10:30:00Z",
  validated_at: "2024-03-04T12:45:00Z"
}
```

---

## Test Credentials

### Scholar Test Accounts
```
scholar1 / ptu123    → IT Department
scholar2 / ptu123    → IT Department
scholar3 / ptu123    → ECE Department
scholar4 / ptu123    → ECE Department
scholar5 / ptu123    → CSE Department
scholar6 / ptu123    → IT Department
```

### QEC Scrutinizer Accounts
```
qec_it     / ptu123  → IT Department QEC
qec_ece    / ptu123  → ECE Department QEC
qec_cse    / ptu123  → CSE Department QEC
qec_eee    / ptu123  → EEE Department QEC
qec_civil  / ptu123  → Civil Department QEC
qec_mech   / ptu123  → Mechanical Department QEC
qec_chemical / ptu123 → Chemical Department QEC
```

---

## Quick Testing Steps

### 1. Scholar Uploads Documents
```
1. Login: scholar1 / ptu123
2. Click "Upload Documents"
3. Fill details:
   - Username: scholar1
   - Name: Rahul Kumar
   - Reg: REG-001
   - Programme: PhD
   - Dept: IT
   - Exam Date: [select date]
4. Add 4 courseworks:
   - 3 from IT department
   - 1 from ECE department (required)
5. Submit
6. See success: "Documents submitted successfully!"
```

### 2. QEC Reviews & Validates
```
1. Login: qec_it / ptu123
2. Dashboard loads
3. Tab "Document Submissions" shows pending
4. See "Rahul Kumar" submission
5. Review all coursework details
6. Select "Eligible" or "Not Eligible"
7. Add notes (optional)
8. Click "Approve" or "Reject"
9. Success message
10. Submission disappears from pending list
```

### 3. Scholar Checks Status
```
1. Login: scholar1 / ptu123
2. Click "Qualifying Exam Status"
3. See validation result:
   - Status: Validation Complete
   - Eligibility: Eligible
   - Validated by: qec_it
   - Notes: [if added]
```

---

## Database Validation Statuses

```
┌─────────────────────┐
│ Validation pending  │  → Initial state after submission
└──────────┬──────────┘
           │
           ↓
┌──────────────────────────┐
│ Validation On Process     │  → (Future: if needed for long validations)
└──────────┬───────────────┘
           │
           ↓
┌──────────────────────────┐
│ Validation Complete   │  → Final state after QEC decision
└──────────────────────┘
```

---

## Eligibility Status Values

```
NOT ELIGIBLE ("Not eligible")
- Marks below 65
- Grades below required standard
- Missing coursework from different department
- Other criteria not met
- QEC recommendation against eligibility

ELIGIBLE ("Eligible")
- All marks ≥ 65
- Grades meet standard (A or better)
- Coursework from different department present
- All criteria satisfied
- QEC recommendation for eligibility
```

---

## Key Features Implemented

✅ **Scholar-Side**:
- Four coursework submission form
- Validation form showing marks & grades
- Automatic grade calculation
- Success confirmation
- Validation status tracking

✅ **QEC-Side**:
- Department-specific submission filtering
- Coursework detail display in table format
- Validation criteria checklist
- Eligibility decision form
- Notes/feedback field
- Approval/Rejection confirmation

✅ **Database**:
- Complete document_submissions table
- All 4 coursework columns
- Validation status tracking
- QEC metadata (validator name, notes, timestamp)
- Scholar pre-filled data

✅ **API Routes**:
- Scholar submit endpoint
- QEC fetch submissions endpoint
- QEC complete validation endpoint
- Scholar check status endpoint

---

## Troubleshooting

### Problem: "No pending submissions" showing for QEC
**Solution**: 
- Ensure scholar actually submitted documents
- Check scholar submission contains correct department
- Verify QEC account department matches (qec_it for IT scholars)
- Check database: `SELECT * FROM document_submissions WHERE department='IT'`

### Problem: All courseworks not showing in QEC dashboard
**Solution**:
- Ensure upload_documents.js submits all 4 courseworks
- Check browser console for submission errors
- Verify database has all courses stored
- Check API response includes all fields

### Problem: Validation button not working
**Solution**:
- Ensure eligibility dropdown has value selected
- Check console for JavaScript errors
- Verify backend server running on port 5000
- Check eligibility value is "Eligible" or "Not eligible" exactly

### Problem: Scholar doesn't see validation result
**Solution**:
- Ensure QEC clicked Approve/Reject button
- Check database validation_status changed to "Validation Complete"
- Verify API endpoint returns complete validation data
- Clear browser cache and reload page

---

## File Locations

```
Backend:
├── controllers/scholarController.js     (getSubmissionsForQEC, completeValidation)
├── models/exammodel.js                 (submitDocuments, updateEligibilityStatus)
├── routes/scholarRoutes.js             (GET /submissions-for-qec/:department)
└── db.js                               (document_submissions table)

Frontend:
├── dashboards/upload_documents.html    (Scholar submission form)
├── dashboards/qec_scrutinizer-dashboard.html (QEC validation dashboard)
├── js/upload_documents.js              (Form handling & submission logic)
└── css/style.css                       (Styling)

Database:
└── database.db
    └── document_submissions table
```

---

## Success Criteria Checklist

- [ ] Scholar can login and access upload page
- [ ] Scholar fills all required fields
- [ ] Scholar selects 4 courseworks (3 same dept + 1 different dept)
- [ ] Submit successful with confirmation message
- [ ] QEC can login and see department suggestions
- [ ] QEC dashboard shows pending submissions
- [ ] QEC can view all coursework details
- [ ] QEC can select eligibility decision
- [ ] QEC can add optional notes
- [ ] QEC can approve/reject
- [ ] Submission moves to completed list
- [ ] Scholar can check final validation status
- [ ] All timestamps recorded correctly
- [ ] Database has complete submission record
