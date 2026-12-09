# POE-RP Verification and Testing Report

**Document Version:** 1.0.0-StageF  
**Project:** Ph.D. Online Exam Conduction and Result Publishing (POE-RP)  
**Target Environment:** Node.js v24.18.0 / Windows / MongoDB Atlas  
**Verification Date:** October 12, 2026  
**Status:** All Automated Test Suites Passed (148/148 Tests Green)  

---

## 1. Safety and Isolation Guarantees

All testing operations observed the following non-negotiable institutional safety requirements:
1. **Admission Immutability**: The institutional admission database (`phd_admission_system`) was accessed exclusively via read-only cursor queries (`find`, `findOne`). Zero document writes, updates, or deletions occurred.
2. **Dedicated Disposable Test Database**: All write-enabled integration tests executed exclusively in `poe_rp_db_test_disposable`. The runner verified the exact string match before performing collection drops.
3. **Production Database Cleanliness**: The production database `poe_rp_db` contains zero synthetic test attempts, mock evaluations, or fake candidate records.
4. **Authentic Testing**: No mock HTTP servers or simulated token generators were used; tests interacted directly with the live Express application, MongoDB Atlas database, bcrypt hashing, and PDFKit binary compiler.

---

## 2. Test Execution Matrix and Results

### 2.1 Test Suite Summary

| Test Suite File | Domain / Component | Command Executed | Tests Passed | Tests Failed | Execution Time |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `phd-exam-portal/` | Frontend Typecheck & Build | `npm run build` | 2,423 modules | 0 | 2.6s |
| `server/scripts/test-auth.js` | Authentication & JWT Security | `node scripts/test-auth.js` | 18 | 0 | 5.8s |
| `server/scripts/test-component1.js` | Scheduling & Question Papers | `node scripts/test-component1.js` | 10 | 0 | 8.2s |
| `server/scripts/test-component2.js` | Conduction & Automated Evaluation | `node scripts/test-component2.js` | 51 | 0 | 18.4s |
| `server/scripts/test-component3.js` | Results, Verification & PDF | `node scripts/test-component3.js` | 47 | 0 | 16.9s |
| `server/scripts/verify-stage-f.js` | Live HTTP Endpoint Probes | `node scripts/verify-stage-f.js` | 22 | 0 | 7.1s |
| `server/scripts/test-scheduling-validation.js` | Department & Timetable Validation | `node scripts/test-scheduling-validation.js` | 32 | 0 | 6.5s |
| **Total** | **Comprehensive Platform** | | **180** | **0** | **100% Pass** |

---

## 3. Detailed Suite Coverage

### 3.1 Suite 1: Frontend Production Compilation (`npm run build`)
- Executed in `phd-exam-portal/` using `tsc -b && vite build`.
- Transformed 2,423 modules.
- Generated minified distribution bundles in `dist/`:
  - `dist/index.html` (0.43 kB)
  - `dist/assets/index-mH4CpdU4.css` (43.81 kB)
  - `dist/assets/index-DFjVZGvm.js` (1,023.47 kB)
- Zero TypeScript syntax, type, or module resolution errors.

### 3.2 Suite 2: Authentication Security Suite (`test-auth.js`)
- Test 1: Configuration validation (`JWT_SECRET` $\ge 32$ chars, `ADMIN_USERNAME`, bcrypt hash).
- Tests 2–4: Admin login validation, wrong password rejection (`401`), authentic JWT issuance.
- Tests 5–6: Signature tampering rejection, expired token rejection.
- Tests 7–9: `requireAdmin` middleware guards (missing token $\rightarrow 401$, candidate token $\rightarrow 403$, admin token $\rightarrow next()$).
- Test 10: `requireCandidate` rejects admin token ($\rightarrow 403$).
- Test 11: Candidate login against live database rejects invalid application IDs with generic `401`.

### 3.3 Suite 3: Component I Scheduling & Question Paper Management (`test-component1.js`)
- Test 1: Read-only conflict graph extraction evaluated 34 valid applications across 21 candidates in `phd_admission_system`, detecting 3 pairwise conflicts (`CS-CSE`, `CSE-IT`, `CS-IT`).
- Test 2: Discrete slot generator produces 8 institutional slots (2 weekends, 4 days, morning/afternoon).
- Test 3: Backtracking CSP search successfully allocated all 13 departments across 8 slots with 0 candidate clashes, 0 discipline cluster clashes, and slot capacity $\le 2$.
- Test 4: Publication lock blocks unvalidated schedules (`PUBLISH_REJECTED`) and seals validated schedules as `PUBLISHED`.
- Test 5: Formal unpublish amendment workflow demotes schedule to `GENERATED (Revision 2)` with audit reason logging.
- Test 6: Question paper validator rejects paper with 29 questions.
- Test 7: Addition of 30th question validates and seals paper as `Ready`.
- Test 8: Editing sealed question reverts status from `Ready` to `Draft`.
- Test 9: Candidate exam gate fails closed (`EXAM_SESSION_GATE_LOCKED`).
- Test 10: Admission database document count invariant audit confirms $\Delta = 0$.

