"""
services/shortlisted_service.py
===============================
Provides service functions for fetching, syncing, and organizing shortlisted candidates
from the feci.shortlisted_candidates collection.
"""

from typing import Dict, List, Optional, Any
from pathlib import Path
from bson import ObjectId
from database import get_feci_db

SHORTLISTED_COLLECTION = "shortlisted_candidates"

CUTOFF_MULTIPLIER = 0.5

DEPARTMENTS = [
    "CSE",
    "CS",
    "IT",
    "ECE",
    "EEE",
    "Chemical",
    "Civil",
    "Mechanical",
    "CHE",
    "MAT",
    "PHY",
    "ENG",
    "EI",
]

DEPT_CODE_MAP = {
    "CSE": "CSE",
    "CS": "CS",
    "IT": "IT",
    "ECE": "ECE",
    "EEE": "EEE",
    "Chemical": "CHE",
    "CHE": "CHE",
    "Civil": "CE",
    "CE": "CE",
    "Mechanical": "ME",
    "ME": "ME",
    "MAT": "MAT",
    "PHY": "PHY",
    "ENG": "ENG",
    "EI": "EIE",
    "EIE": "EIE",
}

DEPT_FULL_NAMES = {
    "CSE": "Computer Science and Engineering",
    "CS": "Computer Science",
    "IT": "Information Technology",
    "ECE": "Electronics and Communication Engineering",
    "EEE": "Electrical and Electronics Engineering",
    "Chemical": "Chemical Engineering",
    "CHE": "Chemistry",
    "Civil": "Civil Engineering",
    "CE": "Civil Engineering",
    "Mechanical": "Mechanical Engineering",
    "ME": "Mechanical Engineering",
    "MAT": "Mathematics",
    "PHY": "Physics",
    "ENG": "English",
    "EI": "Electronics and Instrumentation",
    "EIE": "Electronics and Instrumentation",
}


DEPT_MAP_TO_UI = {
    "CSE": "CSE",
    "CS": "CS",
    "IT": "IT",
    "ECE": "ECE",
    "EEE": "EEE",
    "Chemical": "Chemical",
    "CHE": "CHE",
    "Civil": "Civil",
    "CE": "Civil",
    "CIV": "Civil",
    "Mechanical": "Mechanical",
    "ME": "Mechanical",
    "MEC": "Mechanical",
    "MAT": "MAT",
    "PHY": "PHY",
    "ENG": "ENG",
    "EI": "EI",
    "EIE": "EI",
}


def clean_state(raw: Any) -> str:
    s = str(raw or "").strip().lower()
    if "pondi" in s or "pudu" in s:
        return "Puducherry"
    return "Other State"


def clean_caste(raw: Any) -> str:
    s = str(raw or "").strip().upper()
    if s in ("GENERAL", "GE", "OC", "OPEN", "OTHER"):
        return "OC"
    if s in ("OBC", "BC", "OS-OBC", "OBC-NCL", "BCM"):
        return "BC"
    if s in ("MBC",):
        return "MBC"
    if s in ("SC", "ST", "SC/ST", "OS-SC/ST"):
        return "SC/ST"
    if s in ("EWS",):
        return "EWS"
    return str(raw or "OC")


def sync_shortlisted_candidates(db=None):
    if db is None:
        db = get_feci_db()
    from services.progression_service import run_automatic_progression
    try:
        run_automatic_progression(db)
    except Exception as e:
        print(f'[WARN] Progression sync in shortlisted_service failed: {e}')
    coll = db[SHORTLISTED_COLLECTION]
    return list(coll.find({}))


def get_all_shortlisted_candidates(db=None) -> List[Dict[str, Any]]:
    if db is None:
        db = get_feci_db()

    coll = db[SHORTLISTED_COLLECTION]
    docs = list(coll.find({}))
    if not docs:
        docs = sync_shortlisted_candidates(db)
    
    # Deduplicate candidates by (applicantId, department) to eliminate redundancy
    deduped = {}
    for d in docs:
        if "_id" in d and isinstance(d["_id"], ObjectId):
            d["_id"] = str(d["_id"])
        aid = str(d.get("applicantId") or d.get("app_id") or d.get("applicant_id") or str(d.get("candidateId", "")).split("::")[0]).strip()
        raw_dept = d.get("department") or d.get("dept_code") or d.get("dept") or "CSE"
        dept = DEPT_MAP_TO_UI.get(raw_dept, raw_dept)
        key = (aid, dept)
        
        if key not in deduped:
            deduped[key] = dict(d)
        else:
            existing = deduped[key]
            # Prefer composite candidateId with department code e.g. PHD20260067::CE over plain PHD20260067
            if "::" in str(d.get("candidateId", "")) and "::" not in str(existing.get("candidateId", "")):
                existing["candidateId"] = d["candidateId"]
            # Merge missing or non-empty fields
            for k, v in d.items():
                if (existing.get(k) is None or existing.get(k) in ("", "-")) and v not in (None, "", "-"):
                    existing[k] = v

    return list(deduped.values())


def get_shortlisted_response_data(db=None) -> Dict[str, Any]:
    if db is None:
        db = get_feci_db()

    candidates = get_all_shortlisted_candidates(db)

    dept_groups = {d: [] for d in DEPARTMENTS}
    for c in candidates:
        raw_dept = c.get("department") or c.get("dept_code") or "CSE"
        d = DEPT_MAP_TO_UI.get(raw_dept, raw_dept)
        dept_groups.setdefault(d, []).append(c)

    departments = {}
    total_shortlisted = len(candidates)

    for dept in DEPARTMENTS:
        dept_cands = dept_groups.get(dept, [])
        sorted_cands = sorted(
            dept_cands,
            key=lambda x: (
                int(x.get("departmentRank") or x.get("rank") or 999),
                -float(x.get("totalMeritScore") or x.get("meritScore") or 0.0),
            ),
        )

        highest = max([float(x.get("totalMeritScore") or x.get("meritScore") or 0.0) for x in sorted_cands], default=0.0)
        threshold = round(highest * CUTOFF_MULTIPLIER, 2) if highest else 0.0

        departments[dept] = {
            "department": dept,
            "fullName": DEPT_FULL_NAMES.get(dept, dept),
            "totalApplicants": len(sorted_cands),
            "highestScore": highest,
            "threshold": threshold,
            "shortlistedCount": len(sorted_cands),
            "notShortlistedCount": 0,
            "shortlistedCandidates": sorted_cands,
            "allCandidates": sorted_cands,
        }

    return {
        "summary": {
            "totalApplicants": total_shortlisted,
            "shortlistedCount": total_shortlisted,
            "notShortlistedCount": 0,
            "shortlistingCompleted": True,
        },
        "note": "Showing finalized shortlisted candidates directly from the shortlisted_candidates collection.",
        "departments": departments,
        "allApplicants": [c for d in departments.values() for c in d["shortlistedCandidates"]],
    }
