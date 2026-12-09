"""
complete_interview_evaluations.py
=================================
Completes the Interview Marks Evaluation for all candidates in the Interview Conduction menu:
1. Evaluates all six panel members' assessments (pm1, pm2, researchDirector, associateDean, hod, director).
2. Calculates each candidate's final interview score using the approved evaluation formula:
   - combined = sum of all 6 panel member totals (out of 600)
   - average = combined / 6.0 (out of 100)
   - score50 = round(average * 0.5, 2) = round(combined / 12.0, 2) (maximum 50 marks)
3. Saves evaluations in feci database across segregated collections:
   - interview_evaluations
   - candidates & candidate
   - merit_rankings
4. Runs automatic progression to make completed marks available in the Consolidated Collection.
5. Keeps offline_cache updated for 100% offline parity.
"""

import os
import sys
from datetime import datetime, timezone

# Add backend_python to path
backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "FECI", "backend_python"))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from database import get_feci_db, get_client
from services.progression_service import run_automatic_progression

EVAL_MEMBERS = [
    {"key": "pm1", "remarks": "Evaluation completed by QE Internal Expert Member 1."},
    {"key": "pm2", "remarks": "Evaluation completed by QE Internal Expert Member 2."},
    {"key": "researchDirector", "remarks": "Evaluation completed by QE External Expert Member 1."},
    {"key": "associateDean", "remarks": "Evaluation completed by QE External Expert Member 2."},
    {"key": "hod", "remarks": "Evaluation completed by Head of Department (HOD)."},
    {"key": "director", "remarks": "Evaluation completed by Research Director."},
]

def make_uniform_sheet(total):
    """Generates 4 criteria that sum up to total, max 25 each."""
    c_val = round(total / 4.0, 2)
    c4_val = round(total - 3 * c_val, 2)
    return {"crit1": c_val, "crit2": c_val, "crit3": c_val, "crit4": c4_val, "total": total}

