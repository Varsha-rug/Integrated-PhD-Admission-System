import hashlib
import threading
import time
from datetime import datetime
from bson import ObjectId
from pymongo import UpdateOne
from database import get_feci_db, get_phd_db
from config import DEPT_NAME_MAP
from services.stream_service import stream_service
from services.processing_service import process_candidates

# ─────────────────────────────────────────────────────────────────────────────
# Composite candidateId format:  "<applicant_id>::<dept_code>"
# e.g.  "PHD20260001::CSE"
#
# The displayed `applicantId` field always remains the bare applicant_id
# (e.g. "PHD20260001") so every page shows the correct human-readable ID.
# ─────────────────────────────────────────────────────────────────────────────

APPROVED_STATUSES = {
    "APPROVED", "APPROVE", "ACCEPTED", "CONFIRMED", "QUALIFIED"
}


def _normalize_scrutiny(val) -> bool:
    """Return True if the scrutiny/status value means Approved."""
    if not val:
        return False
    return str(val).strip().upper() in APPROVED_STATUSES


def _approved_dept_entries(applicant_id: str, applications_list: list) -> list:
    """
    Return one dict per approved applications[] entry for this applicant.
    Each dict carries keys: dept_code, application_id.
    """
    entries = []
    for app in applications_list:
        scrutiny = app.get("scrutiny_status") or app.get("status") or ""
        if not _normalize_scrutiny(scrutiny):
            continue
        raw_dept = (
            app.get("department_code")
            or DEPT_NAME_MAP.get(app.get("department", ""))
            or app.get("department")
            or ""
        )
        dept_code = str(raw_dept).strip() or "CSE"
        app_id = app.get("application_id") or app.get("applicationId")
        entries.append({
            "dept_code": dept_code,
            "application_id": app_id,
        })
    return entries


