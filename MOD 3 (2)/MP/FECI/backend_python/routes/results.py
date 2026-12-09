from fastapi import APIRouter, HTTPException
from database import get_feci_db
from config import DEPARTMENTS, CASTE_CATEGORIES, CUTOFF_MULTIPLIER
from services.candidate_mapper import fetch_candidates, format_eligible_candidate

router = APIRouter()


@router.get("/")
def get_results():
    """
    Return eligibility results from feci.candidates.
    """
    try:
        feci_db = get_feci_db()
        raw = fetch_candidates(feci_db)

        if not raw:
            return {
                "success": True,
                "data": {
                    "summary": {
                        "totalCandidates": 0,
                        "eligibleCount": 0,
                        "notEligibleCount": 0,
                        "selectedCount": 0,
                    },
                    "categoryStats": {},
                    "allCandidates": [],
                },
            }

        def _parse_score(c):
            s = c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore")
            if s is None or s == "":
                return None
            try:
                return float(s)
            except (ValueError, TypeError):
                return None

        working_set = [format_eligible_candidate(a) for a in raw]

        category_stats = {}
        for dept in DEPARTMENTS:
            dept_all = [c for c in working_set if c["department"] == dept]
            scores = [_parse_score(c) for c in dept_all if _parse_score(c) is not None]
            highest = max(scores) if scores else 0.0
            cutoff = highest / 2.0  # Formula: Highest Mark / 2

            dept_eligible = []
            for c in dept_all:
                score_val = _parse_score(c)
                # Formula: Candidate Mark > (Highest Mark / 2)
                if score_val is not None and highest > 0 and score_val > (highest / 2.0):
                    c["eligibilityStatus"] = "Eligible"
                    c["interviewStatus"] = "Selected"
                    dept_eligible.append(c)
                else:
                    c["eligibilityStatus"] = "Not Eligible"
                    c["interviewStatus"] = "Not Selected"
                c["highestScore"] = highest
                c["cutoff"] = cutoff

            dept_eligible = sorted(
                dept_eligible,
                key=lambda x: _parse_score(x) or 0.0,
                reverse=True,
            )

            caste_rankings = {}
            for caste in CASTE_CATEGORIES:
                caste_eligible = sorted(
                    [c for c in dept_eligible if c["caste"] == caste],
                    key=lambda x: _parse_score(x) or 0.0,
                    reverse=True,
                )
                caste_rankings[caste] = {
                    "caste": caste,
                    "selectedCount": len(caste_eligible),
                    "candidates": [
                        {**c, "highestScore": highest, "cutoff": cutoff, "rank": idx + 1}
                        for idx, c in enumerate(caste_eligible)
                    ],
                }

            category_stats[dept] = {
                "department": dept,
                "highestScore": highest,
                "cutoff": cutoff,
                "selectedCount": len(dept_eligible),
                "casteRankings": caste_rankings,
                "candidates": [
                    {**c, "highestScore": highest, "cutoff": cutoff, "rank": c.get("rank") or idx + 1}
                    for idx, c in enumerate(dept_eligible)
                ],
            }

        eligible_set = [c for c in working_set if c["eligibilityStatus"] == "Eligible"]
        not_eligible_set = [c for c in working_set if c["eligibilityStatus"] == "Not Eligible"]

        summary = {
            "totalCandidates": len(working_set),
            "eligibleCount": len(eligible_set),
            "notEligibleCount": len(not_eligible_set),
            "selectedCount": len(eligible_set),
        }

        return {
            "success": True,
            "data": {
                "summary": summary,
                "categoryStats": category_stats,
                "allCandidates": working_set,
                "eligibleCandidates": eligible_set,
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
