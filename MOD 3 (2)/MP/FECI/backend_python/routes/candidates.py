import time
from datetime import datetime
from bson import ObjectId
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from database import get_feci_db
from models.schemas import (
    CandidateCreate,
    CertificateVerificationUpdate,
    CandidateSignUpdate,
    CandidateRemarksUpdate,
)
from services.poe_sync_service import poe_sync_service
from services.stream_service import stream_service
from services.progression_service import run_automatic_progression
from services.candidate_mapper import (
    CANDIDATES_COLLECTION,
    get_candidates_collection,
    format_eligible_candidate,
    fetch_candidates,
    fetch_eligible_candidates,
    DEPT_CODE_TO_UI,
)
from config import DEPARTMENT_FULL_NAMES

router = APIRouter()

# ── Helpers ───────────────────────────────────────────────────────────────────

def _ui_to_dept_code(department: str) -> str:
    if not department:
        return "CSE"
    for code, label in DEPT_CODE_TO_UI.items():
        if label == department or code == department:
            return code
    return department


# ── SSE Stream ────────────────────────────────────────────────────────────────

@router.get("/stream")
async def candidates_stream(request: Request):
    """Server-Sent Events stream for real-time candidate sync notifications."""
    async def event_generator():
        async for event in stream_service.subscribe():
            if await request.is_disconnected():
                break
            yield f"event: {event['event']}\ndata: {event['data']}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


# ── GET all candidates ────────────────────────────────────────────────────────

