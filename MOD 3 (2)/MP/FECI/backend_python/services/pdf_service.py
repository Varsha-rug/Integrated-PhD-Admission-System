"""
services/pdf_service.py
=======================
Generates official Ph.D. Admission individual evaluation forms as A4 PDF documents,
strictly replicating the university layout, logo, typography, boxes, formulas,
and structure from the reference form.
"""

import os
import io
import urllib.parse
from pathlib import Path
from typing import Dict, Any, Optional

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.colors import black, white, HexColor

from database import get_feci_db, get_phd_db

BASE_DIR = Path(__file__).resolve().parent.parent

# Department full names for the admission header
DEPT_DISPLAY_NAMES = {
    "CSE": "Computer Science and Engineering",
    "CS": "Computer Science",
    "IT": "Information Technology",
    "ECE": "Electronics and Communication Engineering",
    "EEE": "Electrical and Electronics Engineering",
    "Chemical": "Chemical Engineering",
    "CHE": "Chemical Engineering",
    "Civil": "Civil Engineering",
    "CE": "Civil Engineering",
    "Mechanical": "Mechanical Engineering",
    "ME": "Mechanical Engineering",
    "CHE": "Chemistry",
    "MAT": "Mathematics",
    "PHY": "Physics",
    "ENG": "English",
    "EI": "Electronics and Instrumentation",
    "EIE": "Electronics and Instrumentation",
}


def _format_academic_year(raw: Any) -> str:
    s = str(raw or "").strip()
    if not s or s in ("-", "None"):
        return "2026 - 2027"
    if "2026-27" in s or "2026-2027" in s:
        return "2026 - 2027"
    if "2024-25" in s or "2024-2025" in s:
        return "2024 - 2025"
    if "2025-26" in s or "2025-2026" in s:
        return "2025 - 2026"
    return s.replace("–", "-")


def _get_department_full_name(c: dict) -> str:
    dept = c.get("departmentName") or c.get("dept") or c.get("department") or c.get("dept_code") or ""
    dept = str(dept).strip()
    if dept.startswith("Department of"):
        return dept
    # Lookup in map
    full = DEPT_DISPLAY_NAMES.get(dept)
    if full:
        return f"Department of {full}"
    if dept:
        return f"Department of {dept}"
    return "Department of Computer Science and Engineering"


