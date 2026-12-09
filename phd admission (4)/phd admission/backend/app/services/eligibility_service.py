import re
from typing import Dict, List, Any, Optional
from app.config import settings

def normalize_text(text: str) -> str:
    """
    Normalizes degree/branch strings for robust comparison:
    - lowercase & trim
    - replace '&' with 'and'
    - fix common typos (e.g., informtion -> information, inforamtion -> information)
    - replace abbreviations (e.g., info tech -> information technology, comp sci -> computer science)
    - remove punctuation (dots, hyphens, slashes, parentheses)
    - collapse whitespace
    """
    if not text:
        return ""
    s = text.lower().strip()
    s = s.replace("&", " and ")
    s = re.sub(r'\binformtion\b', 'information', s)
    s = re.sub(r'\binforamtion\b', 'information', s)
    s = re.sub(r'\binfortmation\b', 'information', s)
    s = re.sub(r'\binfo tech\b', 'information technology', s)
    s = re.sub(r'\bcomp sci\b', 'computer science', s)
    s = re.sub(r'[\.\-\/\(\)]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def _match_any(target: str, keywords: List[str]) -> bool:
    """Checks if any keyword is present in the normalized target text (using word precision for short tokens)."""
    norm_target = normalize_text(target)
    if not norm_target:
        return False
    words_in_target = set(norm_target.split())
    for kw in keywords:
        norm_kw = normalize_text(kw)
        if not norm_kw:
            continue
        # For short tokens (<= 3 chars, e.g., 'it', 'cs', 'ce', 'me', 'ee', 'eng', 'mat', 'phy'),
        # require word match so 'eng' doesn't match 'engineering' or 'mat' match 'information'
        if len(norm_kw) <= 3 and norm_kw not in ["ece", "eee", "eie", "cse", "che"]:
            if norm_kw in words_in_target:
                return True
        else:
            if norm_kw in norm_target:
                return True
    return False

# Degree type helpers
def is_engineering_ug(degree: str) -> bool:
    norm = normalize_text(degree)
    return any(k in norm for k in ["btech", "be", "b tech", "b e", "bachelor of technology", "bachelor of engineering"])

def is_engineering_pg(degree: str) -> bool:
    norm = normalize_text(degree)
    return any(k in norm for k in ["mtech", "me", "m tech", "m e", "master of technology", "master of engineering", "ms", "m s"])

def is_science_ug(degree: str) -> bool:
    norm = normalize_text(degree)
    return any(k in norm for k in ["bsc", "b sc", "bca", "b c a", "bachelor of science", "bachelor of computer"])

def is_science_pg(degree: str) -> bool:
    norm = normalize_text(degree)
    return any(k in norm for k in ["mca", "m c a", "msc", "m sc", "ms", "m s", "master of computer", "master of science"])


# --- Department Specific Checkers ---

def check_cse_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    1. CSE - COMPUTER SCIENCE & ENGINEERING
    UG Eligible: CSE, IT, ECE
    PG Eligible: CSE, IT, Information Security, Related CS/IT specialization
    """
    ug_valid = _match_any(ug_branch, [
        "computer science", "cse", "cs", "information technology", "it", 
        "electronics and communication", "ece"
    ])
    pg_valid = _match_any(pg_branch, [
        "computer science", "cse", "cs", "information technology", "it",
        "information security", "software engineering", "data science",
        "artificial intelligence", "ai", "cyber security", "computer networks",
        "machine learning", "network security"
    ])
    return ug_valid and pg_valid


def check_cs_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    2. CS - COMPUTER SCIENCE
    Eligible UG:
    - B.E./B.Tech in Computer Science & Engineering (CSE) or Information Technology (IT)
    - B.Sc Computer Science, BCA, Equivalent CS qualification
    Eligible PG:
    - M.E./M.Tech in CSE, IT, or related specialization
    - MCA, M.S. Computer Science, M.Sc Computer Science, Information Technology
    """
    ug_deg_norm = normalize_text(ug_deg)
    pg_deg_norm = normalize_text(pg_deg)

    # 1. Engineering UG in CSE or IT (with valid PG in CS/IT/MCA/M.Tech)
    if is_engineering_ug(ug_deg) or _match_any(ug_deg, ["btech", "be", "b tech", "b e", "bachelor of technology", "bachelor of engineering"]):
        ug_cse_it = _match_any(ug_branch, [
            "computer science", "cse", "cs", "information technology", "it"
        ])
        pg_cs_it = _match_any(pg_branch + " " + pg_deg, [
            "computer science", "cse", "cs", "information technology", "it",
            "information security", "software engineering", "data science",
            "artificial intelligence", "ai", "cyber security", "computer networks",
            "machine learning", "network security", "computer applications", "mca"
        ])
        if ug_cse_it and pg_cs_it:
            return True

    # 2. Science/Computer Applications UG (B.Sc CS, BCA, Equivalent)
    ug_valid = (is_science_ug(ug_deg) or "bachelor" in ug_deg_norm) and \
               _match_any(ug_branch + " " + ug_deg, ["computer science", "cs", "bca", "computer applications", "information technology", "it"])

    pg_valid = (is_science_pg(pg_deg) or is_engineering_pg(pg_deg) or "master" in pg_deg_norm) and \
               _match_any(pg_branch + " " + pg_deg, ["computer applications", "mca", "computer science", "cse", "cs", "information technology", "it"])

    return ug_valid and pg_valid


def check_it_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    3. IT - INFORMATION TECHNOLOGY
    UG Eligible: IT, CSE, ECE, EEE, EIE (Electronics & Instrumentation)
    PG Eligible: IT, CSE, Information Security, Related CS/IT specialization
    """
    ug_valid = _match_any(ug_branch, [
        "information technology", "it", "computer science", "cse", "cs",
        "electronics and communication", "ece", "electrical and electronics", "eee",
        "electronics and instrumentation", "instrumentation", "eie", "ei"
    ])
    pg_valid = _match_any(pg_branch, [
        "information technology", "it", "computer science", "cse", "cs",
        "information security", "software engineering", "data science",
        "artificial intelligence", "ai", "cyber security", "computer networks",
        "machine learning", "network security"
    ])
    return ug_valid and pg_valid


def check_ece_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    4. ECE - ELECTRONICS & COMMUNICATION ENGINEERING
    UG Eligible: ECE
    PG Eligible: Electronics, Communication Systems, ECE, Wireless Comm, VLSI, Embedded Systems, Biomedical, Medical Electronics, Network & Info Security, Related specialization
    """
    ug_valid = _match_any(ug_branch, ["electronics and communication", "ece"])
    pg_valid = _match_any(pg_branch, [
        "electronics", "communication", "ece", "wireless", "vlsi", "embedded",
        "biomedical", "medical electronics", "network and information security", "network security", "signal processing"
    ])
    return ug_valid and pg_valid


def check_eee_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    5. EEE - ELECTRICAL & ELECTRONICS ENGINEERING
    UG Eligible: EEE, EIE (Electronics & Instrumentation)
    PG Eligible: EEE, Related Electrical/Power specialization
    """
    ug_valid = _match_any(ug_branch, [
        "electrical and electronics", "eee", "electronics and instrumentation", "instrumentation", "eie", "ei"
    ])
    pg_valid = _match_any(pg_branch, [
        "electrical and electronics", "eee", "electrical", "power systems", "power electronics",
        "high voltage", "electric drives", "renewable energy", "smart grid", "control systems"
    ])
    return ug_valid and pg_valid


def check_eie_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    6. EIE - ELECTRONICS & INSTRUMENTATION ENGINEERING
    UG Eligible: EIE, Instrumentation & Control, Control & Instrumentation, Biomedical, EEE
    PG Eligible: Instrumentation, Instrumentation & Control, Control and Instrumentation, Process Control & Instrumentation, Drives & Control, Applied Electronics, Biomedical, Electronics, Related
    """
    ug_valid = _match_any(ug_branch, [
        "electronics and instrumentation", "instrumentation and control", "control and instrumentation",
        "biomedical", "electrical and electronics", "eee", "eie", "ei", "instrumentation"
    ])
    pg_valid = _match_any(pg_branch, [
        "instrumentation", "instrumentation and control", "control and instrumentation",
        "process control", "drives and control", "applied electronics", "biomedical",
        "electronics engineering", "electronics", "sensors"
    ])
    return ug_valid and pg_valid


def check_me_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    7. ME - MECHANICAL ENGINEERING
    UG Eligible: Mechanical Engineering, Mechatronics
    PG Eligible: Energy Tech, Mechatronics, Product Design & Mfg, Production, Manufacturing, CAD-CAM, Thermal, Industrial, Nano, Material, Automobile, Aeronautical, Agriculture, Related
    """
    ug_valid = _match_any(ug_branch, ["mechanical", "mechatronics", "me"])
    pg_valid = _match_any(pg_branch, [
        "energy technology", "mechatronics", "product design", "production",
        "manufacturing", "cad cam", "cadcam", "thermal", "industrial engineering",
        "nano technology", "material technology", "automobile", "aeronautical",
        "agriculture engineering", "mechanical", "robotics", "design"
    ])
    return ug_valid and pg_valid


def check_che_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    9. CHE – Chemical Engineering
    UG: B.E./B.Tech Chemical Engineering/Chemical Technology.
    PG: M.E./M.Tech/M.S.(by Research) Chemical/Biochemical/Biotechnology/Petroleum/Petrochemical/
        Electrochemical/Pharmaceutical/Food Technology/Ceramics & Cement Technology/Polymer/
        Nano Technology/Industrial Safety/Environmental Engineering/Energy & Environmental Engineering/
        Process Control/Industrial Biotechnology/allied Chemical Engineering/Technology.
    """
    ug_norm = normalize_text(ug_branch)
    # Pure chemistry UG is NOT eligible for Chemical Engineering
    if "chemistry" in ug_norm and not any(k in ug_norm for k in ["chemical", "engineering", "technology"]):
        return False

    ug_valid = _match_any(ug_branch, [
        "chemical engineering", "chemical technology", "chemical", "che", "petrochemical"
    ])

    pg_norm = normalize_text(pg_branch)
    # Pure chemistry PG is NOT eligible for Chemical Engineering
    if "chemistry" in pg_norm and not any(k in pg_norm for k in ["chemical", "biochemical", "petrochemical", "electrochemical", "technology", "engineering"]):
        return False

    pg_valid = _match_any(pg_branch, [
        "chemical", "biochemical", "biotechnology", "petroleum", "petrochemical",
        "electrochemical", "pharmaceutical", "food technology", "ceramics and cement",
        "ceramics", "cement", "polymer", "nano technology", "industrial safety",
        "environmental engineering", "energy and environmental", "process control",
        "industrial biotechnology", "allied chemical engineering", "chemical technology",
        "chemical engineering"
    ])
    return ug_valid and pg_valid


def check_chemistry_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    10. Chemistry
    UG AND PG must both be in Chemistry/specific Chemistry domain.
    IMPORTANT: Chemistry is completely separate from Chemical Engineering (CHE).
    """
    ug_norm = normalize_text(ug_branch + " " + ug_deg)
    pg_norm = normalize_text(pg_branch + " " + pg_deg)

    # Must be in Chemistry domain
    ug_has_chem = "chemistry" in ug_norm
    pg_has_chem = "chemistry" in pg_norm

    # Chemical Engineering / Chemical Technology is completely separate and ineligible for Chemistry
    ug_not_che = ("chemical engineering" not in ug_norm) and ("chemical technology" not in ug_norm)
    pg_not_che = ("chemical engineering" not in pg_norm) and ("chemical technology" not in pg_norm)

    return ug_has_chem and ug_not_che and pg_has_chem and pg_not_che


def check_ce_eligibility(ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """
    7. CE – Civil Engineering
    Route 1:
      UG: B.E./B.Tech Civil/Structural Engineering.
      PG: M.E./M.Tech Civil/Structural/Geotechnical/Hydraulic & Water Resources/Ocean/
          Environmental Engineering/Environmental Technology/Advanced Construction Technology/
          Geoinformatics/related specializations.
    Alternative:
      UG: B.E./B.Tech Chemical Engineering/Environmental Engineering.
      PG: M.E./M.Tech Environmental Engineering/Environmental Management/Energy Technology/
          related specializations.
    """
    is_civil_ug = _match_any(ug_branch, ["civil", "structural", "ce"])
    is_chem_env_ug = _match_any(ug_branch, [
        "chemical engineering", "chemical technology", "chemical",
        "environmental engineering", "environmental"
    ])

    if is_civil_ug:
        return _match_any(pg_branch, [
            "civil", "structural", "geotechnical", "hydraulic", "water resources",
            "ocean", "environmental engineering", "environmental technology",
            "advanced construction technology", "construction technology",
            "geoinformatics", "geo informatics", "transportation", "soil mechanics",
            "foundation engineering", "remote sensing", "environmental"
        ])

    if is_chem_env_ug:
        return _match_any(pg_branch, [
            "environmental engineering", "environmental management", "energy technology",
            "environmental science", "environmental", "energy"
        ])

    return False


def check_science_humanities_eligibility(dept_code: str, ug_deg: str, ug_branch: str, pg_deg: str, pg_branch: str) -> bool:
    """Science and humanities matching for PHY, ENG, MAT."""
    code = dept_code.upper()
    if code in ["PHY", "PHYSICS"]:
        return _match_any(ug_branch + " " + ug_deg, ["physics"]) and _match_any(pg_branch + " " + pg_deg, ["physics"])
    elif code in ["ENG", "ENGLISH"]:
        return _match_any(ug_branch + " " + ug_deg, ["english", "english literature", "humanities"]) and _match_any(pg_branch + " " + pg_deg, ["english", "english literature"])
    elif code in ["MAT", "MATHEMATICS", "MATHS"]:
        return _match_any(ug_branch + " " + ug_deg, ["mathematics", "maths", "applied mathematics"]) and _match_any(pg_branch + " " + pg_deg, ["mathematics", "maths", "applied mathematics"])
    return False


def is_department_eligible(ug_degree: str, ug_branch: str, pg_degree: str, pg_branch: str, dept_code: str) -> bool:
    """
    Evaluates binary eligibility (True/False) for a given department code based strictly on UG and PG qualifications.
    """
    code = (dept_code or "").strip().upper()

    if code == "CSE":
        return check_cse_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "CS":
        return check_cs_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "IT":
        return check_it_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "ECE":
        return check_ece_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "EEE":
        return check_eee_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "EIE":
        return check_eie_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "CE":
        return check_ce_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "ME":
        return check_me_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code == "CHE":
        return check_che_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code in ["CHEMISTRY", "CHY", "CHEM"]:
        return check_chemistry_eligibility(ug_degree, ug_branch, pg_degree, pg_branch)
    elif code in ["PHY", "ENG", "MAT"]:
        return check_science_humanities_eligibility(code, ug_degree, ug_branch, pg_degree, pg_branch)
    
    return False


def get_applicant_department_eligibility(ug_degree: str, ug_branch: str, pg_degree: str, pg_branch: str) -> Dict[str, Any]:
    """
    Evaluates eligibility for all departments in settings.DEPARTMENTS.
    Returns:
    {
       "eligible": [{"code": "CSE", "name": "Computer Science and Engineering"}, ...],
       "ineligible": [{"code": "CE", "name": "Civil Engineering"}, ...],
       "evaluation_map": {"CSE": True, "CE": False, ...}
    }
    """
    eligible_list = []
    ineligible_list = []
    eval_map = {}

    for code, name in settings.DEPARTMENTS.items():
        is_elig = is_department_eligible(ug_degree, ug_branch, pg_degree, pg_branch, code)
        eval_map[code] = is_elig
        dept_obj = {"code": code, "name": name}
        if is_elig:
            eligible_list.append(dept_obj)
        else:
            ineligible_list.append(dept_obj)

    return {
        "eligible": eligible_list,
        "ineligible": ineligible_list,
        "evaluation_map": eval_map
    }


# ---------------------------------------------------------------------------
# SYSTEM ELIGIBILITY EVALUATION (PTU Ph.D Admissions 2026-27)
# ---------------------------------------------------------------------------
_DEPT_UG_KEYWORDS = {
    "CSE": ["b.tech", "b.e", "bachelor", "information technology", "it", "computer science", "cse", "cs", "electronics and communication", "ece"],
    "CS":  ["b.tech", "b.e", "b.sc", "bca", "bachelor", "computer science", "cse", "cs", "computer applications", "information technology", "it"],
    "IT":  ["b.tech", "b.e", "bachelor", "information technology", "it", "computer science", "cse", "cs", "electronics and communication", "ece", "electrical and electronics", "eee", "instrumentation", "eie", "ei"],
    "ECE": ["b.tech", "b.e", "bachelor", "electronics and communication", "ece"],
    "EEE": ["b.tech", "b.e", "bachelor", "electrical and electronics", "eee", "electronics and instrumentation", "instrumentation", "eie", "ei"],
    "EIE": ["b.tech", "b.e", "bachelor", "instrumentation", "electrical and electronics", "eee", "eie", "ei", "biomedical"],
    "ME":  ["b.tech", "b.e", "bachelor", "mechanical", "mechatronics"],
    "CHE": ["b.tech", "b.e", "bachelor", "chemical engineering", "chemical technology", "chemical"],
    "Chemistry": ["b.sc", "bachelor", "chemistry"],
    "CHY": ["b.sc", "bachelor", "chemistry"],
    "CE":  ["b.tech", "b.e", "bachelor", "civil", "structural", "chemical", "environmental"],
    "PHY": ["b.sc", "bachelor", "physics"],
    "MAT": ["b.sc", "bachelor", "mathematics", "maths"],
    "ENG": ["bachelor", "english"],
}

_DEPT_PG_KEYWORDS = {
    "CSE": ["m.tech", "m.e", "master", "computer science", "cse", "cs", "information technology", "it"],
    "CS":  ["m.tech", "m.e", "mca", "m.sc", "m.s", "master", "computer science", "cse", "cs", "computer applications", "information technology", "it"],
    "IT":  ["m.tech", "m.e", "master", "information technology", "it", "computer science", "cse", "cs"],
    "ECE": ["m.tech", "m.e", "master", "electronics", "communication", "ece"],
    "EEE": ["m.tech", "m.e", "master", "electrical", "eee", "power"],
    "EIE": ["m.tech", "m.e", "master", "instrumentation", "electronics"],
    "ME":  ["m.tech", "m.e", "master", "mechanical", "mechatronics", "thermal", "energy technology", "production", "manufacturing"],
    "CHE": ["m.tech", "m.e", "master", "chemical", "biochemical", "biotechnology", "petroleum", "polymer"],
    "Chemistry": ["m.sc", "master", "chemistry"],
    "CHY": ["m.sc", "master", "chemistry"],
    "CE":  ["m.tech", "m.e", "master", "civil", "structural", "environmental", "geotechnical", "hydraulic"],
    "PHY": ["m.sc", "master", "physics"],
    "MAT": ["m.sc", "master", "mathematics", "maths"],
    "ENG": ["m.a", "master", "english"],
}


def is_open_university_qualification(pg_univ: str, pg_college: str, pg_deg: str) -> bool:
    """Checks if PG was obtained via Open University or Distance mode (ineligible per PTU rules)."""
    text = f"{pg_univ} {pg_college} {pg_deg}".lower()
    disallowed_keywords = [
        "open university", "distance education", "distance mode", "correspondence",
        "ignou", "ksou", "braou", "ycmou", "vmou", "dde", "directorate of distance"
    ]
    return any(kw in text for kw in disallowed_keywords)


def evaluate_department_eligibility(ug_degree: str, ug_branch: str, pg_degree: str,
                                    pg_branch: str, dept_code: str,
                                    pg_mark_type: Optional[str] = None,
                                    pg_mark_value: Optional[float] = None,
                                    pg_percentage: Optional[float] = None,
                                    pg_university: Optional[str] = None,
                                    pg_college: Optional[str] = None,
                                    category: str = "General",
                                    is_pwd: bool = False,
                                    ug_mark_type: Optional[str] = None,
                                    ug_mark_value: Optional[float] = None,
                                    ug_percentage: Optional[float] = None) -> Dict[str, Any]:
    """
    System-driven academic eligibility evaluation for a SINGLE department per PTU Ph.D 2026-27 Prospectus.

    Returns:
      {
        "dept_code": "CSE",
        "system_eligibility": "ELIGIBLE" | "INELIGIBLE",
        "eligible": bool,
        "reason": "<clear reason>",
        "ug_ok": bool, "pg_ok": bool
      }
    """
    dept_name = settings.DEPARTMENTS.get(dept_code, dept_code)
    code = dept_code.upper()
    if code in ["CHEMISTRY", "CHY", "CHEM"]:
        code = "Chemistry"

    # 1. Open University Master's restriction
    if is_open_university_qualification(pg_university or "", pg_college or "", pg_degree or ""):
        return {
            "dept_code": dept_code,
            "system_eligibility": "INELIGIBLE",
            "eligible": False,
            "reason": "Master's qualification obtained through Open University / Distance Education is not eligible for Ph.D. admission as per PTU regulations.",
            "ug_ok": False,
            "pg_ok": False
        }

    # 2. Minimum Eligibility Validation for UG and PG:
    # Must satisfy: Percentage >= 55% OR CGPA >= 6.0
    # UG Check
    if ug_mark_type and ug_mark_value is not None:
        u_type = ug_mark_type.upper().strip()
        if u_type == "CGPA" and ug_mark_value < 6.0:
            return {
                "dept_code": dept_code,
                "system_eligibility": "INELIGIBLE",
                "eligible": False,
                "reason": f"Undergraduate (UG) CGPA ({ug_mark_value}) is below minimum requirement (6.0 CGPA on 10-point scale or 55%).",
                "ug_ok": False,
                "pg_ok": True
            }
        elif u_type == "PERCENTAGE" and ug_mark_value < 55.0:
            return {
                "dept_code": dept_code,
                "system_eligibility": "INELIGIBLE",
                "eligible": False,
                "reason": f"Undergraduate (UG) Percentage ({ug_mark_value}%) is below minimum requirement (55% or 6.0 CGPA).",
                "ug_ok": False,
                "pg_ok": True
            }
    elif ug_percentage is not None and ug_percentage < 55.0:
        return {
            "dept_code": dept_code,
            "system_eligibility": "INELIGIBLE",
            "eligible": False,
            "reason": f"Undergraduate (UG) Percentage ({ug_percentage}%) is below minimum requirement (55% or 6.0 CGPA).",
            "ug_ok": False,
            "pg_ok": True
        }

    # PG Check
    if pg_mark_type and pg_mark_value is not None:
        m_type = pg_mark_type.upper().strip()
        if m_type == "CGPA" and pg_mark_value < 6.0:
            return {
                "dept_code": dept_code,
                "system_eligibility": "INELIGIBLE",
                "eligible": False,
                "reason": f"Postgraduate (PG) CGPA ({pg_mark_value}) is below minimum requirement (6.0 CGPA on 10-point scale or 55%).",
                "ug_ok": True,
                "pg_ok": False
            }
        elif m_type == "PERCENTAGE" and pg_mark_value < 55.0:
            return {
                "dept_code": dept_code,
                "system_eligibility": "INELIGIBLE",
                "eligible": False,
                "reason": f"Postgraduate (PG) Percentage ({pg_mark_value}%) is below minimum requirement (55% or 6.0 CGPA).",
                "ug_ok": True,
                "pg_ok": False
            }
    elif pg_percentage is not None and pg_percentage < 55.0:
        return {
            "dept_code": dept_code,
            "system_eligibility": "INELIGIBLE",
            "eligible": False,
            "reason": f"Postgraduate (PG) Percentage ({pg_percentage}%) is below minimum requirement (55% or 6.0 CGPA).",
            "ug_ok": True,
            "pg_ok": False
        }

    # 3. Department qualification criteria
    eligible = is_department_eligible(ug_degree, ug_branch, pg_degree, pg_branch, dept_code)

    ug_kw = _DEPT_UG_KEYWORDS.get(code)
    pg_kw = _DEPT_PG_KEYWORDS.get(code)
    ug_ok = _match_any(ug_branch + " " + ug_degree, ug_kw) if ug_kw is not None else True
    pg_ok = _match_any(pg_branch + " " + pg_degree, pg_kw) if pg_kw is not None else True

    if eligible:
        reason = f"Qualifies for {dept_name} per PTU Ph.D 2026-27 eligibility criteria (UG & PG qualifications match)."
    elif not ug_ok and not pg_ok:
        reason = f"Both UG and PG qualifications do not match the {dept_name} eligibility criteria."
    elif not ug_ok:
        reason = f"Required UG qualification/branch does not match the {dept_name} eligibility criteria."
    elif not pg_ok:
        reason = f"Qualifying PG degree/specialization does not match the {dept_name} eligibility criteria."
    else:
        reason = f"Qualification does not satisfy the combined UG+PG criteria for {dept_name}."

    return {
        "dept_code": dept_code,
        "system_eligibility": "ELIGIBLE" if eligible else "INELIGIBLE",
        "eligible": eligible,
        "reason": reason,
        "ug_ok": ug_ok,
        "pg_ok": pg_ok,
    }


def get_applicant_system_eligibility_map(ug_degree: str, ug_branch: str, pg_degree: str,
                                         pg_branch: str, department_codes=None) -> Dict[str, Any]:
    """
    Evaluates system eligibility (with reasons) for each of the given department
    codes independently. Used by the application, scrutiny, and publication flows.
    """
    codes = department_codes or list(settings.DEPARTMENTS.keys())
    result = {}
    for code in codes:
        result[code] = evaluate_department_eligibility(
            ug_degree, ug_branch, pg_degree, pg_branch, code
        )
    return result