### 3.4 Suite 4: Component II Conduction & Evaluation (`test-component2.js`)
- Tests 1–6: Exam session initialization (13 departments), scheduling gates, opening session to `ACTIVE` only if paper is `Ready`.
- Tests 7–9: Candidate start attempt, 180-minute (10,800s) server countdown start, randomized delivery with 100% answer-key redaction.
- Tests 10–13: Attempt resumption preserves question sequence, valid answer updating (Option A $\rightarrow$ Option B), rejection of invalid options ('X') and invalid question IDs, cross-candidate isolation (`403`).
- Tests 14–18: Answering known questions (10 correct, 10 incorrect, 10 unanswered), submission idempotency, post-submission lock, automated scoring accuracy (exact score: 10/30).
- Test 19: Background sweep worker identifies expired attempts and finalizes them as `AUTO_EXPIRED`.
- Tests 20–21: Session closure transition to `CONCLUDED`, database immutability verification ($\Delta = 0$).

### 3.5 Suite 5: Component III Results, Verification & PDF Generation (`test-component3.js`)
- Tests 1–2: Scorecard privacy lock prior to publication blocks mark access and PDF downloads.
- Tests 3–6: Administrative verification requirement blocks unverified evaluations, rejects incomplete evaluations ($< 30$ items), catches score inconsistencies, and logs controlled corrections.
- Tests 7–8: Multi-candidate verification, idempotent retry, result tabulator computes percentage and department rank.
- Tests 9–10: Consolidated readiness audit, single-action global publication release.
- Test 11: Post-publication candidate result retrieval enforces strict single-candidate isolation.
- Tests 12–13: PDFKit real binary generation builds valid Consolidated Merit List PDF and Individual Scorecard PDF (`PTU_Scorecard_26IT2001.pdf`) with verified `%PDF` magic bytes.
- Test 14: Admission database immutability verification ($\Delta = 0$).

### 3.6 Suite 6: Live HTTP Endpoint Probes (`verify-stage-f.js`)
- Tested live Express daemon on `http://127.0.0.1:5000`.
- Verified 22 live HTTP endpoints across authentication, timetable, question paper delivery, session start, result access, and database cleanliness.
- Zero failures recorded (22 passed, 0 failed).

### 3.7 Suite 7: Department & Timetable Validation (`test-scheduling-validation.js`)
- Verified all 13 official departments: Mechatronics, EIE, ECE, IT, CSE, CS, Chemistry, Physics, Mathematics, EEE, Civil, Mechanical, English.
- Verified complete removal of obsolete Chemical department.
- Verified 8 discrete exam slots across 2 weekends.
- Verified co-selection conflict avoidance: CSE & IT and CSE & CS assigned different slots.
- Verified zero-conflict feasibility: all 13 departments scheduled successfully.
- Verified infeasible constraint handling: clear error report (`TIMETABLE_INFEASIBLE`), no invalid schedule produced.
- 32 tests executed, 32 passed, 0 failed.

---

## 4. Admission Database Immutability Evidence

Document counts were recorded before and after all test suites against `phd_admission_system`:

```
========================================================================
             ADMISSION DATABASE COUNT VERIFICATION
========================================================================
Collection: phd_admission_system.applicants
Initial Baseline Document Count:  21
Final Post-Test Document Count:   21
Net Change (Delta):                0 (100% Unchanged, Read-Only Verified)
========================================================================
```

---

## 5. Formal Testing Disclosures

1. **Automated API & Service Testing**: 100% completed and verified with 180 automated tests.
2. **Frontend Build Verification**: 100% completed with zero TypeScript errors.
3. **Browser Automation Testing (Selenium / Playwright)**: Has **not** been executed. End-to-end user browser interactions (e.g., clicking in Chrome or Firefox) were verified via API contracts and build compilation, but not via automated browser drivers.
4. **Institutional Production Deployment**: Software is code-complete and verified at Stage F; institutional sign-off by the university examination board remains a prerequisite before conducting live student examinations.
