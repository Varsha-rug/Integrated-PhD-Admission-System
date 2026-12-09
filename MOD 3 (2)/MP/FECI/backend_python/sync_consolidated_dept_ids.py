import re
import sys
from pathlib import Path

backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from database import get_feci_db, get_phd_db

feci = get_feci_db()
phd = get_phd_db()

dept_id_map = {}
for c in feci["candidates"].find({}):
    aid = (c.get("applicantId") or c.get("app_id") or "").strip()
    dc = (c.get("dept_code") or c.get("department") or "").strip().upper()
    did = c.get("dept_id")
    if aid and did and not str(did).isdigit():
        if dc:
            dept_id_map[(aid, dc)] = str(did).strip()
        if aid not in dept_id_map:
            dept_id_map[aid] = str(did).strip()

for ec in phd["eligible_candidates"].find({}):
    aid = (ec.get("app_id") or ec.get("applicantId") or "").strip()
    dc = (ec.get("dept_code") or "").strip().upper()
    did = ec.get("dept_id")
    if aid and did and not str(did).isdigit():
        if dc and (aid, dc) not in dept_id_map:
            dept_id_map[(aid, dc)] = str(did).strip()
        if aid not in dept_id_map:
            dept_id_map[aid] = str(did).strip()

for col in phd.list_collection_names():
    if col.startswith("eligible_candidates_"):
        dcode = col.replace("eligible_candidates_", "").upper()
        for ec in phd[col].find({}):
            aid = (ec.get("app_id") or ec.get("applicantId") or "").strip()
            did = ec.get("dept_id")
            if aid and did and not str(did).isdigit():
                if (aid, dcode) not in dept_id_map:
                    dept_id_map[(aid, dcode)] = str(did).strip()
                if aid not in dept_id_map:
                    dept_id_map[aid] = str(did).strip()

print(f"[INFO] Loaded {len(dept_id_map)} authoritative dept_id mappings.")

dept_alias = {
    "CIVIL": "CE", "CE": "CE",
    "CHEMICAL": "CHE", "CHE": "CHE",
    "MECHANICAL": "ME", "ME": "ME",
    "ELECTRICAL": "EEE", "EEE": "EEE",
    "ELECTRONICS": "ECE", "ECE": "ECE",
    "EI": "EIE", "EIE": "EIE", "INSTRUMENTATION": "EIE",
    "ENGLISH": "ENG", "ENG": "ENG",
    "IT": "IT", "INFORMATION TECHNOLOGY": "IT",
    "CSE": "CSE", "COMPUTER SCIENCE": "CSE", "COMPUTER SCIENCE AND ENGINEERING": "CSE"
}

dept_colls = [n for n in feci.list_collection_names() if n.startswith("consolidated_")]
print(f"[INFO] Processing {len(dept_colls)} consolidated collections: {dept_colls}")

total_updated = 0
for col_name in dept_colls:
    coll = feci[col_name]
    docs = list(coll.find({}))
    col_updated = 0
    for d in docs:
        aid = str(d.get("app_id") or d.get("applicantId") or d.get("applicant_id") or d.get("regNo") or str(d.get("candidateId") or "").split("::")[0]).strip()
        dept = str(d.get("dept_code") or d.get("department") or col_name.replace("consolidated_", "")).strip().upper()
        norm_dept = dept_alias.get(dept, dept)

        did = d.get("dept_id")
        if not did or str(did).isdigit() or did in ("1", "2", 1, 2):
            did = dept_id_map.get((aid, norm_dept)) or dept_id_map.get((aid, dept)) or dept_id_map.get(aid)
            if not did and aid:
                num = re.sub(r"\D", "", aid)[-4:] or "1001"
                did = f"26{norm_dept}{num.zfill(4)}"

        app_id = aid if aid.startswith("PHD") else (str(d.get("applicantId")) if str(d.get("applicantId")).startswith("PHD") else aid)

        set_fields = {}
        if d.get("app_id") != app_id:
            set_fields["app_id"] = str(app_id)
        if d.get("dept_id") != did:
            set_fields["dept_id"] = str(did)
        if d.get("applicationId") != did:
            set_fields["applicationId"] = str(did)

        if len(set_fields) > 0:
            coll.update_one({"_id": d["_id"]}, {"$set": set_fields})
            col_updated += 1
            total_updated += 1

    print(f"  [{col_name}] Updated {col_updated}/{len(docs)} documents.")

print(f"\n[SUCCESS] Successfully updated {total_updated} documents across all consolidated collections.")
