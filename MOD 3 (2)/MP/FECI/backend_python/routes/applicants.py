from fastapi import APIRouter, HTTPException, Response, Query
from pathlib import Path
import urllib.parse
from typing import Optional
from database import get_feci_db, get_phd_db
from config import DEPARTMENTS, CUTOFF_MULTIPLIER, DEPARTMENT_FULL_NAMES
from services.candidate_mapper import fetch_candidates, format_eligible_candidate

router = APIRouter()

DEPT_FULL = DEPARTMENT_FULL_NAMES

APPROVED_STATUSES = {"APPROVED", "APPROVE", "ACCEPTED", "CONFIRMED", "QUALIFIED"}


def _normalize_scrutiny(val) -> bool:
    if not val:
        return False
    return str(val).strip().upper() in APPROVED_STATUSES


from services.merit_service import is_shortlisting_completed


# ── /shortlisted ──────────────────────────────────────────────────────────────

@router.get("/shortlisted")
def get_shortlisted():
    """
    Return department-wise shortlisted data directly from the
    `shortlisted_candidates` collection in the `feci` database.
    """
    try:
        from services.shortlisted_service import get_shortlisted_response_data
        data = get_shortlisted_response_data()
        return {
            "success": True,
            "data": data,
        }
    except Exception as e:
        print(f"[ERROR] /api/applicants/shortlisted: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/shortlisted-candidates")
def get_shortlisted_candidates():
    """
    Direct access to all documents from the `shortlisted_candidates` collection.
    """
    try:
        from services.shortlisted_service import get_all_shortlisted_candidates
        candidates = get_all_shortlisted_candidates()
        return {
            "success": True,
            "count": len(candidates),
            "data": candidates,
        }
    except Exception as e:
        print(f"[ERROR] /api/applicants/shortlisted-candidates: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def _serve_shortlisted_pdf(candidate_id: str, download: bool = False):
    """Helper to generate and stream candidate admission PDF with robust ID resolution and disk fallback."""
    clean_id = urllib.parse.unquote(str(candidate_id or "")).strip()
    if not clean_id:
        raise HTTPException(status_code=400, detail="Candidate ID is required")

    safe_cid = clean_id.replace("::", "_").replace("/", "_").replace("\\", "_")
    base_id = clean_id.split("::")[0].strip() if "::" in clean_id else clean_id
    disp = "attachment" if download else "inline"
    headers = {
        "Content-Disposition": f'{disp}; filename="{safe_cid}_admission_form.pdf"',
        "Content-Type": "application/pdf",
        "Cache-Control": "no-cache, no-store, must-revalidate",
    }

    try:
        from services.pdf_service import generate_candidate_pdf
        pdf_bytes = generate_candidate_pdf(clean_id)
        return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)
    except Exception as e:
        print(f"[WARN] Dynamic PDF generation attempt for '{clean_id}' hit: {e}. Checking disk cache...", flush=True)

        # Disk fallback check
        base_dir = Path(__file__).resolve().parent.parent
        possible_files = [
            base_dir.parent / "frontend" / "public" / "admission_forms" / f"{safe_cid}_admission_form.pdf",
            base_dir.parent / "frontend" / "public" / "admission_forms" / f"{safe_cid}.pdf",
            base_dir.parent / "frontend" / "public" / "admission_forms" / f"{base_id}_admission_form.pdf",
            base_dir.parent / "frontend" / "public" / "admission_forms" / f"{base_id}.pdf",
            base_dir / "exports" / "shortlisted_pdfs" / f"{safe_cid}_admission_form.pdf",
            base_dir / "exports" / "shortlisted_pdfs" / f"{safe_cid}.pdf",
            base_dir / "exports" / "shortlisted_pdfs" / f"{base_id}_admission_form.pdf",
            base_dir / "exports" / "shortlisted_pdfs" / f"{base_id}.pdf",
        ]
        for fpath in possible_files:
            if fpath.exists():
                try:
                    with open(fpath, "rb") as f:
                        file_bytes = f.read()
                    if len(file_bytes) > 500:
                        return Response(content=file_bytes, media_type="application/pdf", headers=headers)
                except Exception:
                    continue

        raise HTTPException(status_code=404, detail=f"Admission form for candidate '{clean_id}' could not be generated.")


@router.get("/shortlisted/pdf")
def get_shortlisted_candidate_pdf_query(
    candidate_id: Optional[str] = Query(None),
    id: Optional[str] = Query(None),
    download: bool = False
):
    """
    Query-param endpoint: GET /api/applicants/shortlisted/pdf?candidate_id=...&download=true/false
    """
    cid = candidate_id or id
    if not cid:
        raise HTTPException(status_code=400, detail="candidate_id query parameter is required")
    return _serve_shortlisted_pdf(cid, download=download)


@router.get("/shortlisted/{candidate_id:path}/pdf")
def get_shortlisted_candidate_pdf_path(candidate_id: str, download: bool = False):
    """
    Path-based endpoint: GET /api/applicants/shortlisted/{candidate_id}/pdf?download=true/false
    """
    return _serve_shortlisted_pdf(candidate_id, download=download)


@router.get("/pdf")
def get_shortlisted_pdf_direct(
    candidate_id: Optional[str] = Query(None),
    id: Optional[str] = Query(None),
    download: bool = False
):
    """Direct endpoint: GET /api/applicants/pdf?candidate_id=..."""
    cid = candidate_id or id
    if not cid:
        raise HTTPException(status_code=400, detail="candidate_id query parameter is required")
    return _serve_shortlisted_pdf(cid, download=download)