class SyncService:
    def __init__(self):
        self.is_listening = False
        self.is_syncing = False
        self.stop_requested = False
        self.stream_threads = []
        self.applicant_resume_token = None
        self.academic_resume_token = None

    def normalize_caste(self, raw):
        if not raw:
            return "GENERAL"
        c = str(raw).strip()
        if c in ["GE", "General"]:
            return "GENERAL"
        if c in ["SC", "ST"]:
            return "SC/ST"
        if c in ["CSE", "CS", "IT", "ECE", "EEE", "Chemical", "Civil", "Mechanical", "CHE", "MAT"]:
            return "GENERAL"
        return c

    def calculate_entrance_score(self, applicant_doc):
        if applicant_doc.get("entranceExamScore") is not None and isinstance(applicant_doc["entranceExamScore"], (int, float)):
            return applicant_doc["entranceExamScore"]
        if applicant_doc.get("entranceScore") is not None and isinstance(applicant_doc["entranceScore"], (int, float)):
            return applicant_doc["entranceScore"]
        id_str = str(applicant_doc["_id"])
        seed_str = id_str + str(applicant_doc.get("email") or applicant_doc.get("name") or "")
        hash_digest = hashlib.sha256(seed_str.encode("utf-8")).hexdigest()
        return int(hash_digest[:8], 16) % 101

    def derive_qualification(self, academic_docs, fallback="—"):
        if not academic_docs:
            return fallback
        docs = academic_docs if isinstance(academic_docs, list) else [academic_docs]
        if not docs:
            return fallback
        primary = docs[0]
        if primary.get("pg_degree"):
            pg_branch = primary.get("pg_branch")
            return f"{primary['pg_degree']} in {pg_branch}" if pg_branch else primary["pg_degree"]
        if primary.get("ug_degree"):
            ug_branch = primary.get("ug_branch")
            return f"{primary['ug_degree']} in {ug_branch}" if ug_branch else primary["ug_degree"]
        return fallback

    def sync_applicant(self, applicant_id_or_doc):
        """
        Sync one applicant from phd_db → feci.candidates.
        Creates/updates one candidates record per approved dept application.
        Returns list of synced candidate docs.
        """
        phd_db = get_phd_db()
        feci_db = get_feci_db()
        applicants_coll = phd_db["applicants"]
        candidates_coll = feci_db["candidates"]

        if isinstance(applicant_id_or_doc, str):
            query = [
                {"applicant_id": applicant_id_or_doc},
                {"candidateId": applicant_id_or_doc},
                {"candidate_id": applicant_id_or_doc},
            ]
            if len(applicant_id_or_doc) == 24:
                try:
                    query.append({"_id": ObjectId(applicant_id_or_doc)})
                except Exception:
                    pass
            applicant = applicants_coll.find_one({"$or": query})
        else:
            applicant = applicant_id_or_doc

        if not applicant:
            print(f"[SYNC] Applicant not found for: {applicant_id_or_doc}")
            return []

        id_str = str(applicant["_id"])
        bare_applicant_id = (
            applicant.get("applicant_id")
            or applicant.get("candidateId")
            or applicant.get("candidate_id")
            or applicant.get("applicantId")
            or f"APP-{id_str[-8:].upper()}"
        ).strip()

        # Fetch related collections
        academic_details_list = list(phd_db["academic_details"].find({"applicant_id": bare_applicant_id}))
        applications_from_coll = list(phd_db["applications"].find({"applicant_id": bare_applicant_id}))
        # Fall back to embedded applications[] inside the applicant doc
        applications_list = applications_from_coll or applicant.get("applications") or []

        # Shared fields from applicant doc
        caste = self.normalize_caste(applicant.get("caste") or applicant.get("Caste") or applicant.get("category"))
        gender = applicant.get("gender") or applicant.get("Gender") or "Male"
        name = applicant.get("name") or applicant.get("fullName") or applicant.get("full_name") or "Unknown"
        email = applicant.get("email") or applicant.get("emailId") or applicant.get("email_id") or ""
        state_str = str(applicant.get("state_ut_os") or "").lower()
        state_category = "Pondicherry" if ("puducherry" in state_str or "pondicherry" in state_str) else "Other State"
        entrance_score = self.calculate_entrance_score(applicant)

        academic_year = applicant.get("academicYear") or applicant.get("academic_year") or applicant.get("year")
        if not academic_year and applicant.get("created_at"):
            try:
                academic_year = str(applicant["created_at"])[:4][-2:]
            except Exception:
                academic_year = "26"
        academic_year = academic_year or "26"

        # Academic payload
        academic_payload = None
        qualification = applicant.get("qualification") or applicant.get("degree") or "—"
        if academic_details_list:
            if len(academic_details_list) == 1:
                academic_payload = dict(academic_details_list[0])
                if "_id" in academic_payload:
                    academic_payload["_id"] = str(academic_payload["_id"])
            else:
                academic_payload = []
                for doc in academic_details_list:
                    d = dict(doc)
                    if "_id" in d:
                        d["_id"] = str(d["_id"])
                    academic_payload.append(d)
            qualification = self.derive_qualification(academic_details_list, qualification)

        # Expand to one row per approved dept application
        dept_entries = _approved_dept_entries(bare_applicant_id, applications_list)

        # Fallback: if no approved application entries exist, skip this applicant
        if not dept_entries:
            print(f"[SYNC] No approved dept applications for {bare_applicant_id} — skipping.")
            # Remove any previously synced rows for this applicant
            candidates_coll.delete_many({
                "candidateId": {"$regex": f"^{bare_applicant_id}::"}
            })
            return []

        synced = []
        seen_candidate_ids = set()

        for entry in dept_entries:
            dept_code = entry["dept_code"]
            app_id = entry["application_id"]
            composite_id = f"{bare_applicant_id}::{dept_code}"
            seen_candidate_ids.add(composite_id)

            update_fields = {
                "name": name,
                "email": email,
                "department": dept_code,
                "category": dept_code,
                "caste": caste,
                "gender": gender,
                "academicYear": academic_year,
                "qualification": qualification,
                "academicDetails": academic_payload,
                "sourceId": id_str,
                "applicationId": app_id,
                "applicantId": bare_applicant_id,
                "applicant_id": bare_applicant_id,
                # Keep composite key in candidateId for DB uniqueness
                "candidateId": composite_id,
            }

            # Map dept_id from phd_admission_system.eligible_candidates if available
            try:
                ec_doc = phd_db["eligible_candidates"].find_one({
                    "app_id": bare_applicant_id,
                    "dept_code": {"$regex": f"^{dept_code}$", "$options": "i"}
                })
                if ec_doc and ec_doc.get("dept_id"):
                    update_fields["dept_id"] = ec_doc.get("dept_id")
            except Exception:
                pass

            insert_defaults = {
                "entranceScore": entrance_score,
                "entranceExamScore": entrance_score,
                "eligibilityStatus": "Pending",
                "interviewStatus": "Pending",
                "maxInterviewMarks": 50,
                "interviewMarks": None,
                "interviewDate": None,
                "interviewNotes": "",
                "stateCategory": state_category,
                "meritScore": None,
                "categoryRank": None,
                "stateRank": None,
                "shortlistStatus": "Pending Interview",
                "rank": None,
                "cutoff": None,
            }

            candidates_coll.update_one(
                {"candidateId": composite_id},
                {
                    "$set": update_fields,
                    "$setOnInsert": insert_defaults,
                },
                upsert=True
            )

            candidate = candidates_coll.find_one({"candidateId": composite_id})
            candidate["_id"] = str(candidate["_id"])
            synced.append(candidate)
            print(f"[SYNC] Synced dept row: {composite_id} ({name})")

        # Remove stale dept rows for this applicant that are no longer approved
        candidates_coll.delete_many({
            "applicant_id": bare_applicant_id,
            "candidateId": {"$nin": list(seen_candidate_ids)},
        })

        return synced

    def handle_academic_change(self, academic_doc):
        if not academic_doc or not academic_doc.get("applicant_id"):
            return None
        applicant_id = str(academic_doc["applicant_id"]).strip()
        print(f"[SYNC] Academic details changed for applicant: {applicant_id}. Updating candidate records...")
        synced_list = self.sync_applicant(applicant_id)
        for updated in synced_list:
            stream_service.broadcast("CANDIDATE_SYNC", {
                "action": "UPDATE",
                "candidateId": updated["candidateId"],
                "applicantId": updated.get("applicantId"),
                "data": updated,
            })
        return synced_list

    def handle_academic_delete(self, deleted_id, applicant_id=None):
        feci_db = get_feci_db()
        candidates_coll = feci_db["candidates"]

        if applicant_id:
            synced_list = self.sync_applicant(applicant_id)
            for updated in synced_list:
                stream_service.broadcast("CANDIDATE_SYNC", {
                    "action": "UPDATE",
                    "candidateId": updated["candidateId"],
                    "applicantId": updated.get("applicantId"),
                    "data": updated,
                })
            return synced_list

        # Find candidates with matching academicDetails._id
        affected = list(candidates_coll.find({
            "$or": [
                {"academicDetails._id": str(deleted_id)},
                {"academicDetails._id": ObjectId(deleted_id) if len(str(deleted_id)) == 24 else None}
            ]
        }))
        for candidate in affected:
            candidates_coll.update_one(
                {"_id": candidate["_id"]},
                {"$set": {"academicDetails": None, "qualification": "—"}}
            )
            candidate["academicDetails"] = None
            candidate["qualification"] = "—"
            candidate["_id"] = str(candidate["_id"])
            print(f"[SYNC] Cleared academic details for: {candidate.get('candidateId')}")
            stream_service.broadcast("CANDIDATE_SYNC", {
                "action": "UPDATE",
                "candidateId": candidate["candidateId"],
                "applicantId": candidate.get("applicantId"),
                "data": candidate,
            })
        return affected

    def handle_applicant_delete(self, deleted_source_id=None, deleted_applicant_id=None):
        feci_db = get_feci_db()
        candidates_coll = feci_db["candidates"]

        if deleted_applicant_id:
            # Remove all dept rows for this applicant
            rows = list(candidates_coll.find({"applicant_id": deleted_applicant_id}))
        elif deleted_source_id:
            rows = list(candidates_coll.find({"sourceId": str(deleted_source_id)}))
        else:
            return None

        if not rows:
            return None

        ids_to_delete = [r["_id"] for r in rows]
        candidates_coll.delete_many({"_id": {"$in": ids_to_delete}})
        print(f"[SYNC] Removed {len(rows)} candidate dept rows for applicant {deleted_applicant_id or deleted_source_id}")

        for r in rows:
            stream_service.broadcast("CANDIDATE_SYNC", {
                "action": "DELETE",
                "candidateId": r.get("candidateId"),
                "applicantId": r.get("applicantId"),
                "_id": str(r["_id"]),
            })
        return rows

    def full_sync(self):
        if self.is_syncing:
            print("[SYNC] Full synchronization is already in progress, skipping duplicate call.")
            return {"inProgress": True}

        self.is_syncing = True
        print("[SYNC] Starting full department-wise synchronization...")

        try:
            phd_db = get_phd_db()
            feci_db = get_feci_db()
            applicants_coll = phd_db["applicants"]
            academic_coll = phd_db["academic_details"]
            applications_coll = phd_db["applications"]
            candidates_coll = feci_db["candidates"]

            all_applicants = list(applicants_coll.find({}))
            print(f"[SYNC] Found {len(all_applicants)} applicants in phd_admission_system.applicants")

            if not all_applicants:
                self.is_syncing = False
                return {"success": True, "count": 0, "message": "Source collection is empty."}

            all_academic = list(academic_coll.find({}))
            academic_by_app_id = {}
            for acad in all_academic:
                key = str(acad.get("applicant_id") or "").strip()
                if key:
                    academic_by_app_id.setdefault(key, []).append(acad)
            print(f"[SYNC] Found {len(all_academic)} academic detail records.")

            all_applications = list(applications_coll.find({}))
            apps_by_applicant_id = {}
            for app in all_applications:
                key = str(app.get("applicant_id") or "").strip()
                if key:
                    apps_by_applicant_id.setdefault(key, []).append(app)
            print(f"[SYNC] Found {len(all_applications)} applications.")

            all_eligible_candidates = list(phd_db["eligible_candidates"].find({})) if "eligible_candidates" in phd_db.list_collection_names() else []
            ec_dept_id_map = {}
            for ec in all_eligible_candidates:
                a_id = (ec.get("app_id") or "").strip()
                d_code = (ec.get("dept_code") or "").strip().upper()
                d_id = ec.get("dept_id")
                if a_id and d_code and d_id:
                    ec_dept_id_map[(a_id, d_code)] = d_id
            print(f"[SYNC] Loaded {len(ec_dept_id_map)} dept_id mappings from eligible_candidates.")

            bulk_ops = []
            all_synced_composite_ids = set()

            for applicant in all_applicants:
                id_str = str(applicant["_id"])
                bare_applicant_id = (
                    applicant.get("applicant_id")
                    or applicant.get("candidateId")
                    or applicant.get("candidate_id")
                    or applicant.get("applicantId")
                    or f"APP-{id_str[-8:].upper()}"
                ).strip()

                # Use applications from separate collection; fall back to embedded applications[]
                applicant_apps = apps_by_applicant_id.get(bare_applicant_id) or applicant.get("applications") or []
                dept_entries = _approved_dept_entries(bare_applicant_id, applicant_apps)

                if not dept_entries:
                    # No approved applications — do not create any row
                    continue

                # Shared fields
                caste = self.normalize_caste(applicant.get("caste") or applicant.get("Caste") or applicant.get("category"))
                gender = applicant.get("gender") or applicant.get("Gender") or "Male"
                name = applicant.get("name") or applicant.get("fullName") or applicant.get("full_name") or "Unknown"
                email = applicant.get("email") or applicant.get("emailId") or applicant.get("email_id") or ""
                state_str = str(applicant.get("state_ut_os") or "").lower()
                state_category = "Pondicherry" if ("puducherry" in state_str or "pondicherry" in state_str) else "Other State"
                entrance_score = self.calculate_entrance_score(applicant)

                academic_year = applicant.get("academicYear") or applicant.get("academic_year") or applicant.get("year")
                if not academic_year and applicant.get("created_at"):
                    try:
                        academic_year = str(applicant["created_at"])[:4][-2:]
                    except Exception:
                        academic_year = "26"
                academic_year = academic_year or "26"

                acad_docs = academic_by_app_id.get(bare_applicant_id, [])
                academic_payload = None
                qualification = applicant.get("qualification") or applicant.get("degree") or "—"
                if acad_docs:
                    if len(acad_docs) == 1:
                        academic_payload = dict(acad_docs[0])
                        if "_id" in academic_payload:
                            academic_payload["_id"] = str(academic_payload["_id"])
                    else:
                        academic_payload = []
                        for doc in acad_docs:
                            d = dict(doc)
                            if "_id" in d:
                                d["_id"] = str(d["_id"])
                            academic_payload.append(d)
                    qualification = self.derive_qualification(acad_docs, qualification)

                for entry in dept_entries:
                    dept_code = entry["dept_code"]
                    app_id = entry["application_id"]
                    composite_id = f"{bare_applicant_id}::{dept_code}"
                    all_synced_composite_ids.add(composite_id)

                    set_payload = {
                        "name": name,
                        "email": email,
                        "department": dept_code,
                        "category": dept_code,
                        "caste": caste,
                        "gender": gender,
                        "academicYear": academic_year,
                        "qualification": qualification,
                        "academicDetails": academic_payload,
                        "sourceId": id_str,
                        "applicationId": app_id,
                        "applicantId": bare_applicant_id,
                        "applicant_id": bare_applicant_id,
                        "candidateId": composite_id,
                    }
                    ec_dept_id = ec_dept_id_map.get((bare_applicant_id, dept_code.upper()))
                    if ec_dept_id:
                        set_payload["dept_id"] = ec_dept_id

                    bulk_ops.append(UpdateOne(
                        {"candidateId": composite_id},
                        {
                            "$set": set_payload,
                            "$setOnInsert": {
                                "entranceScore": entrance_score,
                                "entranceExamScore": entrance_score,
                                "eligibilityStatus": "Pending",
                                "interviewStatus": "Pending",
                                "maxInterviewMarks": 50,
                                "interviewMarks": None,
                                "interviewDate": None,
                                "interviewNotes": "",
                                "stateCategory": state_category,
                                "meritScore": None,
                                "categoryRank": None,
                                "stateRank": None,
                                "shortlistStatus": "Pending Interview",
                                "rank": None,
                                "cutoff": None,
                            }
                        },
                        upsert=True
                    ))

            if bulk_ops:
                res = candidates_coll.bulk_write(bulk_ops)
                print(f"[SYNC] Bulk sync: Upserted={res.upserted_count}, Modified={res.modified_count}, Matched={res.matched_count}")

            # Remove orphan rows whose composite ID is no longer in synced set
            orphans = list(candidates_coll.find({"candidateId": {"$nin": list(all_synced_composite_ids)}}))
            if orphans:
                print(f"[SYNC] Removing {len(orphans)} obsolete candidate dept rows.")
                candidates_coll.delete_many({"_id": {"$in": [o["_id"] for o in orphans]}})

            # Run eligibility/ranking
            process_candidates()
            print("[SYNC] Full department-wise synchronization complete.")
            self.is_syncing = False
            return {"success": True, "count": len(all_synced_composite_ids)}

        except Exception as e:
            print(f"[SYNC ERROR] Full sync error: {e}")
            self.is_syncing = False
            raise e

    def _watch_applicants(self):
        while not self.stop_requested:
            try:
                phd_db = get_phd_db()
                options = {"full_document": "updateLookup"}
                if self.applicant_resume_token:
                    options["resume_after"] = self.applicant_resume_token

                with phd_db["applicants"].watch([], **options) as stream:
                    print("[CHANGE STREAM: applicants] Monitoring stream active.")
                    for change in stream:
                        if self.stop_requested:
                            break
                        self.applicant_resume_token = change.get("_id")
                        op = change.get("operationType")
                        doc_id = change.get("documentKey", {}).get("_id")
                        print(f"[CHANGE STREAM: applicants] Event: {op} for {doc_id}")

                        if op in ["insert", "update", "replace"]:
                            doc = change.get("fullDocument")
                            if doc:
                                synced_list = self.sync_applicant(doc)
                                for updated in synced_list:
                                    stream_service.broadcast("CANDIDATE_SYNC", {
                                        "action": "INSERT" if op == "insert" else "UPDATE",
                                        "candidateId": updated["candidateId"],
                                        "applicantId": updated.get("applicantId"),
                                        "data": updated,
                                    })
                        elif op == "delete":
                            self.handle_applicant_delete(deleted_source_id=doc_id)
            except Exception as e:
                if self.stop_requested:
                    break
                print(f"[CHANGE STREAM: applicants] Stream error: {e}. Reconnecting in 5s...")
                time.sleep(5)

    def _watch_academic(self):
        while not self.stop_requested:
            try:
                phd_db = get_phd_db()
                options = {"full_document": "updateLookup"}
                if self.academic_resume_token:
                    options["resume_after"] = self.academic_resume_token

                with phd_db["academic_details"].watch([], **options) as stream:
                    print("[CHANGE STREAM: academic_details] Monitoring stream active.")
                    for change in stream:
                        if self.stop_requested:
                            break
                        self.academic_resume_token = change.get("_id")
                        op = change.get("operationType")
                        doc_id = change.get("documentKey", {}).get("_id")
                        print(f"[CHANGE STREAM: academic_details] Event: {op} for {doc_id}")

                        if op in ["insert", "update", "replace"]:
                            doc = change.get("fullDocument")
                            if doc:
                                self.handle_academic_change(doc)
                        elif op == "delete":
                            self.handle_academic_delete(deleted_id=doc_id)
            except Exception as e:
                if self.stop_requested:
                    break
                print(f"[CHANGE STREAM: academic_details] Stream error: {e}. Reconnecting in 5s...")
                time.sleep(5)

    def start_change_stream_listeners(self):
        if self.is_listening:
            return
        from database import get_client
        if get_client() is None:
            print("[CHANGE STREAM] Offline mode active; skipping MongoDB change stream listeners.")
            return
        self.stop_requested = False
        self.is_listening = True

        t1 = threading.Thread(target=self._watch_applicants, daemon=True)
        t2 = threading.Thread(target=self._watch_academic, daemon=True)
        self.stream_threads = [t1, t2]
        t1.start()
        t2.start()
        print("[CHANGE STREAM] Background change stream threads started successfully.")

    def stop_change_stream_listeners(self):
        self.stop_requested = True
        self.is_listening = False
        print("[CHANGE STREAM] Stop requested for change stream threads.")


sync_service = SyncService()
