# PTU Ph.D Admissions 2026–27 — Bundled Change Requirements (18 points)

Verbatim-intent summary of the approved change package for the portal. Authoritative source for all admission rules: `ptu-phd-admission-prospectus-2026-27.pdf` in this folder.

## 1. Remove unnecessary items from Applicant Dashboard

- A. Remove the displayed text "Stored permanently: Original mark type, raw value & normalized score" from the Applicant Academic/Marks UI. Do NOT delete the underlying database fields or calculation logic — this is display-only.
- B. Remove "Download Documents" from the Applicant Dashboard if it is a separate dashboard feature. Do NOT remove uploaded documents, document viewing, or upload functionality.

## 2. Admin Dashboard — full-screen professional admin UI

Remove the public/applicant website Header and Footer from the Admin Dashboard; it must use the full browser viewport containing only: admin sidebar/navigation, optional top bar, dashboard content, Scrutiny, Eligible Candidates, publishing controls, and other existing admin functions. Professional requirements: full-screen responsive layout, clean spacing, strong visual hierarchy, professional tables/filters/status badges/buttons, proper typography, Royal Blue + White PTU theme, no excessive decoration, no unnecessary gradients, no purple/neon/pink/orange, no huge empty spaces, no horizontal browser scrolling.

## 3. Scrutiny workflow — system decides first

Scrutiny staff must NOT manually determine eligibility from scratch. Flow: applicant enters academic details → uploads documents → SYSTEM evaluates eligibility using PTU rules (ELIGIBLE / INELIGIBLE) → Scrutiny Dashboard displays the system decision → officer reviews and APPROVES eligible candidates → approved candidates are prepared into department-wise lists → admin publishes → applicants view the published list. The officer primarily verifies/confirms the system-generated result.

## 4. Automatic eligibility engine

Use the prospectus's Programme-wise Intake and Eligibility table as the authoritative source; do not invent rules or use generic assumptions. Evaluate per department: UG degree, UG branch, PG degree, PG branch/specialization, qualifying PG marks/CGPA, applicable category relaxation, other prospectus conditions. Examples from the prospectus: CSE = B.E./B.Tech in CSE/IT/ECE AND M.E./M.Tech in CSE/IT/related; CS = MCA/M.S./M.Sc. in CS/IT or equivalent with B.Sc CS/BCA or equivalent; IT = B.E./B.Tech in IT/CSE/ECE/EEE/E&I AND M.E./M.Tech in IT/CSE or related. All remaining departments must follow their prospectus rows too. Build rules in a maintainable department-wise structure; extend the existing eligibility service rather than destroying it.

## 5. Cross-department eligibility

Applicants may apply to any department their qualifications satisfy; software-related applicants must not be restricted to one department. Each selected/interested department is evaluated independently (e.g., selecting CSE/CS/IT/ECE may yield ELIGIBLE/ELIGIBLE/ELIGIBLE/INELIGIBLE). Selection = interest; eligibility = system evaluation; approval = scrutiny; publication = admin.

## 6. Application ID — department-wise

One overall applicant identity (e.g., PHD20260001) but EACH department application gets its own unique department-wise Application ID. Published lists must show the department-wise application ID, not just the applicant ID. Use the existing atomic MongoDB counter mechanism; no duplicates; never regenerate on refresh/revisit.

## 7. Scrutiny Dashboard — professional redesign

Show system-generated results with columns: Application ID, Applicant ID, Scholar Name, Department, UG Qualification, PG Qualification, PG Branch/Specialization, PG Score, System Eligibility (ELIGIBLE/INELIGIBLE), Scrutiny Status (PENDING/APPROVED/REJECTED), Remarks, Action. Officers APPROVE system-eligible results; system-ineligible rows show the reason and cannot be silently approved as eligible (no silent override mechanism). The displayed reason must come from the actual eligibility engine (e.g., PG degree mismatch, PG branch mismatch, minimum PG marks not satisfied, required UG qualification not satisfied, required document missing/invalid).

## 8. Scrutiny filters

Status filters: All, System Eligible, System Ineligible, Scrutiny Pending, Approved, Rejected. Department filter: All + the departments actually configured in the project/prospectus (CSE, CS, IT, ECE, EEE, EIE/EI, ME, MCT, CE/Civil, CHE, MAT, PHY, ENG/HSS as applicable). Do not invent departments outside the project configuration.

