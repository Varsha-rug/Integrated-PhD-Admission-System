---
name: phd-admission-portal-dev
description: Safely modify the PTU Ph.D Admission Portal (FastAPI + MongoDB Atlas + Vanilla JS) in "d:\phd admission". Use for any change to applicant registration, multi-department applications, eligibility evaluation, scrutiny, eligible-list publishing, payments, entrance-exam flow, admin dashboard, or PDF generation. Encodes the mandatory inspect-first change workflow, architecture guardrails, prospectus-based rules, and test commands.
---

# PTU Ph.D Admission Portal — Change Workflow

A university admission-management system (FastAPI + MongoDB Atlas + Vanilla JS, ReportLab PDFs). All changes extend it in place — never rewrite it. The PTU Ph.D Admissions 2026–27 Prospectus is the authoritative source for eligibility and admission rules.

## Non-negotiable guardrails

- NEVER rewrite the frontend, the FastAPI app, or MongoDB; NEVER create a second auth system, duplicate collections, duplicate payment systems, or parallel implementations.
- Preserve unrelated working functionality (document upload/verification, payments, receipts, emails, existing admin features).
- Never invent eligibility/admission rules — the prospectus is the sole authority. Where the prospectus is silent, state that as a limitation in the final report instead of guessing.
- Never hardcode eligibility results, eligible candidates, published lists, IDs, fees, or marks; everything is computed/stored in MongoDB.
- Do not delete DB fields or calculation logic when a request only asks to remove displayed text.
- Applicants must never see other applicants' private data, unpublished lists, or internal scrutiny remarks.

## Mandated change workflow (all five steps, in order)

1. **Inspect first.** Read the existing implementation relevant to the request using the file map below. Do not assume.
2. **Identify exact files.** List every file that needs modification.
3. **Show the file-change plan BEFORE editing** — one line per file: file → what will change and why. Do not modify anything until this plan has been shown, then proceed.
4. **Implement minimally.** Extend existing services, schemas, routes, and frontend code. Reuse existing MongoDB collections, JWT auth, ReportLab PDF infrastructure, and the `frontend/js/api.js` client.
5. **Test, then report.** Run the affected workflow tests (see Testing) and report: exact files changed, functionality changed, prospectus rules implemented, API/database changes, frontend changes, PDF changes, tests performed, test results, and limitations where the prospectus lacks information.

## Architecture map (project root: `d:\phd admission`)

Backend — FastAPI in `backend/app/`:

- `main.py` — app entry + static server for `frontend/`
- `config.py` — settings + `DEPARTMENTS` dict (13 codes: CSE, CS, IT, ECE, EEE, EI, PHY, CHE, ENG, CIV, ME, MCT, MAT)
- `routes/auth.py` — applicant + admin JWT auth; helpers in `app/utils/security.py`
- `routes/applicants.py` — registration, profile, department prefill
- `routes/applications.py` — department applications, admin scrutiny endpoints, eligible-candidates endpoints, publish/unpublish via the `department_publications` collection, entrance/interview updates
- `routes/departments.py`, `routes/documents.py` (upload + two-level verification pipeline), `routes/payments.py` (simulated gateway), `routes/receipts.py`, `routes/verification.py`
- `services/eligibility_service.py` — department-wise keyword eligibility (`is_department_eligible`, `get_applicant_department_eligibility`); extend it, never replace it
- `services/id_generator.py` — atomic MongoDB counters: applicant ID `PHD{YYYY}{NNNN}`; department application ID `{YY}{DEPT}{gender digit}{NNN}` (e.g. `26CSE1001`)
- `services/pdf_service.py`, `services/admission_form_pdf_service.py` — ReportLab; add new PDFs here
- `models/schemas.py` — Pydantic models; Application carries `scrutiny_status`, `scrutiny_remarks`, `fee_status`, `is_published`, `entrance_status`, `interview_status`
- `database/connection.py`, `database/indexes.py`

MongoDB collections: `applicants`, `academic_details`, `applications`, `documents`, `payments`, `counters`, `department_publications`.