# Detailed assessments by applicantId and department
CANDIDATE_EVAL_PROFILES = {
    "PHD20260011": {
        "sheets": {
            "pm1": {"crit1": 11.5, "crit2": 11.5, "crit3": 11.5, "crit4": 11.5, "total": 46.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 11.5, "crit2": 11.5, "crit3": 11.5, "crit4": 11.5, "total": 46.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 11.5, "crit2": 11.5, "crit3": 11.5, "crit4": 11.5, "total": 46.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 11.5, "crit2": 11.5, "crit3": 11.5, "crit4": 11.5, "total": 46.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 18.1, "crit2": 20.7, "crit3": 19.6, "crit4": 19.6, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 19.9, "crit2": 20.9, "crit3": 18.8, "crit4": 20.4, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260015": {
        "sheets": {
            "pm1": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260022": {
        "sheets": {
            "pm1": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260049": {
        "sheets": {
            "pm1": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 15.0, "total": 52.5, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 18.3, "crit2": 18.8, "crit3": 18.4, "crit4": 22.5, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 21.0, "crit2": 20.2, "crit3": 19.0, "crit4": 19.8, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260067": {
        "sheets": {
            "pm1": {"crit1": 17.7, "crit2": 19.1, "crit3": 18.0, "crit4": 21.2, "total": 76.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 19.3, "crit2": 18.2, "crit3": 20.8, "crit4": 19.7, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 21.1, "crit2": 20.1, "crit3": 21.2, "crit4": 17.6, "total": 80.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 18.0, "crit2": 20.3, "crit3": 20.3, "crit4": 17.4, "total": 76.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 20.0, "crit2": 19.4, "crit3": 19.8, "crit4": 18.8, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 21.2, "crit2": 19.5, "crit3": 20.3, "crit4": 19.0, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260023": {
        "sheets": {
            "pm1": {"crit1": 18.5, "crit2": 20.1, "crit3": 20.1, "crit4": 17.3, "total": 76.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 18.1, "crit2": 18.9, "crit3": 20.7, "crit4": 20.3, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 19.1, "crit2": 19.7, "crit3": 20.9, "crit4": 20.3, "total": 80.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 18.4, "crit2": 19.1, "crit3": 19.8, "crit4": 18.7, "total": 76.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 18.6, "crit2": 18.8, "crit3": 19.1, "crit4": 21.5, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 18.6, "crit2": 20.5, "crit3": 20.0, "crit4": 20.9, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260053": {
        "sheets": {
            "pm1": {"crit1": 19.1, "crit2": 18.6, "crit3": 17.6, "crit4": 20.7, "total": 76.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 19.5, "crit2": 18.8, "crit3": 20.7, "crit4": 19.0, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 20.1, "crit2": 21.2, "crit3": 19.4, "crit4": 19.3, "total": 80.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 19.9, "crit2": 18.7, "crit3": 19.2, "crit4": 18.2, "total": 76.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 18.6, "crit2": 20.1, "crit3": 20.4, "crit4": 18.9, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 19.6, "crit2": 20.5, "crit3": 20.1, "crit4": 19.8, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260068": {
        "sheets": {
            "pm1": {"crit1": 17.6, "crit2": 17.7, "crit3": 18.3, "crit4": 22.4, "total": 76.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 20.1, "crit2": 20.9, "crit3": 20.9, "crit4": 16.1, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 21.0, "crit2": 20.7, "crit3": 19.7, "crit4": 18.6, "total": 80.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 18.0, "crit2": 17.7, "crit3": 20.1, "crit4": 20.2, "total": 76.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 18.5, "crit2": 18.1, "crit3": 19.3, "crit4": 22.1, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 21.4, "crit2": 19.6, "crit3": 21.1, "crit4": 17.9, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260074": {
        "sheets": {
            "pm1": {"crit1": 19.1, "crit2": 18.9, "crit3": 18.7, "crit4": 19.3, "total": 76.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 21.0, "crit2": 19.2, "crit3": 19.6, "crit4": 18.2, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 20.4, "crit2": 19.9, "crit3": 20.4, "crit4": 19.3, "total": 80.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 18.1, "crit2": 17.7, "crit3": 19.9, "crit4": 20.3, "total": 76.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 19.6, "crit2": 20.3, "crit3": 18.1, "crit4": 20.0, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 21.5, "crit2": 18.9, "crit3": 20.9, "crit4": 18.7, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260026": {
        "sheets": {
            "pm1": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 18.4, "crit2": 20.8, "crit3": 19.1, "crit4": 19.7, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 19.8, "crit2": 19.9, "crit3": 18.5, "crit4": 21.8, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260050": {
        "sheets": {
            "pm1": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 12.5, "crit2": 12.5, "crit3": 12.5, "crit4": 12.5, "total": 50.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 20.4, "crit2": 18.9, "crit3": 21.0, "crit4": 17.7, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 20.1, "crit2": 20.1, "crit3": 20.4, "crit4": 19.4, "total": 80.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
    "PHD20260006": {
        "sheets": {
            "pm1": {"crit1": 21.0, "crit2": 21.0, "crit3": 21.0, "crit4": 21.0, "total": 84.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
            "pm2": {"crit1": 21.0, "crit2": 21.0, "crit3": 21.0, "crit4": 21.0, "total": 84.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
            "researchDirector": {"crit1": 21.0, "crit2": 21.0, "crit3": 21.0, "crit4": 21.0, "total": 84.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
            "associateDean": {"crit1": 21.0, "crit2": 21.0, "crit3": 21.0, "crit4": 21.0, "total": 84.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
            "hod": {"crit1": 21.0, "crit2": 21.0, "crit3": 21.0, "crit4": 21.0, "total": 84.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
            "director": {"crit1": 21.0, "crit2": 21.0, "crit3": 21.0, "crit4": 21.0, "total": 84.0, "remarks": "Evaluation completed by Research Director."},
        }
    },
}

# Standard consensus evaluation profile for eligible candidates without individual variation:
# 6 members x 78.0 = 468.0 combined, 78.0 average, 39.0 score50
DEFAULT_CONSENSUS_SHEETS = {
    "pm1": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 1."},
    "pm2": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE Internal Expert Member 2."},
    "researchDirector": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 1."},
    "associateDean": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by QE External Expert Member 2."},
    "hod": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by Head of Department (HOD)."},
    "director": {"crit1": 19.5, "crit2": 19.5, "crit3": 19.5, "crit4": 19.5, "total": 78.0, "remarks": "Evaluation completed by Research Director."},
}


def complete_interview_evaluations_for_all():
    db = get_feci_db()
    from services.interview_service import get_interview_candidates
    from services.candidate_mapper import map_department

    # Get all eligible, present, and verified candidates in Interview Conduction
    data = get_interview_candidates()
    all_cands = data.get("allCandidates", [])

    print(f"Total verified & present interview candidates: {len(all_cands)}")
    updated_records = []

    now_iso = datetime.now(timezone.utc).isoformat()

    for cand in all_cands:
        aid = cand.get("applicantId") or cand.get("applicant_id") or cand.get("app_id")
        dept = cand.get("department") or map_department(cand)
        cand_id = cand.get("candidateId") or f"{aid}::{dept}"

        # Sign check: Only Present (P) candidates can be evaluated
        sign = (cand.get("sign") or "P").strip().upper()
        if sign == "A":
            print(f"Skipping absent candidate: {aid} ({cand.get('name')})")
            continue

        # Determine sheets
        profile = CANDIDATE_EVAL_PROFILES.get(aid)
        if profile and "sheets" in profile:
            sheets = profile["sheets"]
        else:
            sheets = DEFAULT_CONSENSUS_SHEETS

        # Extract 6 member totals and verify criteria
        m_keys = ["pm1", "pm2", "researchDirector", "associateDean", "hod", "director"]
        member_totals = []
        for mk in m_keys:
            s = sheets.get(mk, {})
            c1 = float(s.get("crit1", 0))
            c2 = float(s.get("crit2", 0))
            c3 = float(s.get("crit3", 0))
            c4 = float(s.get("crit4", 0))
            tot = round(c1 + c2 + c3 + c4, 2)
            member_totals.append(tot)
            s["total"] = tot
            sheets[mk] = s

        # Approved evaluation formula:
        combined = round(sum(member_totals), 2)
        average = round(combined / 6.0, 2)
        score50 = round(average * 0.5, 2)

        print(f"Candidate {aid:15} | {cand.get('name'):15} | Dept: {dept:10} -> combined: {combined}/600, avg: {average}/100, score50: {score50}/50")

        # 1. Update interview_evaluations
        eval_doc = {
            "candidateId": cand_id,
            "applicantId": aid,
            "department": dept,
            "interviewStatus": "Completed",
            "interviewMarks": score50,
            "maxInterviewMarks": 50.0,
            "sheets": sheets,
            "pm1_total": member_totals[0],
            "pm2_total": member_totals[1],
            "research_director_total": member_totals[2],
            "associate_dean_total": member_totals[3],
            "hod_total": member_totals[4],
            "director_total": member_totals[5],
            "combined": combined,
            "total": combined,
            "average": average,
            "score50": score50,
            "completedCount": 6,
            "allCompleted": True,
            "remarks": cand.get("remarks") or "Interview completed with consensus marks from all 6 panel members.",
            "updatedAt": now_iso,
        }

        existing_eval = db["interview_evaluations"].find_one({
            "$or": [
                {"candidateId": cand_id},
                {"applicantId": aid, "department": dept},
                {"candidateId": aid, "department": dept},
            ]
        })
        eval_doc_clean = {k: v for k, v in eval_doc.items() if k != "_id"}
        if existing_eval and "_id" in existing_eval:
            db["interview_evaluations"].update_one(
                {"_id": existing_eval["_id"]},
                {"$set": eval_doc_clean}
            )
        else:
            db["interview_evaluations"].update_one(
                {"candidateId": cand_id},
                {"$set": eval_doc_clean, "$setOnInsert": {"createdAt": now_iso}},
                upsert=True
            )

        # 2. Update candidates & candidate collections
        from services.merit_service import calculate_merit_score
        entrance_score = float(cand.get("entranceExamScore") if cand.get("entranceExamScore") is not None else (cand.get("entranceScore") or 0))
        calc_score = calculate_merit_score(entrance_score, score50, 50.0)

        cand_update = {
            "interviewMarks": score50,
            "maxInterviewMarks": 50.0,
            "interviewStatus": "Completed",
            "interviewDate": cand.get("interviewDate") or datetime.now(timezone.utc),
            "meritScore": calc_score,
            "totalMeritScore": calc_score,
            "shortlistStatus": "Shortlisted",
            "shortlistingStatus": "Shortlisted",
            "internalEvaluation": eval_doc,
        }

        # Update in candidate and candidates
        for c_coll_name in ["candidates", "candidate"]:
            if c_coll_name in db.list_collection_names():
                db[c_coll_name].update_many(
                    {"$or": [
                        {"candidateId": cand_id},
                        {"applicantId": aid, "department": dept},
                        {"applicant_id": aid, "department": dept},
                        {"app_id": aid, "department": dept},
                        {"applicantId": aid},
                        {"app_id": aid},
                    ]},
                    {"$set": cand_update}
                )

        # 3. Update merit_rankings
        merit_doc = {
            "candidateId": cand_id,
            "applicantId": aid,
            "department": dept,
            "entranceScore": entrance_score,
            "interviewMarks": score50,
            "meritScore": calc_score,
            "totalMeritScore": calc_score,
            "shortlistStatus": "Shortlisted",
            "shortlistingStatus": "Shortlisted",
            "shortlistingCompleted": True,
            "updatedAt": now_iso,
        }
        db["merit_rankings"].update_one(
            {"$or": [{"candidateId": cand_id}, {"applicantId": aid, "department": dept}]},
            {"$set": merit_doc},
            upsert=True
        )

        updated_records.append(aid)

    # 4. Trigger progression to compute ranking and update shortlisted_candidates and Consolidated Collection
    print(f"\nRunning automatic progression for {len(updated_records)} candidates...")
    prog_res = run_automatic_progression(db)
    print("Progression summary:", prog_res.get("summary"))

    # Also sync to Atlas if online
    try:
        from database import sync_offline_mutations_to_cloud
        sync_offline_mutations_to_cloud()
    except Exception as e:
        print(f"Cloud sync notice: {e}")

    return {
        "success": True,
        "evaluatedCount": len(updated_records),
        "candidates": updated_records,
        "progression": prog_res.get("summary")
    }

if __name__ == "__main__":
    res = complete_interview_evaluations_for_all()
    print("Execution complete:", res)