def get_candidate_record(candidate_id: str, db=None) -> Optional[dict]:
    if db is None:
        db = get_feci_db()

    raw_val = str(candidate_id or "").strip()
    clean_id = urllib.parse.unquote(raw_val).strip()
    base_id = clean_id.split("::")[0].strip() if "::" in clean_id else clean_id
    raw_base = raw_val.split("::")[0].strip() if "::" in raw_val else raw_val

    search_ids = [s for s in dict.fromkeys([clean_id, raw_val, base_id, raw_base]) if s]

    # Search in shortlisted_candidates first, then candidates
    doc = None
    for coll_name in ["shortlisted_candidates", "candidates"]:
        coll = db[coll_name]
        found = coll.find_one({
            "$or": [
                {"candidateId": {"$in": search_ids}},
                {"applicantId": {"$in": search_ids}},
                {"app_id": {"$in": search_ids}},
                {"applicant_id": {"$in": search_ids}},
                {"_id": {"$in": search_ids}},
            ]
        })
        if found:
            doc = dict(found)
            break

    if not doc:
        return None

    aid = doc.get("app_id") or doc.get("applicantId") or doc.get("applicant_id") or base_id

    # Cross-reference with other collections to ensure ALL 4 marks fields are complete and accurate:
    # 1. Academic details (Qualifying PG CGPA/Percentage)
    phd_db = get_phd_db()
    app_doc = None
    try:
        if "applicants" in phd_db.list_collection_names():
            app_doc = phd_db["applicants"].find_one({"applicant_id": aid})
    except Exception:
        pass

    acad = doc.get("academicDetails") or doc.get("academic_details")
    if not acad and app_doc:
        acad = app_doc.get("academic_details")

    # If still not found, check if pg_mark_value is stored or derive from pg_marks_20
    pg_20 = doc.get("pg_marks_20")
    if pg_20 is None or float(pg_20 or 0.0) <= 0.0:
        if acad and acad.get("pg_score") is not None:
            pg_20 = acad.get("pg_score")
            doc["pg_marks_20"] = float(pg_20)

    pg_val = doc.get("pg_mark_value") or (acad.get("pg_mark_value") if acad else None) or (acad.get("pg_percentage") if acad else None)
    pg_type = doc.get("pg_mark_type") or (acad.get("pg_mark_type") if acad else None) or "PERCENTAGE"

    if (pg_20 is None or float(pg_20 or 0.0) <= 0.0) and pg_val is not None:
        try:
            val = float(pg_val)
            if "CGPA" in str(pg_type).upper() or val <= 10.0:
                pg_20 = round(((val * 10.0 - 60.0) / 40.0) * 20.0, 2) if val >= 6.0 else 0.0
            else:
                pg_20 = round(((val - 55.0) / 45.0) * 20.0, 2) if val >= 60.0 else 0.0
            doc["pg_marks_20"] = float(pg_20)
        except Exception:
            pass

    if (pg_val is None or float(pg_val or 0.0) <= 0.0) and pg_20:
        try:
            pg_val = round(((float(pg_20) / 20.0) * 45.0) + 55.0, 2)
            doc["pg_mark_value"] = pg_val
        except Exception:
            pg_val = float(pg_20)

    if acad:
        doc["academicDetails"] = acad
        doc["academic_details"] = acad
    if pg_val:
        doc["pg_mark_value"] = pg_val
    if pg_type:
        doc["pg_mark_type"] = pg_type

    # 2. Entrance Examination Marks
    if doc.get("entranceExamScore") is None and doc.get("entranceScore") is None:
        try:
            clr = db["cleared_exam_can_dept"].find_one({"$or": [{"app_id": aid}, {"applicantId": aid}]})
            if clr:
                doc["entranceExamScore"] = clr.get("exam_score")
                doc["entranceScore"] = clr.get("exam_score")
                if not doc.get("examinationScore150"):
                    doc["examinationScore150"] = clr.get("examinationScore150")
        except Exception:
            pass

    # 3. Interview Marks
    if doc.get("interviewMarks") is None or doc.get("interviewMarks") == "":
        try:
            ev = db["interview_evaluations"].find_one({"$or": [{"applicantId": aid}, {"candidateId": {"$in": search_ids}}]})
            if ev:
                score = ev.get("score50") if ev.get("score50") is not None else ev.get("interviewMarks")
                doc["interviewMarks"] = score
                doc["score50"] = score
        except Exception:
            pass

    return doc


def draw_check_symbol(c: canvas.Canvas, cx: float, cy: float, size: float = 9.0):
    """Draw a vector tick mark that renders identically on any PDF viewer."""
    c.saveState()
    c.setLineWidth(1.6)
    c.setStrokeColor(black)
    c.setLineCap(1)  # round cap
    c.setLineJoin(1)  # round join
    c.line(cx, cy + size * 0.45, cx + size * 0.35, cy)
    c.line(cx + size * 0.35, cy, cx + size * 0.95, cy + size * 0.95)
    c.restoreState()


