from pymongo import UpdateOne
from database import get_feci_db
from config import CUTOFF_MULTIPLIER, DEPARTMENTS, CASTE_CATEGORIES
from services.candidate_mapper import CANDIDATES_COLLECTION, map_department, normalize_eligibility

def process_candidates():
    db = get_feci_db()
    candidates_coll = db[CANDIDATES_COLLECTION]
    
    all_candidates = list(candidates_coll.find({}))
    if not all_candidates:
        return {
            "summary": {
                "totalCandidates": 0,
                "eligibleCount": 0,
                "notEligibleCount": 0,
                "selectedCount": 0,
            },
            "categoryStats": {},
        }

    updates = []
    category_stats = {}
    total_eligible = 0
    total_not_eligible = 0

    for dept in DEPARTMENTS:
        dept_candidates = [c for c in all_candidates if map_department(c) == dept]
        
        if not dept_candidates:
            category_stats[dept] = {
                "highestScore": 0,
                "cutoff": 0,
                "selectedCount": 0,
                "candidates": [],
                "casteRankings": {},
            }
            continue

        def _parse_score(candidate_doc):
            val = candidate_doc.get("entranceExamScore") if candidate_doc.get("entranceExamScore") is not None else candidate_doc.get("entranceScore")
            if val is None or val == "":
                return None
            try:
                return float(val)
            except (ValueError, TypeError):
                return None

        scores = [
            _parse_score(c)
            for c in dept_candidates
            if _parse_score(c) is not None
        ]

        highest_score = max(scores) if scores else 0.0
        cutoff = highest_score / 2.0  # Formula: Highest Mark / 2

        eligible = []
        not_eligible = []
        for c in dept_candidates:
            score = _parse_score(c)
            # Candidate is eligible ONLY if entrance exam mark > (Highest Mark / 2)
            if score is not None and highest_score > 0 and score > (highest_score / 2.0):
                eligible.append(c)
            else:
                not_eligible.append(c)

        total_eligible += len(eligible)
        total_not_eligible += len(not_eligible)

        # Sort eligible descending by score
        sorted_eligible = sorted(
            eligible,
            key=lambda c: (c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore") or 0),
            reverse=True
        )

        dept_eligible_candidates = []
        for idx, c in enumerate(sorted_eligible):
            rank = idx + 1
            score_val = c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore")
            
            updates.append(UpdateOne(
                {"_id": c["_id"]},
                {"$set": {
                    "eligibility": "ELIGIBLE",
                    "eligibilityStatus": "Eligible",
                    "interviewStatus": "Selected",
                    "cutoff": cutoff,
                    "rank": rank,
                }}
            ))

            dept_eligible_candidates.append({
                "_id": str(c["_id"]),
                "candidateId": c.get("app_id") or c.get("candidateId"),
                "applicantId": c.get("app_id") or c.get("applicantId") or c.get("candidateId") or c.get("applicant_id"),
                "applicant_id": c.get("app_id") or c.get("applicant_id") or c.get("applicantId") or c.get("candidateId"),
                "name": c.get("name"),
                "email": c.get("mail_id") or c.get("email", ""),
                "department": dept,
                "category": dept,
                "caste": c.get("caste", "GENERAL"),
                "gender": c.get("gender", "Male"),
                "academicYear": c.get("academicYear", "26"),
                "qualification": c.get("qualification", "—"),
                "entranceScore": score_val,
                "entranceExamScore": score_val,
                "highestScore": highest_score,
                "cutoff": cutoff,
                "eligibilityStatus": "Eligible",
                "interviewStatus": "Selected",
                "rank": rank,
            })

        caste_rankings = {}
        for caste in CASTE_CATEGORIES:
            caste_eligible = [c for c in sorted_eligible if c.get("caste", "GENERAL") == caste]
            caste_candidates = []
            for idx, c in enumerate(caste_eligible):
                score_val = c.get("entranceExamScore") if c.get("entranceExamScore") is not None else c.get("entranceScore")
                caste_candidates.append({
                    "_id": str(c["_id"]),
                    "candidateId": c.get("app_id") or c.get("candidateId"),
                    "applicantId": c.get("app_id") or c.get("applicantId") or c.get("candidateId") or c.get("applicant_id"),
                    "applicant_id": c.get("app_id") or c.get("applicant_id") or c.get("applicantId") or c.get("candidateId"),
                    "name": c.get("name"),
                    "email": c.get("mail_id") or c.get("email", ""),
                    "department": dept,
                    "category": dept,
                    "caste": caste,
                    "gender": c.get("gender", "Male"),
                    "academicYear": c.get("academicYear", "26"),
                    "qualification": c.get("qualification", "—"),
                    "entranceScore": score_val,
                    "entranceExamScore": score_val,
                    "highestScore": highest_score,
                    "cutoff": cutoff,
                    "eligibilityStatus": "Eligible",
                    "interviewStatus": "Selected",
                    "rank": idx + 1,
                })

            caste_rankings[caste] = {
                "caste": caste,
                "selectedCount": len(caste_eligible),
                "candidates": caste_candidates,
            }

        for c in not_eligible:
            updates.append(UpdateOne(
                {"_id": c["_id"]},
                {"$set": {
                    "eligibility": "NOT ELIGIBLE",
                    "eligibilityStatus": "Not Eligible",
                    "interviewStatus": "Not Selected",
                    "cutoff": cutoff,
                    "rank": None,
                }}
            ))

        category_stats[dept] = {
            "highestScore": highest_score,
            "cutoff": cutoff,
            "selectedCount": len(eligible),
            "candidates": dept_eligible_candidates,
            "casteRankings": caste_rankings,
        }

    if updates:
        candidates_coll.bulk_write(updates)
        try:
            db["applications"].bulk_write(updates)
        except Exception as ex:
            print(f"[DB] Error updating applications: {ex}")

    summary = {
        "totalCandidates": len(all_candidates),
        "eligibleCount": total_eligible,
        "notEligibleCount": total_not_eligible,
        "selectedCount": total_eligible,
    }

    return {"summary": summary, "categoryStats": category_stats}
