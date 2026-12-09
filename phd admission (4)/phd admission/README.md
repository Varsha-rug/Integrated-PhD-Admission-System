# PhD Registration with Eligible Branch Allotment (Version 1)

A modular, full-stack PhD Admission Portal built for **Puducherry Technological University (PTU) Directorate of Research**.

This repository forms **Version 1** of a larger 6-member team project. The architecture is explicitly designed so that other team members can seamlessly add future modules (such as Department Scrutiny, Faculty Review, Entrance Examination, Interview Evaluation, Merit Ranking, Seat Allocation, and Final Admission) without database resets or architectural overhauls.

---

## 🌟 Key Features

1. **PTU Reference UI**: Styled after the official Puducherry Technological University Directorate of Research portal, complete with announcements, guidelines, and a prominent link: `"Click here to apply for Ph.D Programmes"`.
2. **Applicant Account vs Application ID Separation**:
   - `applicant_id`: Permanent unique internal identifier (e.g. `APP-8F3A2190`) for the applicant account.
   - `application_id`: Unique department-specific application identifier (e.g. `26IT1001`, `26CSE1001`).
3. **Atomic Confirmation-Time Application ID Generation**:
   - Format: `{YY}{DEPARTMENT_CODE}{GENDER_DIGIT}{SEQUENCE:03d}` (e.g., `26IT1001`, `26CSE2002`).
   - Uses MongoDB atomic `$inc` with `find_one_and_update` on `{year, department_code}` counter documents.
   - Generated only when the user confirms their application, avoiding wasted sequence numbers when browsing dropdowns.
4. **Multi-Department Application Continuity**:
   - Single registration/account per applicant.
   - Allows applying to multiple departments (e.g., IT, CSE, ECE) with automatic, read-only pre-filling of personal and academic details (`state_ut_os`, UG/PG qualifications).
   - Duplicate application guard prevents applying to the same department twice.
5. **13 Centralized Departments**:
   - `CSE`, `CS`, `IT`, `ECE`, `EEE`, `EI`, `PHY`, `CHE`, `ENG`, `CIV`, `ME`, `MCT`, `MAT`.
6. **Two-Level Document Verification Pipeline**:
   - **Level 1 (Individual Doc)**: PDF text extraction (`pypdf`) with OCR fallback and contextual phrase matching ("no arrears", "zero arrears", "cleared all arrears" parsed as positive). Accepts `UG_CERTIFICATE` and either `PG_DEGREE_CERTIFICATE` OR `PG_COURSE_COMPLETION_CERTIFICATE`.
   - **Level 2 (Application Level)**: Combines UG and PG verification statuses to evaluate application eligibility (`ELIGIBLE`, `NOT_ELIGIBLE`, `NEEDS_MANUAL_REVIEW`, `DOCUMENTS_PENDING`).
7. **Simulated Payment Gateway & Configurable Fee**:
   - Driven by `APPLICATION_FEE=2000.0` in `.env`.
   - Supports UPI, Debit Card, Credit Card, and Net Banking.
   - Generates realistic transaction IDs (`TXN2026...`) and payment references.
8. **Dynamic PDF Payment Receipt**:
   - ReportLab PDF generator matching official PTU payment receipts.
   - Dynamic amount-in-words generator (e.g., `Rs. 2,000.00` &rarr; `"Two Thousand Rupees and Zero Paise Only"`).
9. **Modular SMTP Email Service**:
   - Sends submission confirmation emails with fallback logging in dev mode.
10. **Cloud Simulator Ready Architecture**:
    - Decoupled API layer allowing future CloudSim tools to connect via REST APIs rather than accessing MongoDB directly.

---

## 🏗 Project Architecture & Directory Structure