def draw_digit_box_row(
    c: canvas.Canvas,
    start_x: float,
    box_y: float,
    value: Any,
    box_w: float = 21.0,
    box_h: float = 19.0,
    num_int: int = 2,
    num_dec: int = 2,
):
    """
    Renders boxes with centered digits and a decimal point:
    [  ][  ] . [  ][  ]
    - Displays decimal values correctly with decimal point.
    - Preserves leading zeros (e.g. 07, 06, 05) and trailing zeros (e.g. .20, .00, .50).
    - If value is None or blank, leaves boxes empty.
    """
    c.setLineWidth(0.85)
    c.setStrokeColor(black)

    int_digits = [None] * num_int
    dec_digits = [None] * num_dec

    if value is not None and str(value).strip() not in ("", "-", "None"):
        try:
            val_f = float(value)
            val_str = f"{val_f:.2f}"
            parts = val_str.split(".")
            int_str = parts[0].zfill(num_int)[-num_int:]
            dec_str = (parts[1] + "00")[:num_dec]
            int_digits = list(int_str)
            dec_digits = list(dec_str)
        except (ValueError, TypeError):
            pass

    cur_x = start_x
    # Draw integer digit boxes
    for d in int_digits:
        c.rect(cur_x, box_y, box_w, box_h, fill=0, stroke=1)
        if d is not None:
            c.setFont("Times-Bold", 11)
            c.drawCentredString(cur_x + box_w / 2.0, box_y + 4.5, str(d))
        cur_x += box_w

    # Decimal point
    c.setFont("Times-Bold", 14)
    c.drawCentredString(cur_x + 5.5, box_y + 3.0, ".")
    cur_x += 11.0

    # Draw decimal digit boxes
    for d in dec_digits:
        c.rect(cur_x, box_y, box_w, box_h, fill=0, stroke=1)
        if d is not None:
            c.setFont("Times-Bold", 11)
            c.drawCentredString(cur_x + box_w / 2.0, box_y + 4.5, str(d))
        cur_x += box_w


