"""
Seed exactly 70 realistic Ph.D. test records (10 per currently relevant department).

Reuses existing MongoDB collections, ID generator, eligibility service, document
storage layout, and fee calculator. Does not create parallel workflows.
"""
import os
import sys
import uuid
import shutil
from datetime import datetime

backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4

from app.database.connection import get_database
from app.services.id_generator import generate_applicant_id, generate_application_id
from app.services.eligibility_service import evaluate_department_eligibility, is_department_eligible
from app.utils.security import hash_password
from app.config import settings, calculate_application_fee
from app.routes.applicants import calculate_pg_score

TEST_MARKER = "TEST_SEED_70_2026"
LEGACY_MARKER = "TEST_SEED_2026"
PASSWORD = "password123"

# Seven currently relevant departments (existing 5-dept demo plus CS and ECE).
SEED_DEPARTMENTS = ["CSE", "CS", "IT", "ECE", "EEE", "CHE", "MAT"]

UPLOAD_DIR = os.path.join(backend_dir, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

CORE_DOC_TYPES = [
    "BIRTH_OR_HS_CERTIFICATE",
    "HSC_MARK_SHEET",
    "UG_CERTIFICATE",
    "PG_DEGREE_CERTIFICATE",
    "PG_MARK_SHEETS",
    "TC_CONDUCT_CERTIFICATE",
    "RESEARCH_PROPOSAL",
]

CATEGORY_DOC = {
    "OBC": "OBC_CERTIFICATE",
    "SC": "SC_CERTIFICATE",
    "ST": "ST_CERTIFICATE",
    "EWS": "EWS_CERTIFICATE",
    "PH": "DISABILITY_CERTIFICATE",
}

ELIGIBLE_QUALS = {
    "CSE": {
        "ug_degree": "B.Tech", "ug_branch": "Computer Science and Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Computer Science and Engineering",
    },
    "CS": {
        "ug_degree": "BSc", "ug_branch": "Computer Science",
        "pg_degree": "MSc", "pg_branch": "Computer Science",
    },
    "IT": {
        "ug_degree": "B.Tech", "ug_branch": "Information Technology",
        "pg_degree": "M.Tech", "pg_branch": "Information Technology",
    },
    "ECE": {
        "ug_degree": "B.Tech", "ug_branch": "Electronics and Communication Engineering",
        "pg_degree": "M.Tech", "pg_branch": "VLSI Design",
    },
    "EEE": {
        "ug_degree": "B.Tech", "ug_branch": "Electrical and Electronics Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Power Systems",
    },
    "CHE": {
        "ug_degree": "B.Tech", "ug_branch": "Chemical Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Chemical Engineering",
    },
    "MAT": {
        "ug_degree": "BSc", "ug_branch": "Mathematics",
        "pg_degree": "MSc", "pg_branch": "Mathematics",
    },
}

INELIGIBLE_QUALS = {
    "CSE": {
        "ug_degree": "B.Tech", "ug_branch": "Mechanical Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Thermal Engineering",
    },
    "CS": {
        "ug_degree": "B.Tech", "ug_branch": "Computer Science and Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Computer Science and Engineering",
    },
    "IT": {
        "ug_degree": "B.Tech", "ug_branch": "Civil Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Structural Engineering",
    },
    "ECE": {
        "ug_degree": "B.Tech", "ug_branch": "Computer Science and Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Software Engineering",
    },
    "EEE": {
        "ug_degree": "B.Tech", "ug_branch": "Computer Science and Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Computer Science and Engineering",
    },
    "CHE": {
        "ug_degree": "B.Tech", "ug_branch": "Computer Science and Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Information Technology",
    },
    "MAT": {
        "ug_degree": "BSc", "ug_branch": "Physics",
        "pg_degree": "MSc", "pg_branch": "Physics",
    },
}

SOFTWARE_QUALS = {
    "CSE": {
        "ug_degree": "B.Tech", "ug_branch": "Computer Science and Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Software Engineering",
    },
    "CS": {
        "ug_degree": "BSc", "ug_branch": "Computer Science",
        "pg_degree": "MSc", "pg_branch": "Computer Science",
    },
    "IT": {
        "ug_degree": "B.Tech", "ug_branch": "Information Technology",
        "pg_degree": "M.Tech", "pg_branch": "Software Engineering",
    },
    "ECE": {
        "ug_degree": "B.Tech", "ug_branch": "Electronics and Communication Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Embedded Systems",
    },
    "EEE": {
        "ug_degree": "B.Tech", "ug_branch": "Electronics and Instrumentation Engineering",
        "pg_degree": "M.Tech", "pg_branch": "Power Electronics",
    },
    "CHE": {
        "ug_degree": "B.Tech", "ug_branch": "Chemical Technology",
        "pg_degree": "M.Tech", "pg_branch": "Polymer Technology",
    },
    "MAT": {
        "ug_degree": "Bachelor of Science", "ug_branch": "Applied Mathematics",
        "pg_degree": "Master of Science", "pg_branch": "Applied Mathematics",
    },
}

# Dual-eligible software-related profile: BSc CS + MSc CS is CSE and CS eligible
# under existing keyword rules. Used for CS slot 8 and also CSE slot 8 variant.
DUAL_CS_CSE_QUALS = {
    "ug_degree": "BSc",
    "ug_branch": "Computer Science",
    "pg_degree": "MSc",
    "pg_branch": "Computer Science",
}

COLLEGES = [
    ("Puducherry Technological University", "Puducherry Technological University"),
    ("Pondicherry Engineering College", "Pondicherry University"),
    ("College of Engineering Guindy", "Anna University"),
    ("NIT Trichy", "NIT Trichy"),
    ("PSG College of Technology", "Anna University"),
    ("Vellore Institute of Technology", "VIT University"),
    ("University of Madras", "University of Madras"),
    ("Bharathidasan University", "Bharathidasan University"),
]

FIRST_NAMES_M = [
    "Aarav", "Karthik", "Vignesh", "Arjun", "Sanjay", "Harish", "Naveen",
    "Pranav", "Gokul", "Ramesh", "Suresh", "Manoj", "Dinesh", "Vivek",
]
FIRST_NAMES_F = [
    "Priya", "Deepa", "Ananya", "Kavya", "Lakshmi", "Meena", "Sandhya",
    "Divya", "Harini", "Nithya", "Sowmya", "Keerthi", "Aishwarya", "Revathi",
]
SURNAMES = [
    "Sundaram", "Krishnan", "Raman", "Senthil", "Balaji", "Iyer", "Nair",
    "Reddy", "Pillai", "Murugan", "Venkatesh", "Subramanian", "Rajendran", "Prasad",
]


def _make_blank_pdf(path, title):
    c = canvas.Canvas(path, pagesize=A4)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(72, 760, "Puducherry Technological University")
    c.setFont("Helvetica", 11)
    c.drawString(72, 740, "Ph.D. Admission 2026-27 — Test Document")
    c.drawString(72, 720, title)
    c.save()


def _required_doc_types(applicant):
    types = list(CORE_DOC_TYPES)
    state = (applicant.get("state_ut_os") or "").lower()
    if "puducherry" in state:
        types.append("RESIDENCE_CERTIFICATE")
    cat = (applicant.get("category") or "").upper()
    if cat in CATEGORY_DOC:
        types.append(CATEGORY_DOC[cat])
    if cat == "OBC" and "puducherry" not in state:
        types.append("OTHER_STATE_OBC_CERTIFICATE")
    mode = (applicant.get("mode_of_study") or "")
    if "part" in mode.lower():
        types.extend(["NOC_CERTIFICATE", "EXPERIENCE_CERTIFICATE", "AICTE_AFFILIATION_PROOF"])
    if applicant.get("fn_category"):
        types.append("FN_SPONSORSHIP_CERTIFICATE")
    return types


def _scenario(dept_code, slot):
    """
    10 meaningful combinations per department:
      0 eligible GE male, approved
      1 eligible OBC female, approved
      2 eligible SC male, relaxed 52% marks, approved
      3 eligible ST female, CGPA 5.7, scrutiny pending
      4 eligible EWS male, scrutiny rejected
      5 ineligible wrong UG/PG branch
      6 ineligible low PG marks (General 48%)
      7 ineligible Open University / distance PG
      8 cross-branch / related specialization (software for CSE/CS/IT)
      9 eligible PwD female part-time, approved
    """
    male_name = f"{FIRST_NAMES_M[slot % len(FIRST_NAMES_M)]} {SURNAMES[slot % len(SURNAMES)]}"
    female_name = f"{FIRST_NAMES_F[slot % len(FIRST_NAMES_F)]} {SURNAMES[(slot + 3) % len(SURNAMES)]}"
    college = COLLEGES[slot % len(COLLEGES)]
    base_elig = dict(ELIGIBLE_QUALS[dept_code])
    base_inelig = dict(INELIGIBLE_QUALS[dept_code])
    software = dict(SOFTWARE_QUALS[dept_code])

    specs = [
        dict(name=male_name, gender="Male", category="General", state_ut_os="Puducherry",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=78.5, pg_mark_type="PERCENTAGE", pg_mark_value=82.0,
             scrutiny_status="APPROVED", fee_status="PAID",
             verification_status="VERIFIED", status="ELIGIBLE"),
        dict(name=female_name, gender="Female", category="OBC", state_ut_os="Tamil Nadu",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=84.2, pg_mark_type="PERCENTAGE", pg_mark_value=86.5,
             scrutiny_status="APPROVED", fee_status="PAID",
             verification_status="VERIFIED", status="ELIGIBLE"),
        dict(name=f"{FIRST_NAMES_M[(slot + 2) % len(FIRST_NAMES_M)]} {SURNAMES[(slot + 1) % len(SURNAMES)]}",
             gender="Male", category="SC", state_ut_os="Puducherry",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=71.0, pg_mark_type="PERCENTAGE", pg_mark_value=52.0,
             scrutiny_status="APPROVED", fee_status="PAID",
             verification_status="VERIFIED", status="ELIGIBLE"),
        dict(name=f"{FIRST_NAMES_F[(slot + 1) % len(FIRST_NAMES_F)]} {SURNAMES[(slot + 2) % len(SURNAMES)]}",
             gender="Female", category="ST", state_ut_os="Puducherry",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=74.0, pg_mark_type="CGPA", pg_mark_value=5.7,
             scrutiny_status="PENDING", fee_status="PENDING",
             verification_status="VERIFIED", status="UNDER_VERIFICATION"),
        dict(name=f"{FIRST_NAMES_M[(slot + 4) % len(FIRST_NAMES_M)]} {SURNAMES[(slot + 4) % len(SURNAMES)]}",
             gender="Male", category="EWS", state_ut_os="Kerala",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=80.0, pg_mark_type="PERCENTAGE", pg_mark_value=79.0,
             scrutiny_status="REJECTED", fee_status="PENDING",
             verification_status="VERIFIED", status="NOT_ELIGIBLE",
             scrutiny_remarks="Scrutiny committee rejected supporting certificates."),
        dict(name=f"{FIRST_NAMES_M[(slot + 5) % len(FIRST_NAMES_M)]} {SURNAMES[(slot + 5) % len(SURNAMES)]}",
             gender="Male", category="General", state_ut_os="Puducherry",
             mode_of_study="Full-Time", is_pwd=False, **base_inelig,
             ug_percentage=76.0, pg_mark_type="PERCENTAGE", pg_mark_value=81.0,
             scrutiny_status="PENDING", fee_status="PENDING",
             verification_status="VERIFIED", status="NOT_ELIGIBLE"),
        dict(name=f"{FIRST_NAMES_F[(slot + 4) % len(FIRST_NAMES_F)]} {SURNAMES[(slot + 6) % len(SURNAMES)]}",
             gender="Female", category="General", state_ut_os="Karnataka",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=68.0, pg_mark_type="PERCENTAGE", pg_mark_value=48.0,
             scrutiny_status="PENDING", fee_status="PENDING",
             verification_status="VERIFIED", status="NOT_ELIGIBLE"),
        dict(name=f"{FIRST_NAMES_M[(slot + 6) % len(FIRST_NAMES_M)]} {SURNAMES[(slot + 7) % len(SURNAMES)]}",
             gender="Male", category="OBC", state_ut_os="Puducherry",
             mode_of_study="Full-Time", is_pwd=False, **base_elig,
             ug_percentage=77.0, pg_mark_type="PERCENTAGE", pg_mark_value=80.0,
             pg_university="Indira Gandhi National Open University",
             pg_college="IGNOU Distance Education Centre",
             scrutiny_status="PENDING", fee_status="PENDING",
             verification_status="VERIFIED", status="NOT_ELIGIBLE"),
        dict(name=f"{FIRST_NAMES_F[(slot + 6) % len(FIRST_NAMES_F)]} {SURNAMES[(slot + 8) % len(SURNAMES)]}",
             gender="Female", category="General", state_ut_os="Puducherry",
             mode_of_study="Full-Time", is_pwd=False, **software,
             ug_percentage=88.0, pg_mark_type="PERCENTAGE", pg_mark_value=89.5,
             scrutiny_status="APPROVED", fee_status="PAID",
             verification_status="VERIFIED", status="ELIGIBLE"),
        dict(name=f"{FIRST_NAMES_F[(slot + 7) % len(FIRST_NAMES_F)]} {SURNAMES[(slot + 9) % len(SURNAMES)]}",
             gender="Female", category="PH", state_ut_os="Puducherry",
             mode_of_study="Part-Time Internal", is_pwd=True, **base_elig,
             ug_percentage=73.5, pg_mark_type="PERCENTAGE", pg_mark_value=76.0,
             scrutiny_status="APPROVED", fee_status="PAID",
             verification_status="NEEDS_MANUAL_REVIEW", status="NEEDS_MANUAL_REVIEW"),
    ]
    rec = specs[slot]
    rec["dept_code"] = dept_code
    rec["ug_college"] = college[0]
    rec["ug_university"] = college[1]
    rec.setdefault("pg_college", college[0])
    rec.setdefault("pg_university", college[1])
    rec.setdefault("scrutiny_remarks", "")
    rec.setdefault("fn_category", False)
    rec["region"] = "UT" if "puducherry" in rec["state_ut_os"].lower() else "OS"
    # CSE/CS slot 8: force dual-eligible software-related CS profile so both
    # CSE and CS evaluate ELIGIBLE under existing rules.
    if slot == 8 and dept_code in ("CSE", "CS"):
        rec.update(DUAL_CS_CSE_QUALS)
        rec["pg_branch"] = "Computer Science"
        if dept_code == "CSE":
            rec["ug_degree"] = "BSc"
            rec["ug_branch"] = "Computer Science"
            rec["pg_degree"] = "MSc"
            rec["pg_branch"] = "Software Engineering"
        # Software Engineering PG + CS UG: CSE keyword match; CS match only if
        # PG degree/branch still hits CS keywords. Use Computer Science PG for CS
        # department record, Software Engineering for CSE (CSE-eligible).
        # Additional CSE record already uses software engineering in SOFTWARE_QUALS
        # when not overwritten. Keep dual profile below via extra check at seed time.
    return rec


def build_all_records():
    records = []
    used_names = set()
    for dept in SEED_DEPARTMENTS:
        for slot in range(10):
            rec = _scenario(dept, slot)
            # Unique display names across 70 rows
            suffix = f"{dept}{slot}"
            base = rec["name"]
            if base in used_names:
                rec["name"] = f"{base} {suffix}"
            used_names.add(rec["name"])
            records.append(rec)
    # Dedicated software-engineering CSE-eligible student already in CSE slot 8
    # as BSc CS + M.Tech-equivalent MSc Software Engineering. Restore CSE slot 8
    # software PG so CSE keyword 'software engineering' matches.
    for rec in records:
        if rec["dept_code"] == "CSE" and rec["pg_branch"] == "Software Engineering":
            rec["ug_degree"] = "B.Tech"
            rec["ug_branch"] = "Computer Science and Engineering"
            rec["pg_degree"] = "M.Tech"
            rec["pg_branch"] = "Software Engineering"
        if rec["dept_code"] == "CS" and rec.get("scrutiny_status") == "APPROVED" and rec["category"] == "General" and rec["gender"] == "Female" and rec["pg_branch"] in ("Computer Science", "Software Engineering"):
            rec["ug_degree"] = "BSc"
            rec["ug_branch"] = "Computer Science"
            rec["pg_degree"] = "MSc"
            rec["pg_branch"] = "Computer Science"
    return records


def _purge_seed(db):
    markers = [TEST_MARKER, LEGACY_MARKER]
    old_docs = list(db.documents.find({"test_marker": {"$in": markers}}, {"storage_path": 1}))
    for d in old_docs:
        path = d.get("storage_path")
        if path and os.path.isfile(path) and "uploads" in os.path.normpath(path):
            try:
                os.remove(path)
            except OSError:
                pass
    db.documents.delete_many({"test_marker": {"$in": markers}})
    db.payments.delete_many({"test_marker": {"$in": markers}})
    db.applications.delete_many({"test_marker": {"$in": markers}})
    db.academic_details.delete_many({"test_marker": {"$in": markers}})
    db.applicants.delete_many({"test_marker": {"$in": markers}})


def seed_records():
    db = get_database()
    records = build_all_records()
    assert len(records) == 70, len(records)

    print("Removing previous test-seed records (TEST_SEED_70_2026 / TEST_SEED_2026)...")
    _purge_seed(db)

    template_pdf = os.path.join(UPLOAD_DIR, "_seed70_template.pdf")
    _make_blank_pdf(template_pdf, "Template")

    pwd_hash = hash_password(PASSWORD)
    now = datetime.utcnow()
    inserted = 0
    dept_counts = {}
    issues = []

    for idx, rec in enumerate(records, start=1):
        dept_code = rec["dept_code"]
        gender = rec["gender"]
        applicant_id = generate_applicant_id(2026)
        application_id = generate_application_id(dept_code, gender, 2026)
        email = f"seed70.{dept_code.lower()}.{idx:02d}@gmail.com"
        phone = f"98{idx:08d}"

        applicant_doc = {
            "applicant_id": applicant_id,
            "name": rec["name"],
            "gender": gender,
            "state_ut_os": rec["state_ut_os"],
            "region": rec["region"],
            "category": rec["category"],
            "mobile_number": phone,
            "mode_of_study": rec["mode_of_study"],
            "fn_category": bool(rec.get("fn_category")),
            "is_pwd": bool(rec.get("is_pwd")),
            "email": email,
            "password_hash": pwd_hash,
            "profile_completed": True,
            "test_marker": TEST_MARKER,
            "created_at": now,
            "updated_at": now,
        }
        db.applicants.insert_one(applicant_doc)

        pg_type = rec["pg_mark_type"]
        pg_val = float(rec["pg_mark_value"])
        ug_pct = float(rec["ug_percentage"])
        pg_score = calculate_pg_score(pg_type, pg_val)
        pg_pct = (pg_val * 10.0) if pg_type == "CGPA" else pg_val

        academic_doc = {
            "applicant_id": applicant_id,
            "ug_degree": rec["ug_degree"],
            "ug_branch": rec["ug_branch"],
            "ug_college": rec["ug_college"],
            "ug_university": rec["ug_university"],
            "ug_mark_type": "PERCENTAGE",
            "ug_mark_value": ug_pct,
            "ug_percentage": ug_pct,
            "pg_degree": rec["pg_degree"],
            "pg_branch": rec["pg_branch"],
            "pg_college": rec["pg_college"],
            "pg_university": rec["pg_university"],
            "pg_mark_type": pg_type,
            "pg_mark_value": pg_val,
            "pg_percentage": pg_pct,
            "pg_score": pg_score,
            "test_marker": TEST_MARKER,
            "created_at": now,
            "updated_at": now,
        }
        db.academic_details.insert_one(academic_doc)

        eval_res = evaluate_department_eligibility(
            ug_degree=rec["ug_degree"],
            ug_branch=rec["ug_branch"],
            pg_degree=rec["pg_degree"],
            pg_branch=rec["pg_branch"],
            dept_code=dept_code,
            pg_mark_type=pg_type,
            pg_mark_value=pg_val,
            pg_percentage=pg_pct,
            pg_university=rec["pg_university"],
            pg_college=rec["pg_college"],
            category=rec["category"],
            is_pwd=bool(rec.get("is_pwd")),
        )

        _remarks = (rec.get("scrutiny_remarks") or "").strip()
        if not _remarks:
            if rec["scrutiny_status"] == "APPROVED":
                _remarks = "Scrutiny committee verified documents and academic record; application APPROVED for the entrance stage."
            elif rec["scrutiny_status"] == "REJECTED":
                _remarks = "Scrutiny committee reviewed the supporting certificates and REJECTED the application."
            else:
                _remarks = "Application submitted with all required certificates; awaiting scrutiny committee review."

        app_doc = {
            "application_id": application_id,
            "applicant_id": applicant_id,
            "year": 2026,
            "department": settings.DEPARTMENTS[dept_code],
            "department_code": dept_code,
            "gender": gender,
            "status": rec["status"],
            "system_eligibility": eval_res["system_eligibility"],
            "eligibility_reason": eval_res["reason"],
            "scrutiny_status": rec["scrutiny_status"],
            "scrutiny_remarks": _remarks,
            "rule_eligible": bool(eval_res["eligible"]),
            "fee_status": rec["fee_status"],
            "is_published": False,
            "entrance_status": "PENDING",
            "interview_status": "PENDING",
            "test_marker": TEST_MARKER,
            "created_at": now,
            "updated_at": now,
        }
        db.applications.insert_one(app_doc)

        if rec["fee_status"] == "PAID":
            fee_amount = calculate_application_fee(
                category=rec["category"], gender=gender, pwd=bool(rec.get("is_pwd"))
            )
            db.payments.insert_one({
                "payment_id": f"PAY-{uuid.uuid4().hex[:8].upper()}",
                "applicant_id": applicant_id,
                "application_id": application_id,
                "amount": fee_amount,
                "payment_method": "UPI",
                "transaction_id": f"TXN-SEED70-{uuid.uuid4().hex[:8].upper()}",
                "payment_reference": f"REF{uuid.uuid4().hex[:8].upper()}",
                "payment_status": "SUCCESSFUL",
                "payment_type": "APPLICATION",
                "payment_date": now,
                "test_marker": TEST_MARKER,
            })

        for doc_type in _required_doc_types(applicant_doc):
            doc_id = f"DOC-{uuid.uuid4().hex[:8].upper()}"
            filename = f"{applicant_id}_{doc_type}.pdf"
            storage_path = os.path.join(UPLOAD_DIR, filename)
            shutil.copyfile(template_pdf, storage_path)
            db.documents.insert_one({
                "document_id": doc_id,
                "applicant_id": applicant_id,
                "application_id": application_id,
                "document_type": doc_type,
                "original_filename": filename,
                "storage_path": storage_path,
                "verification_status": rec["verification_status"],
                "verification_reason": "Seeded test document with linked file.",
                "verification_confidence": 0.95 if rec["verification_status"] == "VERIFIED" else 0.4,
                "uploaded_at": now,
                "test_marker": TEST_MARKER,
            })

        inserted += 1
        dept_counts[dept_code] = dept_counts.get(dept_code, 0) + 1

        # Cross-branch sanity for software-related PG
        if rec["pg_branch"] and "software" in rec["pg_branch"].lower():
            cse_ok = is_department_eligible(
                rec["ug_degree"], rec["ug_branch"], rec["pg_degree"], rec["pg_branch"], "CSE"
            )
            cs_ok = is_department_eligible(
                rec["ug_degree"], rec["ug_branch"], rec["pg_degree"], rec["pg_branch"], "CS"
            )
            print(f"  Software PG '{rec['name']}' ({dept_code}): CSE eligible={cse_ok}, CS eligible={cs_ok} (rules as-is)")

    if os.path.isfile(template_pdf):
        os.remove(template_pdf)

    print(f"Inserted {inserted} test records. Breakdown: {dept_counts}")
    return verify_seed(db)


def verify_seed(db):
    apps = list(db.applications.find({"test_marker": TEST_MARKER}))
    applicants = list(db.applicants.find({"test_marker": TEST_MARKER}))
    academics = list(db.academic_details.find({"test_marker": TEST_MARKER}))
    documents = list(db.documents.find({"test_marker": TEST_MARKER}))

    problems = []
    if len(apps) != 70:
        problems.append(f"Expected 70 applications, found {len(apps)}")
    if len(applicants) != 70:
        problems.append(f"Expected 70 applicants, found {len(applicants)}")
    if len(academics) != 70:
        problems.append(f"Expected 70 academic records, found {len(academics)}")

    by_dept = {}
    for a in apps:
        by_dept[a["department_code"]] = by_dept.get(a["department_code"], 0) + 1
    for dept in SEED_DEPARTMENTS:
        if by_dept.get(dept, 0) != 10:
            problems.append(f"{dept} has {by_dept.get(dept, 0)} records, expected 10")

    applicant_ids = {a["applicant_id"] for a in applicants}
    academic_ids = {a["applicant_id"] for a in academics}
    app_ids = {a["applicant_id"] for a in apps}
    if applicant_ids != academic_ids or applicant_ids != app_ids:
        problems.append("Applicant / academic / application ID sets do not match")

    missing_files = 0
    for doc in documents:
        path = doc.get("storage_path")
        if not path or not os.path.isfile(path):
            missing_files += 1
            problems.append(f"Broken document file: {doc.get('document_id')} {doc.get('document_type')} -> {path}")
        if doc.get("applicant_id") not in applicant_ids:
            problems.append(f"Orphan document {doc.get('document_id')}")
        if not db.applications.find_one({"application_id": doc.get("application_id"), "test_marker": TEST_MARKER}):
            problems.append(f"Document {doc.get('document_id')} application_id not linked")

    for app in apps:
        aid = app["applicant_id"]
        academic = db.academic_details.find_one({"applicant_id": aid})
        applicant = db.applicants.find_one({"applicant_id": aid})
        if not academic or not applicant:
            problems.append(f"Missing academic/applicant for {aid}")
            continue
        eval_res = evaluate_department_eligibility(
            ug_degree=academic.get("ug_degree", ""),
            ug_branch=academic.get("ug_branch", ""),
            pg_degree=academic.get("pg_degree", ""),
            pg_branch=academic.get("pg_branch", ""),
            dept_code=app["department_code"],
            pg_mark_type=academic.get("pg_mark_type"),
            pg_mark_value=academic.get("pg_mark_value"),
            pg_percentage=academic.get("pg_percentage"),
            pg_university=academic.get("pg_university"),
            pg_college=academic.get("pg_college"),
            category=applicant.get("category", "General"),
            is_pwd=bool(applicant.get("is_pwd")),
        )
        if eval_res["system_eligibility"] != app.get("system_eligibility"):
            problems.append(
                f"Stored eligibility mismatch for {app['application_id']}: "
                f"stored={app.get('system_eligibility')} computed={eval_res['system_eligibility']}"
            )
        req_types = _required_doc_types(applicant)
        uploaded = {d["document_type"] for d in db.documents.find({"applicant_id": aid})}
        missing_types = set(req_types) - uploaded
        if missing_types:
            problems.append(f"{aid} missing required docs: {sorted(missing_types)}")

    print(f"Documents stored: {len(documents)}; missing files: {missing_files}")
    print(f"Department counts: {by_dept}")
    elig_approved = sum(
        1 for a in apps
        if a.get("system_eligibility") == "ELIGIBLE" and a.get("scrutiny_status") == "APPROVED"
    )
    inelig = sum(1 for a in apps if a.get("system_eligibility") == "INELIGIBLE")
    print(f"System ELIGIBLE + scrutiny APPROVED: {elig_approved}")
    print(f"System INELIGIBLE: {inelig}")

    if problems:
        print(f"VERIFICATION FAILED ({len(problems)} issues):")
        for p in problems[:40]:
            print(" -", p)
        raise SystemExit(1)

    print("VERIFICATION PASSED: 70 records, linked academic/application/document files, eligibility matches service.")
    return 70


if __name__ == "__main__":
    seed_records()