# ── /department-wise ──────────────────────────────────────────────────────────

@router.get("/department-wise")
def get_department_wise_applicants():
    """
    Fetch PhD applicant records from MongoDB Atlas, fan-out by approved applications[],
    and group by department. One display row per approved department application entry.
    """
    try:
        phd_db = get_phd_db()
        colls = phd_db.list_collection_names()
        coll_name = "applicants" if "applicants" in colls else ("applicant" if "applicant" in colls else None)

        if not coll_name:
            return {
                "success": True,
                "data": {
                    "summary": {"totalActive": 0, "approved": 0, "pending": 0, "rejected": 0, "unknown": 0},
                    "departments": [],
                },
            }

        raw_applicants = list(phd_db[coll_name].find({}))

        # Only process applicants with a PHD... ID or with applications
        phd_applicants = [
            a for a in raw_applicants
            if str(a.get("applicant_id") or "").strip().upper().startswith("PHD") or a.get("applications")
        ]

        # Load all applications for these applicants
        all_apps = list(phd_db["applications"].find({}))
        apps_by_aid: dict = {}
        for app in all_apps:
            key = str(app.get("applicant_id") or "").strip()
            if key:
                apps_by_aid.setdefault(key, []).append(app)

        approved_count = 0
        pending_count = 0
        rejected_count = 0
        unknown_count = 0

        # department_groups: {dept_name: {activeCount, approvedCount, pendingCount, applicants[]}}
        dept_groups: dict = {}

        def _norm_status(val):
            if not val:
                return "Unknown"
            s = str(val).strip().upper()
            if s in {"APPROVED", "APPROVE", "ACCEPTED", "CONFIRMED", "QUALIFIED"}:
                return "Approved"
            if s in {"PENDING", "PAID", "IN PROGRESS", "IN_PROGRESS", "UNDER REVIEW", "APPLIED", "SUBMITTED", "ONGOING"}:
                return "Pending"
            if s in {"REJECTED", "REJECT", "INELIGIBLE", "NOT ELIGIBLE", "DISQUALIFIED", "CANCELLED"}:
                return "Rejected"
            return "Unknown"

        for a in phd_applicants:
            aid = str(a.get("applicant_id") or "").strip()
            name = str(a.get("name") or "Unknown").strip()
            email = str(a.get("email") or a.get("emailId") or "").strip()
            caste_raw = a.get("caste") or a.get("category") or "GENERAL"
            caste = "SC/ST" if caste_raw in ["SC", "ST"] else ("GENERAL" if caste_raw == "GE" else caste_raw)
            gender = a.get("gender") or "Male"
            acad_year = a.get("academicYear") or "26"

            # Use applications from phd_db["applications"], fall back to embedded a["applications"]
            apps_list = apps_by_aid.get(aid) or a.get("applications") or []

            if not apps_list:
                # No application entries — count status from top-level doc
                raw_status = a.get("status") or a.get("admission_status")
                norm = _norm_status(raw_status)
                if norm == "Approved":
                    approved_count += 1
                elif norm == "Pending":
                    pending_count += 1
                elif norm == "Rejected":
                    rejected_count += 1
                else:
                    unknown_count += 1
                continue

            # Fan-out: one display entry per applications[] entry
            for app in apps_list:
                raw_status = (
                    app.get("scrutiny_status")
                    or app.get("status")
                    or a.get("status")
                    or a.get("admission_status")
                    or ""
                )
                norm = _norm_status(raw_status)

                if norm == "Approved":
                    approved_count += 1
                elif norm == "Pending":
                    pending_count += 1
                elif norm == "Rejected":
                    rejected_count += 1
                else:
                    unknown_count += 1

                # Only include Approved entries in the active dept list
                if norm != "Approved":
                    continue

                raw_dept = (
                    app.get("department_code")
                    or app.get("department")
                    or a.get("department")
                    or "Unknown Department"
                )
                dept_name = str(raw_dept).strip()
                app_id = app.get("application_id") or app.get("applicationId")

                if dept_name not in dept_groups:
                    dept_groups[dept_name] = {
                        "department": dept_name,
                        "activeCount": 0,
                        "approvedCount": 0,
                        "pendingCount": 0,
                        "applicants": [],
                    }

                dept_groups[dept_name]["activeCount"] += 1
                dept_groups[dept_name]["approvedCount"] += 1
                dept_groups[dept_name]["applicants"].append({
                    "applicantId": aid,
                    "name": name,
                    "email": email,
                    "department": dept_name,
                    "category": caste,
                    "gender": gender,
                    "academicYear": acad_year,
                    "applicationId": app_id,
                    "status": "Approved",
                })

        total_active = approved_count

        departments_list = []
        for dname in sorted(dept_groups.keys()):
            dinfo = dept_groups[dname]
            dinfo["applicants"].sort(key=lambda x: x["applicantId"])
            departments_list.append(dinfo)

        return {
            "success": True,
            "data": {
                "summary": {
                    "totalActive": total_active,
                    "approved": approved_count,
                    "pending": pending_count,
                    "rejected": rejected_count,
                    "unknown": unknown_count,
                },
                "departments": departments_list,
            },
        }
    except Exception as e:
        print(f"[ERROR] /api/applicants/department-wise: {e}")
        raise HTTPException(status_code=500, detail=str(e))