def generate_candidate_pdf(candidate_id: str, db=None) -> bytes:
    """
    Generates the official A4 Ph.D. Admission PDF form for a shortlisted candidate.
    """
    candidate = get_candidate_record(candidate_id, db)
    if not candidate:
        raise ValueError(f"Shortlisted candidate '{candidate_id}' not found.")

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    page_width, page_height = A4  # 595.275 x 841.889 pt

    # Candidate extracted fields
    app_id = candidate.get("app_id") or candidate.get("applicantId") or candidate.get("applicant_id") or candidate_id
    cand_name = str(candidate.get("name") or "").strip().upper()
    dept_header = _get_department_full_name(candidate)
    acad_year = _format_academic_year(candidate.get("academicYear"))

    # Academic / PG Score
    acad_details = candidate.get("academicDetails") or candidate.get("academic_details") or {}
    pg_20 = candidate.get("pg_marks_20")
    if pg_20 is None or float(pg_20 or 0.0) <= 0.0:
        pg_20 = acad_details.get("pg_score") or acad_details.get("pg_marks_20")

    pg_val = candidate.get("pg_mark_value") or acad_details.get("pg_mark_value") or acad_details.get("pg_percentage")
    pg_type = candidate.get("pg_mark_type") or acad_details.get("pg_mark_type") or "PERCENTAGE"

    if (pg_20 is None or float(pg_20 or 0.0) <= 0.0) and pg_val is not None:
        try:
            val = float(pg_val)
            if "CGPA" in str(pg_type).upper() or val <= 10.0:
                pg_20 = round(((val * 10.0 - 60.0) / 40.0) * 20.0, 2) if val >= 6.0 else 0.0
            else:
                pg_20 = round(((val - 55.0) / 45.0) * 20.0, 2) if val >= 60.0 else 0.0
        except Exception:
            pass

    if (pg_val is None or float(pg_val or 0.0) <= 0.0) and pg_20:
        try:
            pg_val = round(((float(pg_20) / 20.0) * 45.0) + 55.0, 2)
        except Exception:
            pg_val = float(pg_20)

    pg_20 = float(pg_20) if pg_20 is not None else 0.0
    pg_val = float(pg_val) if pg_val is not None else 0.0

    ent_score = candidate.get("entranceExamScore") or candidate.get("entranceScore") or candidate.get("exam_score") or 0.0
    int_score = candidate.get("interviewMarks") or candidate.get("score50") or 0.0
    mode_val = str(candidate.get("mode") or "Full-Time").strip()

    caste_raw = str(candidate.get("caste") or "").strip().upper()
    cat_raw = str(candidate.get("category") or "").strip().upper()
    claimed = str(candidate.get("categoryClaimed") or "").strip().upper()
    allotted = str(candidate.get("categoryAllotted") or "").strip().upper()
    community = str(candidate.get("community") or "").strip().upper()

    state_raw = str(
        candidate.get("stateCategory")
        or candidate.get("state_ut_os")
        or candidate.get("state")
        or ""
    ).strip()

    is_os = (
        caste_raw.startswith("OS-")
        or cat_raw.startswith("OS-")
        or claimed.startswith("OS-")
        or "OTHER" in state_raw.upper()
    )
    is_puducherry = not is_os and (
        "POND" in state_raw.upper()
        or "PUDU" in state_raw.upper()
        or state_raw.upper() in ("PY", "UT", "")
    )

    # Determine candidate's most specific category string
    cand_cat_candidates = [caste_raw, cat_raw, claimed, allotted, community]
    valid_cats = [c for c in cand_cat_candidates if c and c not in ("—", "-", "NONE", "NULL")]
    chosen_cat = "GENERAL"
    for c_val in valid_cats:
        if c_val not in ("OTHER", "OTHERS"):
            chosen_cat = c_val
            break
    else:
        if valid_cats:
            chosen_cat = valid_cats[0]

    norm_cat = chosen_cat.upper()
    for pfx in ("OS-", "OS_", "OS "):
        if norm_cat.startswith(pfx):
            norm_cat = norm_cat[len(pfx):].strip()

    # Determine matched categories for Other State (GE, OBC, SC, ST, PH)
    selected_other_cats = set()
    if norm_cat in ("PH", "PWD", "PC", "DIVYANG", "HANDICAPPED") or "PH" in norm_cat or "PWD" in norm_cat:
        selected_other_cats.add("PH")
    elif norm_cat in ("SC", "SC/ST", "SCHEDULED CASTE") or norm_cat.startswith("SC"):
        selected_other_cats.add("SC")
    elif norm_cat in ("ST", "SCHEDULED TRIBE") or (norm_cat.endswith("ST") and "SC" not in norm_cat):
        selected_other_cats.add("ST")
    elif norm_cat in ("OBC", "BC", "OBC-NCL", "MBC", "BCM", "EBC") or "OBC" in norm_cat or norm_cat == "BC":
        selected_other_cats.add("OBC")
    elif norm_cat in ("GE", "GEN", "GENERAL", "OPEN", "OC", "UR", "UNRESERVED", "EWS", "OTHER", "OTHERS") or "GEN" in norm_cat:
        selected_other_cats.add("GE")
    else:
        selected_other_cats.add("GE")

    # Determine matched categories for Puducherry State (GE, OBC, BCM, MBC, EBC, BT, SC, PH)
    selected_pudu_cats = set()
    if norm_cat in ("PH", "PWD", "PC", "DIVYANG", "HANDICAPPED") or "PH" in norm_cat or "PWD" in norm_cat:
        selected_pudu_cats.add("PH")
    elif norm_cat in ("SC", "SC/ST", "ST", "SCHEDULED CASTE", "SCHEDULED TRIBE") or "SC" in norm_cat:
        selected_pudu_cats.add("SC")
    elif norm_cat == "BT" or "BT" in norm_cat:
        selected_pudu_cats.add("BT")
    elif norm_cat in ("EBC", "EWS") or "EBC" in norm_cat or "EWS" in norm_cat:
        selected_pudu_cats.add("EBC")
    elif norm_cat == "MBC" or "MBC" in norm_cat:
        selected_pudu_cats.add("MBC")
    elif norm_cat in ("BCM", "BC-M") or "BCM" in norm_cat:
        selected_pudu_cats.add("BCM")
    elif norm_cat in ("OBC", "BC", "OBC-NCL") or norm_cat in ("OBC", "BC"):
        selected_pudu_cats.add("OBC")
    elif norm_cat in ("GE", "GEN", "GENERAL", "OPEN", "OC", "UR", "UNRESERVED", "OTHER", "OTHERS") or "GEN" in norm_cat:
        selected_pudu_cats.add("GE")
    else:
        selected_pudu_cats.add("GE")

    # ── 1. University Logo ──────────────────────────────────────────────────
    logo_path = BASE_DIR / "ptu_logo_clean.png"
    if not logo_path.exists():
        logo_path = BASE_DIR / "ptu_logo_extracted.png"

    if logo_path.exists():
        # Place logo in the header on left
        c.drawImage(str(logo_path), 54, page_height - 132, width=54, height=54, mask="auto")

    # ── 2. Top Header ───────────────────────────────────────────────────────
    c.setFont("Times-Bold", 12.5)
    c.drawCentredString(page_width / 2.0, page_height - 82, "PUDUCHERRY TECHNOLOGICAL UNIVERSITY")
    c.setFont("Times-Bold", 10.5)
    c.drawCentredString(page_width / 2.0, page_height - 98, "PUDUCHERRY")
    c.setFont("Times-Roman", 11.0)
    c.drawCentredString(page_width / 2.0, page_height - 117, dept_header)
    c.setFont("Times-Bold", 11.0)
    c.drawCentredString(page_width / 2.0, page_height - 136, f"Ph.D. ADMISSION {acad_year}")

    # Geometry references
    left_x = 54.0
    colon_x = 210.0
    y = page_height - 176.0

    # ── 3. Name of Candidate ────────────────────────────────────────────────
    c.setFont("Times-Bold", 9.8)
    c.drawString(left_x, y, "Name of the Candidate")
    c.drawString(left_x, y - 12.0, "(in BLOCK letters)")
    c.drawString(colon_x, y - 5.0, ":")
    c.setFont("Times-Bold", 10.5)
    c.drawString(colon_x + 18.0, y - 5.0, cand_name)

    # ── 4. Reg. No ──────────────────────────────────────────────────────────
    y -= 42.0
    c.setFont("Times-Bold", 9.8)
    c.drawString(left_x, y, "Reg. No")
    c.drawString(colon_x, y, ":")
    c.setFont("Times-Bold", 10.5)
    c.drawString(colon_x + 18.0, y, str(app_id))

    # ── 5. CGPA / Percentage in Qualifying PG exam ──────────────────────────
    y -= 38.0
    c.setFont("Times-Bold", 9.5)
    c.drawString(left_x, y + 6.0, "CGPA /Percentage in Qualifying")
    c.drawString(left_x, y - 6.0, "PG exam:")
    draw_digit_box_row(c, colon_x - 12.0, y - 10.0, pg_val)

    # ── 6. Marks scored in qualifying PG over min (20) ──────────────────────
    y -= 45.0
    c.setFont("Times-Bold", 8.8)
    c.drawString(
        left_x,
        y + 6.0,
        "Marks scored in qualifying post graduate degree examination over and above the minimum prescribed",
    )
    c.drawString(left_x, y - 6.0, "marks (20)")
    c.drawString(colon_x - 55.0, y - 6.0, ":")
    draw_digit_box_row(c, colon_x - 38.0, y - 10.0, pg_20)

    # ── 7. Formula Note ─────────────────────────────────────────────────────
    y -= 34.0
    c.setFont("Times-Roman", 8.5)
    c.drawString(left_x, y, "(In case of CGPA (A= (((CGPA*10)-60)/40)*20.")
    y -= 12.5
    c.drawString(left_x, y, "in case of Percentage = ((Percentage-55)/45)*20.")
    y -= 12.5
    c.drawString(
        left_x,
        y,
        "In case of CGPA-less than 6 or percentage less than 60%, the normalized merit mark is Zero.)",
    )

    # ── 8. Entrance Marks ───────────────────────────────────────────────────
    y -= 35.0
    c.setFont("Times-Bold", 9.8)
    c.drawString(left_x, y, "Entrance Marks")
    c.drawString(colon_x - 55.0, y, ":")
    draw_digit_box_row(c, colon_x - 38.0, y - 5.0, ent_score)

    # ── 9. Interview Marks (30) ─────────────────────────────────────────────
    y -= 32.0
    c.setFont("Times-Bold", 9.8)
    c.drawString(left_x, y, "Interview Marks (30)")
    c.drawString(colon_x - 55.0, y, ":")
    draw_digit_box_row(c, colon_x - 38.0, y - 5.0, int_score)

    # ── 10. Category under Which seat is claimed ────────────────────────────
    y -= 34.0
    c.setFont("Times-Bold", 9.5)
    c.drawString(left_x, y + 6.0, "Category under")
    c.drawString(left_x, y - 6.0, "Which seat is claimed")
    c.drawString(colon_x - 80.0, y, ":")

    mode_tbl_x = colon_x - 65.0
    mode_w = [38.0, 54.0, 54.0]
    mode_labels = ["FT", "PT(Int.)", "PT(Ext.)"]
    cur_m_x = mode_tbl_x
    for idx, (lbl, w) in enumerate(zip(mode_labels, mode_w)):
        c.setLineWidth(0.85)
        c.rect(cur_m_x, y - 8.0, w, 20.0, fill=0, stroke=1)
        c.setFont("Times-Roman", 8.5)
        c.drawCentredString(cur_m_x + w / 2.0, y - 3.0, lbl)

        # Check selection
        is_sel = False
        if idx == 0 and ("FT" in mode_val.upper() or "FULL" in mode_val.upper()):
            is_sel = True
        elif idx == 1 and ("INT" in mode_val.upper()):
            is_sel = True
        elif idx == 2 and ("EXT" in mode_val.upper()):
            is_sel = True

        if is_sel:
            draw_check_symbol(c, cur_m_x + 3.0, y - 6.0, size=9.0)
        cur_m_x += w

    # ── 11. Regional Claim ──────────────────────────────────────────────────
    y -= 36.0
    c.setFont("Times-Bold", 9.8)
    c.drawString(left_x, y, "Regional Claim")
    c.drawString(colon_x - 80.0, y, ": Other")

    if not is_puducherry:
        draw_check_symbol(c, colon_x - 42.0, y - 1.0, size=9.0)

    # Other State categories table: GE, OBC, SC, ST, PH
    other_cats = ["GE", "OBC", "SC", "ST", "PH"]
    other_tbl_x = colon_x + 50.0
    cur_o_x = other_tbl_x
    for cat in other_cats:
        c.setLineWidth(0.85)
        c.rect(cur_o_x, y - 5.0, 26.0, 18.0, fill=0, stroke=1)
        c.setFont("Times-Roman", 8.5)
        c.drawCentredString(cur_o_x + 13.0, y - 1.0, cat)
        if not is_puducherry and cat in selected_other_cats:
            draw_check_symbol(c, cur_o_x + 2.0, y - 4.0, size=8.0)
        cur_o_x += 26.0

    # ── 12. Puducherry State ────────────────────────────────────────────────
    y -= 26.0
    c.setFont("Times-Bold", 9.8)
    c.drawString(left_x, y, "Puducherry State")
    if is_puducherry:
        draw_check_symbol(c, left_x + 95.0, y - 1.0, size=9.0)

    # Puducherry State categories table: GE, OBC, BCM, MBC, EBC, BT, SC, PH
    pudu_cats = ["GE", "OBC", "BCM", "MBC", "EBC", "BT", "SC", "PH"]
    pudu_tbl_x = left_x + 130.0
    cur_p_x = pudu_tbl_x
    for cat in pudu_cats:
        c.setLineWidth(0.85)
        c.rect(cur_p_x, y - 5.0, 26.0, 18.0, fill=0, stroke=1)
        c.setFont("Times-Roman", 8.5)
        c.drawCentredString(cur_p_x + 13.0, y - 1.0, cat)
        if is_puducherry and cat in selected_pudu_cats:
            draw_check_symbol(c, cur_p_x + 2.0, y - 4.0, size=8.0)
        cur_p_x += 26.0

    # Finalize PDF page
    c.showPage()
    c.save()

    return buf.getvalue()