## 9. Department-wise eligible candidate list

After scrutiny approval, lists are prepared per department (Application ID | Scholar Name | System Eligibility | Scrutiny Approval). Only candidates with System Eligibility = ELIGIBLE AND Scrutiny Status = APPROVED may appear — never ineligible, pending, or rejected candidates. Generated dynamically from MongoDB; no hardcoded candidates.

## 10. Admin publishes eligible list

Admin login → dashboard → Eligible Candidates / Publish Eligible List → select department → view approved candidates → generate department-wise PDF → preview → publish → visible to applicants. Publishing is separate per department; publishing one must not publish others. Persist publication status in MongoDB using the existing publication collection/mechanism; no duplicate records.

## 11. Downloadable department-wise PDF

Admin generates a professional PDF per department: heading "PTU Ph.D Admissions 2026–27", department name, "Eligible Candidates"; columns Sl. No., Department Application ID, Applicant ID, Scholar Name, Eligibility Status (optionally Scrutiny Approval Status, Publication Date). Only approved eligible candidates, with actual department-wise application IDs. Reuse the existing ReportLab infrastructure. Official-document formatting with page numbering and generated/published date; no unnecessary private applicant data.

## 12. Applicant view of published list

Applicants see, per department they applied to, either the Published Eligible List or "Not Published Yet" depending on that department's publication state. Unpublished lists stay hidden; lists are read-only; no internal scrutiny remarks or private administrative information in the applicant view. Applicants can view/download the published PDF.

## 13. Application flow — follow the prospectus

Per the prospectus, candidates eligible in more than one discipline submit separate applications per discipline: one applicant → multiple department applications → independent eligibility evaluation → independent scrutiny approval → independent status. Incomplete/ineligible applications are not called for the Entrance Test/Direct Interview, so entrance access depends on eligibility/approval/completion state.

## 14. Application fee / payment flow

Prospectus fee: ₹2,000; ₹1,000 for SC/ST, OBC, PwD and Women candidates. Implement category-driven fee via the existing simulated payment infrastructure — do not force ₹2,000 for everyone. Payment is tied to the correct department application; do not break the existing payment system.

## 15. Entrance examination flow

After eligible/approved + payment completed, the applicant proceeds to the entrance stage: 100 MCQs, 150 marks total, 3 hours; 50 discipline-specific questions × 2 marks = 100; 50 English & Analytical Skills questions × 1 mark = 50. Qualifying = 50% of maximum marks, 5% relaxation for SC/ST/OBC/EBC/Differently Abled. Qualifying candidates proceed to interview. GATE/UGC-NET/UGC-CSIR-NET (JRF/SLET) fellowship holders are exempt from the entrance examination. Do not invent exam marks/date/venue unless stored in the database/admin module.

## 16. Interview and final selection flow

Process: Entrance Test → Shortlisting → Interview → Final Selection. Weighting: 20% qualifying PG marks over the prescribed minimum + 30% entrance test marks + 50% interview marks. Use actual backend values; never calculate or display fake marks.

## 17. Do not overwrite the existing project

Do NOT: rewrite the frontend, rewrite FastAPI, replace MongoDB, add a second auth system, create duplicate application collections or payment systems, remove working document upload, remove working scrutiny or unrelated admin functionality, hardcode eligibility/candidates/published lists, or let applicants decide their own eligibility. DO: inspect existing code; extend existing services, schemas, and routes; reuse existing collections, auth, ReportLab infrastructure, and frontend API client.

## 18. Final testing

Test the complete workflow with multiple applicants (e.g., Applicant A eligible for CSE/CS/IT; Applicant B eligible for one department only). Verify: automatic per-department evaluation and correct results; scrutiny sees system results and can approve; only approved+eligible candidates enter department lists; admin selects a department, generates a PDF containing correct department-wise application IDs, and publishes; publication persists after refresh; applicants see published lists only; unpublished lists hidden; separate lists per department; no cross-applicant private data exposure; entrance workflow follows eligibility/payment state; no horizontal scrolling in Admin/Scrutiny dashboards; Admin Dashboard full-screen without public header/footer. Run the existing test suite and relevant API tests, then report: files changed, functionality changed, prospectus rules implemented, API/database changes, frontend changes, PDF changes, tests performed, results, and any PTU rules that could not be implemented because the prospectus is silent.