Frontend in `frontend/`: `index.html` (all views, including admin sections), `js/api.js` (API client + JWT storage), `js/app.js` (view switching and all UI logic), `css/styles.css` (PTU theme, Royal Blue `#1E3A8A` + white). Admin and public views coexist in one SPA — for a full-screen admin layout, adjust the shared chrome conditionally; never delete the public header/footer.

## Domain invariants

- **Identity split**: one applicant account (`applicant_id`) → many department applications, each with its own department-wise `application_id` generated once at confirmation via the atomic counter. Never regenerate on refresh; never use the applicant ID as the department application ID; published lists show the department-wise application ID.
- **Three independent states per department application**: (1) system eligibility computed by `eligibility_service` from UG/PG degree + branch + marks/CGPA + category — the SYSTEM decides ELIGIBLE/INELIGIBLE and stores the reason; (2) `scrutiny_status` (PENDING / APPROVED / REJECTED) where an officer verifies the system result rather than re-deriving it; (3) publication per department in `department_publications`. A candidate appears on a department's eligible list only when system-eligible AND scrutiny-approved, and applicants only ever see published departments.
- **Cross-department**: every selected/interested department is evaluated independently; eligibility for one department never implies another. Selection = applicant interest; eligibility = system evaluation; approval = scrutiny confirmation; publication = admin action.
- **Fee**: prospectus 2026–27 = ₹2,000, and ₹1,000 for SC/ST/OBC/PwD and Women candidates — category-driven and tied to the correct department application, through the existing simulated payment system.
- **Entrance/interview**: gated on eligibility + scrutiny approval + payment. Prospectus pattern: 100 MCQs / 150 marks / 3 hours (50 discipline-specific × 2 marks = 100 + 50 English & Analytical Skills × 1 mark = 50); qualifying = 50% of maximum marks with 5% relaxation for SC/ST/OBC/EBC/Differently Abled; GATE / UGC-NET / UGC-CSIR-NET (JRF/SLET) fellowship holders are exempt from the entrance test. Final selection weighting: 20% PG marks over the prescribed minimum + 30% entrance marks + 50% interview marks. Never fabricate exam marks, dates, or venues — use only values stored by the admin module.

## Prospectus rules

- `reference/ptu-prospectus-rules-2026-27.md` — extracted Table 1.0 department-wise eligibility criteria plus fee, entrance, qualifying, exemption, reservation, and selection-weighting rules with page numbers.
- `reference/ptu-phd-admission-prospectus-2026-27.pdf` — full 31-page prospectus (re-extract text with `pypdf` from the project venv if a detail is missing).
- `reference/change-requirements-2026-27.md` — the bundled 18-point 2026–27 change package this skill was created around.

## UI conventions

Admin/scrutiny interfaces: full-viewport layout without the public header/footer, Royal Blue `#1E3A8A` + white PTU theme, professional tables, filters, and status badges, consistent buttons, no gradients, no purple/neon/pink/orange, no horizontal page scrolling, responsive. Applicant-facing UI keeps the existing PTU portal look. PDFs must look like official university administrative documents (PTU heading, academic year, department name, clean table, dates, page numbers) and contain only approved eligible candidates with their department-wise application IDs.

## Testing

Each test file self-inserts `backend/` on `sys.path` and runs against the isolated `phd_admission_system_test` database (never production):

```powershell
python backend/tests/test_flow.py
python backend/tests/test_eligibility.py
python backend/tests/test_publish_workflow.py
python backend/tests/test_e2e_requirements.py
python backend/tests/run_tests.py        # end-to-end workflow suite
```

Run the suites affected by the change plus `run_tests.py`; use `backend/venv\Scripts\python.exe` if the system Python lacks dependencies. For workflow-level changes, also verify with at least two applicants across multiple departments (one broadly eligible, one narrowly eligible) that per-department evaluation, scrutiny gating, publishing isolation, and published-list visibility behave correctly, and check that admin/scrutiny pages have no horizontal scrolling.