@router.get("/")
def get_candidates():
    try:
        db = get_feci_db()
        raw = fetch_candidates(db)
        formatted = [format_eligible_candidate(c) for c in raw]
        return {"success": True, "data": formatted, "count": len(formatted)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── GET eligible candidates (dedicated endpoint) ─────────────────────────────

@router.get("/eligible")
def get_eligible_candidates():
    """Fetch documents from feci.candidates."""
    try:
        db = get_feci_db()
        raw = fetch_candidates(db)
        formatted = [format_eligible_candidate(c) for c in raw]
        return {"success": True, "data": formatted, "count": len(formatted)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



# ── Sync / Migrate ────────────────────────────────────────────────────────────

@router.post("/sync")
def sync_candidates():
    try:
        result = poe_sync_service.sync()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/migrate")
def migrate_candidates():
    """Backward-compatibility alias for /sync."""
    try:
        result = poe_sync_service.sync()
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── POST add candidate ────────────────────────────────────────────────────────

@router.post("/", status_code=201)
def add_candidate(body: CandidateCreate):
    try:
        db = get_feci_db()
        cand_id = body.candidateId or f"APP-{int(time.time() * 1000):x}".upper()
        dept_code = _ui_to_dept_code(body.department)
        year = (body.academicYear or "26")[:2]
        doc = {
            "app_id": cand_id,
            "dept_id": f"{year}{dept_code}{int(time.time()) % 10000:04d}",
            "name": body.name,
            "mail_id": body.email or "",
            "phone_no": "",
            "eligibility": "ELIGIBLE",
            "remarks": body.qualification or "-",
            "dept": DEPARTMENT_FULL_NAMES.get(body.department, body.department or ""),
            "dept_code": dept_code,
        }
        if body.gender:
            doc["gender"] = body.gender
        if body.caste:
            doc["caste"] = body.caste
        if body.entranceScore is not None:
            doc["entranceScore"] = float(body.entranceScore)
            doc["entranceExamScore"] = float(body.entranceScore)
        result = db[CANDIDATES_COLLECTION].insert_one(doc)
        inserted = db[CANDIDATES_COLLECTION].find_one({"_id": result.inserted_id})
        try:
            run_automatic_progression(db)
        except Exception as pe:
            print(f"[WARN] Automatic progression failed after add_candidate: {pe}")
        return {"success": True, "data": format_eligible_candidate(inserted)}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


# ── DELETE candidate ──────────────────────────────────────────────────────────

@router.delete("/{candidate_id}")
def delete_candidate(candidate_id: str):
    try:
        db = get_feci_db()
        try:
            obj_id = ObjectId(candidate_id)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid candidate ID format.")

        result = db[CANDIDATES_COLLECTION].delete_one({"_id": obj_id})
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Candidate record not found.")
        return {"success": True, "message": "Candidate record removed successfully."}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Certificate Verification ──────────────────────────────────────────────────

@router.put("/{candidate_id}/certificates")
def update_certificate_verification(candidate_id: str, body: CertificateVerificationUpdate):
    try:
        db = get_feci_db()
        candidates_coll = get_candidates_collection(db)

        candidate = None
        try:
            candidate = candidates_coll.find_one({"_id": ObjectId(candidate_id)})
        except Exception:
            pass

        if not candidate:
            id_query = {
                "$or": [
                    {"applicantId": candidate_id},
                    {"applicant_id": candidate_id},
                    {"candidateId": candidate_id},
                    {"app_id": candidate_id},
                    {"applicationId": candidate_id},
                ]
            }
            candidate = candidates_coll.find_one(id_query)

        if not candidate:
            raise HTTPException(status_code=404, detail=f"Candidate with ID '{candidate_id}' not found.")

        # Check if candidate is marked Absent (A)
        current_sign = (candidate.get("sign") or "").strip().upper()
        if current_sign == "A":
            raise HTTPException(
                status_code=400,
                detail="Candidate is marked Absent (A). Certificate verification is not allowed for absent candidates."
            )

        # Allow authorized evaluator to update certificate scrutiny statuses during verification

        verified_count = sum(1 for v in body.statuses.values() if v == "Verified")
        rejected_count = sum(1 for v in body.statuses.values() if v == "Rejected")
        na_count = sum(1 for v in body.statuses.values() if v == "Not Applicable")

        overall = body.overallStatus
        if not overall or overall == "Pending":
            if rejected_count > 0:
                overall = "Rejected"
            elif verified_count == 17 or (verified_count + na_count) == 17:
                overall = "Verified"
            elif verified_count > 0:
                overall = "Partially Verified"
            else:
                overall = "Pending"

        cert_data = {
            "statuses": body.statuses,
            "overallStatus": overall,
            "verifiedCount": verified_count,
            "totalEntries": body.totalEntries or 17,
            "notes": body.notes or "",
            "isLocked": True,
            "locked": True,
            "updatedAt": datetime.utcnow().isoformat(),
        }

        update_set = {
            "certificateVerification": cert_data,
            "certificate_verification": cert_data,
        }
        if body.remarks is not None:
            update_set["remarks"] = body.remarks
        existing_sign = (candidate.get("sign") or "").strip().upper()
        if existing_sign == "A":
            if body.sign and body.sign.strip().upper() != "A":
                raise HTTPException(
                    status_code=400,
                    detail="Candidate is permanently marked Absent (A) and the attendance status cannot be changed."
                )

        if body.sign in ("P", "A"):
            if existing_sign == "A" and body.sign != "A":
                raise HTTPException(
                    status_code=400,
                    detail="Candidate is permanently marked Absent (A) and the attendance status cannot be changed."
                )
            update_set["sign"] = body.sign
            if body.sign == "A":
                update_set["interviewStatus"] = "Absent"
                update_set["shortlistStatus"] = "Not Shortlisted"

        # Update candidate document in candidate collection and candidates collection
        filter_q = {"$or": [{"_id": candidate["_id"]}]}
        app_id_val = candidate.get("app_id") or candidate.get("applicantId") or candidate.get("applicant_id")
        if app_id_val:
            filter_q["$or"].extend([
                {"app_id": app_id_val},
                {"applicantId": app_id_val},
                {"applicant_id": app_id_val},
            ])

        db["candidate"].update_many(filter_q, {"$set": update_set})
        if "candidates" in db.list_collection_names():
            db["candidates"].update_many(filter_q, {"$set": update_set})

        # Sync to segregated certificate_verifications collection
        try:
            cid_val = candidate.get("candidateId") or str(candidate.get("_id"))
            cert_filter = {"$or": [{"candidateId": cid_val}, {"applicantId": app_id_val}]}
            cert_update = {
                "statuses": body.statuses,
                "overallStatus": update_set.get("certificateVerification.overallStatus"),
                "verifiedCount": update_set.get("certificateVerification.verifiedCount"),
                "totalEntries": update_set.get("certificateVerification.totalEntries", 17),
                "isLocked": update_set.get("certificateVerification.isLocked", False),
                "locked": update_set.get("certificateVerification.locked", False),
                "notes": update_set.get("certificateVerification.notes", ""),
                "updatedAt": update_set.get("certificateVerification.updatedAt"),
            }
            if "sign" in update_set:
                cert_update["sign"] = update_set["sign"]
            if "remarks" in update_set:
                cert_update["remarks"] = update_set["remarks"]
            db["certificate_verifications"].update_many(cert_filter, {"$set": cert_update}, upsert=True)
        except Exception as ex:
            print(f"[DB] Error updating certificate_verifications: {ex}")

        try:
            run_automatic_progression(db)
        except Exception as pe:
            print(f"[WARN] Automatic progression failed after certificate verification update: {pe}")

        updated_doc = candidates_coll.find_one({"_id": candidate["_id"]})
        return {
            "success": True,
            "message": "Certificate verification status updated successfully.",
            "data": format_eligible_candidate(updated_doc),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{candidate_id}/sign")
def update_candidate_sign(candidate_id: str, body: CandidateSignUpdate):
    try:
        db = get_feci_db()
        candidates_coll = get_candidates_collection(db)

        candidate = None
        try:
            candidate = candidates_coll.find_one({"_id": ObjectId(candidate_id)})
        except Exception:
            pass

        if not candidate:
            candidate = candidates_coll.find_one({
                "$or": [
                    {"applicantId": candidate_id},
                    {"applicant_id": candidate_id},
                    {"candidateId": candidate_id},
                    {"app_id": candidate_id},
                    {"applicationId": candidate_id},
                ]
            })

        if not candidate:
            raise HTTPException(status_code=404, detail=f"Candidate with ID '{candidate_id}' not found.")

        sign_val = body.sign.strip().upper()
        if sign_val not in ("P", "A"):
            raise HTTPException(status_code=400, detail="Sign must be either 'P' (Present) or 'A' (Absent).")

        # Check permanent lock: once marked Absent (A), cannot be changed
        existing_sign = (candidate.get("sign") or "").strip().upper()
        if existing_sign == "A" and sign_val != "A":
            raise HTTPException(
                status_code=400,
                detail="Candidate is permanently marked Absent (A) and the attendance status cannot be changed."
            )

        update_fields = {"sign": sign_val}
        if body.remarks is not None:
            update_fields["remarks"] = body.remarks
        if sign_val == "A":
            update_fields["interviewStatus"] = "Absent"
            update_fields["shortlistStatus"] = "Not Shortlisted"
        elif sign_val == "P":
            if candidate.get("interviewStatus") == "Absent":
                update_fields["interviewStatus"] = "Pending"

        filter_q = {"$or": [{"_id": candidate["_id"]}]}
        app_id_val = candidate.get("app_id") or candidate.get("applicantId") or candidate.get("applicant_id")
        if app_id_val:
            filter_q["$or"].extend([
                {"app_id": app_id_val},
                {"applicantId": app_id_val},
                {"applicant_id": app_id_val},
            ])

        db["candidate"].update_many(filter_q, {"$set": update_fields})
        if "candidates" in db.list_collection_names():
            db["candidates"].update_many(filter_q, {"$set": update_fields})

        # Sync sign to segregated certificate_verifications collection
        try:
            cid_val = candidate.get("candidateId") or str(candidate.get("_id"))
            cert_filter = {"$or": [{"candidateId": cid_val}, {"applicantId": app_id_val}]}
            db["certificate_verifications"].update_many(cert_filter, {"$set": update_fields}, upsert=True)
        except Exception as ex:
            print(f"[DB] Error updating certificate_verifications sign: {ex}")

        try:
            run_automatic_progression(db)
        except Exception as pe:
            print(f"[WARN] Automatic progression failed after certificate verification update: {pe}")

        updated_doc = candidates_coll.find_one({"_id": candidate["_id"]})
        return {
            "success": True,
            "message": f"Candidate sign status updated to '{sign_val}'.",
            "data": format_eligible_candidate(updated_doc),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{candidate_id}/remarks")
def update_candidate_remarks(candidate_id: str, body: CandidateRemarksUpdate):
    try:
        db = get_feci_db()
        candidates_coll = get_candidates_collection(db)

        candidate = None
        try:
            candidate = candidates_coll.find_one({"_id": ObjectId(candidate_id)})
        except Exception:
            pass

        if not candidate:
            candidate = candidates_coll.find_one({
                "$or": [
                    {"applicantId": candidate_id},
                    {"applicant_id": candidate_id},
                    {"candidateId": candidate_id},
                    {"app_id": candidate_id},
                    {"applicationId": candidate_id},
                ]
            })

        if not candidate:
            raise HTTPException(status_code=404, detail=f"Candidate with ID '{candidate_id}' not found.")

        update_fields = {"remarks": body.remarks}

        db["candidate"].update_one(
            {"_id": candidate["_id"]},
            {"$set": update_fields},
            upsert=False
        )
        if "candidates" in db.list_collection_names():
            db["candidates"].update_one(
                {"_id": candidate["_id"]},
                {"$set": update_fields},
                upsert=False
            )

        # Sync remarks to segregated certificate_verifications collection
        try:
            cid_val = candidate.get("candidateId") or str(candidate.get("_id"))
            app_id_val = candidate.get("app_id") or candidate.get("applicantId") or candidate.get("applicant_id")
            cert_filter = {"$or": [{"candidateId": cid_val}, {"applicantId": app_id_val}]}
            db["certificate_verifications"].update_many(cert_filter, {"$set": {"remarks": body.remarks}}, upsert=True)
        except Exception as ex:
            print(f"[DB] Error updating certificate_verifications remarks: {ex}")

        try:
            run_automatic_progression(db)
        except Exception as pe:
            print(f"[WARN] Automatic progression failed after certificate verification update: {pe}")

        updated_doc = candidates_coll.find_one({"_id": candidate["_id"]})
        return {
            "success": True,
            "message": "Candidate remarks updated successfully.",
            "data": format_eligible_candidate(updated_doc),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{candidate_id}/certificates")
def get_candidate_certificates(candidate_id: str):
    try:
        db = get_feci_db()
        candidates_coll = get_candidates_collection(db)
        candidate = None
        try:
            candidate = candidates_coll.find_one({"_id": ObjectId(candidate_id)})
        except Exception:
            pass
        if not candidate:
            candidate = candidates_coll.find_one({
                "$or": [
                    {"applicantId": candidate_id},
                    {"applicant_id": candidate_id},
                    {"candidateId": candidate_id},
                    {"app_id": candidate_id},
                    {"applicationId": candidate_id},
                ]
            })
        if not candidate:
            raise HTTPException(status_code=404, detail="Candidate not found.")

        cert_data = candidate.get("certificateVerification") or candidate.get("certificate_verification") or {
            "statuses": {},
            "overallStatus": "Pending",
            "verifiedCount": 0,
            "totalEntries": 17,
            "notes": "",
        }
        return {"success": True, "data": cert_data}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))




@router.get("/{candidate_id:path}/pdf")
def get_candidate_pdf_path(candidate_id: str, download: bool = False):
    """Stream official PhD admission PDF for candidate."""
    import urllib.parse
    from pathlib import Path
    from fastapi import Response
    from services.pdf_service import generate_candidate_pdf
    clean_id = urllib.parse.unquote(str(candidate_id or "")).strip()
    safe_cid = clean_id.replace("::", "_").replace("/", "_").replace("\\", "_")
    base_id = clean_id.split("::")[0].strip() if "::" in clean_id else clean_id
    disp = "attachment" if download else "inline"
    headers = {
        "Content-Disposition": f'{disp}; filename="{safe_cid}_admission_form.pdf"',
        "Content-Type": "application/pdf",
        "Cache-Control": "no-cache, no-store, must-revalidate",
    }
    try:
        pdf_bytes = generate_candidate_pdf(clean_id)
        return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)
    except Exception as e:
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
        raise HTTPException(status_code=404, detail=f"Admission form for '{clean_id}' could not be generated.")


@router.get("/pdf")
def get_candidate_pdf_query(candidate_id: str, download: bool = False):
    """Stream official PhD admission PDF via query parameter."""
    return get_candidate_pdf_path(candidate_id, download=download)


# ── Automatic Progression Endpoints ──────────────────────────────────────────

@router.post("/progress")
@router.post("/progression/run")
def trigger_progression():
    """Explicitly triggers automated progression across all PhD admission stages."""
    try:
        db = get_feci_db()
        result = run_automatic_progression(db)
        return {
            "success": True,
            "message": "Automatic candidate progression executed successfully.",
            "data": result,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Progression failed: {e}")


@router.get("/progression/status")
@router.get("/progression-status")
def get_progression_status():
    """Returns current progression status and stage metrics from process_status collection."""
    try:
        db = get_feci_db()
        status_doc = db["process_status"].find_one({"_id": "merit_shortlisting"})
        if not status_doc:
            res = run_automatic_progression(db)
            return {"success": True, "data": res}
        status_doc.pop("_id", None)
        return {"success": True, "data": status_doc}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

