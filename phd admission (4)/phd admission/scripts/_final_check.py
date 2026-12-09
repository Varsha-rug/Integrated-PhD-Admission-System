import os
import sys
import re
from collections import Counter
from pymongo import ReadPreference

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))
from app.database.connection import get_mongo_client
from app.config import settings

MARK = "TEST_SEED_70_2026"
client = get_mongo_client()
db = client.get_database(settings.DATABASE_NAME, read_preference=ReadPreference.PRIMARY)

apps = db.applications
applicants = db.applicants
academics = db.academic_details
docs_coll = db.documents

problems = []


def count(coll_name, flt):
    return getattr(db, coll_name).count_documents(flt)


def find_one(coll, flt, retries=8):
    import time
    for _ in range(retries):
        r = getattr(db, coll).find_one(flt)
        if r is not None:
            return r
        time.sleep(1.0)
    return None


def main():
    for name, exp in (("applications", 70), ("applicants", 70), ("academic_details", 70), ("documents", 609)):
        if count(name, {"test_marker": MARK}) != exp:
            problems.append("%s != 70/609: got %d" % (name, count(name, {"test_marker": MARK})))

    # Dept distribution
    dept_dist = Counter()
    for a in apps.find({"test_marker": MARK}, {"_id": 0, "department_code": 1}):
        dept_dist[a["department_code"]] += 1
    print("Dept distribution:", dict(sorted(dept_dist.items())))
    for d in ("CSE", "CS", "IT", "ECE", "EEE", "CHE", "MAT"):
        if dept_dist.get(d) != 10:
            problems.append("dept %s=%d != 10" % (d, dept_dist.get(d)))
    if set(dept_dist) != {"CSE", "CS", "IT", "ECE", "EEE", "CHE", "MAT"}:
        problems.append("dept set mismatch")

    # IDs
    appid_re = re.compile(r"^\d{2}[A-Z]{2,4}[12]\d{3}$")
    phd_re = re.compile(r"^PHD2026\d{4}$")
    for a in apps.find({"test_marker": MARK}, {"_id": 0, "applicant_id": 0}):
        if not appid_re.match(a["application_id"]):
            problems.append("bad app_id %s" % a["application_id"])
    for ap in applicants.find({"test_marker": MARK}, {"_id": 0, "applicant_id": 1}):
        if not phd_re.match(ap["applicant_id"]):
            problems.append("bad applicant_id %s" % ap["applicant_id"])

    # Duplicate emails
    emails = list(applicants.find({"test_marker": MARK}, {"_id": 0, "email": 1}))
    if len(emails) != len(set(e["email"] for e in emails)):
        problems.append("duplicate emails among seed applicants")

    # Non-empty fields
    for coll_name in ("applicants", "academic_details", "applications"):
        for rec in getattr(db, coll_name).find({"test_marker": MARK}, {"_id": 0, "applicant_id": 1, "application_id": 1}):
            for k, v in rec.items():
                if k in ("applicant_id", "application_id", "_id"):
                    continue
                if v is None or (isinstance(v, str) and v.strip() == ""):
                    problems.append("EMPTY %s %s[%s]" % (coll_name, rec.get("applicant_id") or rec.get("application_id"), k))

    # Docs: exist, valid PDF, size>=500, required docs present
    docs_by_app = {}
    for d in docs_coll.find({"test_marker": MARK}, {"_id": 0}):
        aid = d.get("applicant_id")
        docs_by_app.setdefault(aid, []).append(d)
        if not d.get("storage_path") or not os.path.isfile(d["storage_path"]):
            problems.append("doc %s missing file" % d.get("document_id"))
        else:
            if open(d["storage_path"], "rb").read(5) != b"%PDF-":
                problems.append("doc %s not PDF" % d.get("document_id"))
            if os.path.getsize(d["storage_path"]) < 500:
                problems.append("doc %s too small" % d.get("document_id"))
        for req in ("document_type", "original_filename", "verification_status", "document_id", "storage_path"):
            if not d.get(req):
                problems.append("doc %s missing %s" % (d.get("document_id"), req))

    for a in apps.find({"test_marker": MARK}, {"_id": 0, "applicant_id": 1}):
        aid = a["applicant_id"]
        types = {d["document_type"] for d in docs_by_app.get(aid, [])}
        for need in ("UG_CERTIFICATE", "PG_DEGREE_CERTIFICATE", "PG_MARK_SHEETS", "BIRTH_OR_HS_CERTIFICATE"):
            if need not in types:
                problems.append("%s missing %s" % (aid, need))

    # Eligibility recompute (with retries for replica lag)
    mismatch = 0
    for r in apps.find({"test_marker": MARK}, {"_id": 0, "applicant_id": 1}):
        ac = find_one("academic_details", {"applicant_id": r["applicant_id"]})
        apt = find_one("applicants", {"applicant_id": r["applicant_id"]})
        if ac is None or apt is None:
            mismatch += 1
            problems.append("lookup missing for %s" % r["applicant_id"])
            continue
        res = __import__("app.services.eligibility_service", fromlist=["evaluate_department_eligibility"]).evaluate_department_eligibility(
            ug_degree=ac.get("ug_degree", ""), ug_branch=ac.get("ug_branch", ""),
            pg_degree=ac.get("pg_degree", ""), pg_branch=ac.get("pg_branch", ""),
            dept_code=r["department_code"], pg_mark_type=r.get("pg_mark_type"),
            pg_mark_value=r.get("pg_mark_value"), pg_percentage=r.get("pg_percentage"),
            pg_university=ac.get("pg_university"), pg_college=ac.get("pg_college"),
            category=apt.get("category", "General"), is_pwd=bool(apt.get("is_pwd")))
        if res["system_eligibility"] != r.get("system_eligibility"):
            mismatch += 1
            problems.append("elig mismatch %s stored=%s computed=%s" % (r["application_id"], r.get("system_eligibility"), res["system_eligibility"]))

    print("System eligibility:", dict(Counter(a.get("system_eligibility") for a in apps.find({"test_marker": MARK}, {"_id": 0, "system_eligibility": 1}))))
    print("Scrutiny:", dict(Counter(a.get("scrutiny_status") for a in apps.find({"test_marker": MARK}, {"_id": 0, "scrutiny_status": 1}))))
    print("Genders:", dict(Counter(a.get("gender") for a in applicants.find({"test_marker": MARK}, {"_id": 0, "gender": 1}))))
    print("Categories:", dict(Counter(a.get("category") for a in applicants.find({"test_marker": MARK}, {"_id": 0, "category": 1}))))
    print("Doc types:", dict(Counter(d["document_type"] for d in docs_coll.find({"test_marker": MARK}, {"_id": 0, "document_type": 1}))))
    _dp = [len(v) for v in docs_by_app.values()]
    print("Docs/applicant min=%d max=%d" % (min(_dp), max(_dp)))
    print("Eligibility mismatches:", mismatch)

    if problems:
        print("\n!!! %d PROBLEMS:" % len(problems))
        for p in problems[:60]:
            print("  -", p)
        sys.exit(1)
    print("\nRESULT: PASS - 70 complete, valid, fully-linked records; 0 issues.")


if __name__ == "__main__":
    main()