```
phd admission/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI entry point & static file server
│   │   ├── config.py              # Centralized environment settings & 13 department map
│   │   ├── database/
│   │   │   ├── connection.py      # MongoDB PyMongo Atlas connection setup
│   │   │   └── indexes.py         # Non-destructive collection index setup
│   │   ├── models/
│   │   │   └── schemas.py         # Pydantic data schemas
│   │   ├── routes/
│   │   │   ├── auth.py            # Registration and login endpoints
│   │   │   ├── applicants.py      # Authenticated applicant profile retrieval
│   │   │   ├── departments.py     # Department metadata API
│   │   │   ├── applications.py    # Department application creation & listing
│   │   │   ├── documents.py       # Qualification document upload
│   │   │   ├── verification.py    # Document & application status verification
│   │   │   ├── payments.py        # Mock payment processor
│   │   │   └── receipts.py        # PDF payment receipt downloader
│   │   ├── services/
│   │   │   ├── id_generator.py    # Atomic MongoDB counter ID generator
│   │   │   ├── verification_service.py # PDF/OCR verification & contextual rules
│   │   │   ├── pdf_service.py     # ReportLab PTU receipt generator
│   │   │   └── email_service.py   # Modular SMTP confirmation sender
│   │   └── utils/
│   │       ├── security.py        # bcrypt hashing and JWT token handling
│   │       └── number_to_words.py # Indian currency numeric-to-words converter
│   ├── uploads/                   # Secure local storage for uploaded certificates
│   ├── tests/
│   │   ├── test_flow.py           # End-to-end test suite against isolated test DB
│   │   └── run_tests.py          # Test runner execution script
│   ├── .env.example               # Environment template
│   ├── .env                       # Local environment variables
│   └── requirements.txt           # Python dependencies
├── frontend/
│   ├── css/
│   │   └── styles.css             # PTU University design system styles
│   ├── js/
│   │   ├── api.js                 # API client wrapper & JWT storage
│   │   └── app.js                 # View switching, forms & dashboard UI
│   └── index.html                 # Main admission portal HTML
└── README.md
```

---

## ⚡ Quick Start & Installation

### 1. Prerequisites
- Python 3.9+
- MongoDB Atlas account (or local MongoDB instance)

### 2. Environment Setup
Create a `.env` file inside the `backend/` folder (or copy `.env.example`):

```ini
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/?retryWrites=true&w=majority
DATABASE_NAME=phd_admission_system
TEST_DATABASE_NAME=phd_admission_system_test

SECRET_KEY=ptu_phd_secret_key_2026_super_secure_jwt_token_key
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440

APPLICATION_FEE=2000.0

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=noreply@ptu.edu.in

PAYMENT_MODE=mock
```

### 3. Install Dependencies
```powershell
pip install -r backend/requirements.txt
```

### 4. Run the FastAPI Server
To start the server from the project root directory, run:

```powershell
python -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

Alternatively, navigate into the `backend/` directory and run:

```powershell
python -m uvicorn app.main:app --reload --port 8000
```

Open your browser at `http://127.0.0.1:8000` to view the admission portal.

---

## 🧪 Running Automated Tests

The test suite runs against an **isolated test database** (`DATABASE_NAME = phd_admission_system_test`) so production Atlas data and sequence counters remain untouched.

To execute the test suite:
```powershell
python backend/tests/run_tests.py
```

---

## 🌐 Future Integration Architecture

```
Current:
  Frontend Portal  ──►  FastAPI REST API  ──►  MongoDB Atlas (phd_admission_system)

Future Cloud Simulator Integration:
  Cloud Simulator  ──►  FastAPI REST API  ──►  MongoDB Atlas (Shared DB)
                                                     │
                                                     ├── applicants
                                                     ├── academic_details
                                                     ├── applications
                                                     ├── documents
                                                     ├── payments
                                                     └── counters
                                                     └── (Future: scrutiny, faculty_reviews, entrance_exam, interviews...)
```

All future team modules can reference `applicant_id` and `application_id` directly without modifying existing schema definitions.
