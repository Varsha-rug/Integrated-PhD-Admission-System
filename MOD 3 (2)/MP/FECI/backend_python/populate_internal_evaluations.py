from datetime import datetime
from database import get_feci_db

def populate_internal_evaluations():
    db = get_feci_db()
    updated_counts = {}

    for coll_name in ["candidate", "candidates"]:
        if coll_name not in db.list_collection_names():
            continue

        cands = list(db[coll_name].find({"interviewMarks": {"$ne": None}}))
        count = 0

        for c in cands:
            im = float(c["interviewMarks"])
            avg = round(im * 2.0, 2)
            total = round(avg * 4.0, 2)
            c_val = round(avg / 4.0, 2)
            c4_val = round(avg - 3 * c_val, 2)

            assert c_val <= 25.0, f"Criterion {c_val} exceeds 25 for {c.get('name')}"
            assert c4_val <= 25.0, f"Criterion4 {c4_val} exceeds 25 for {c.get('name')}"
            assert round(3 * c_val + c4_val, 2) == avg, f"Criteria sum {3 * c_val + c4_val} != avg {avg}"
            final_calc = round((total / 4.0) * 0.5, 2)
            assert final_calc == im, f"Formula mismatch: {final_calc} != {im}"

            existing_eval = c.get("internalEvaluation") or {}
            existing_remarks = existing_eval.get("remarks") or c.get("remarks") or ""

            existing_sheets = existing_eval.get("sheets") or {}
            pm1_remarks = existing_sheets.get("pm1", {}).get("remarks", "")
            pm2_remarks = existing_sheets.get("pm2", {}).get("remarks", "")
            rd_remarks = existing_sheets.get("researchDirector", {}).get("remarks", "")
            ad_remarks = existing_sheets.get("associateDean", {}).get("remarks", "")

            eval_data = {
                "sheets": {
                    "pm1": {
                        "crit1": c_val,
                        "crit2": c_val,
                        "crit3": c_val,
                        "crit4": c4_val,
                        "total": avg,
                        "remarks": pm1_remarks,
                    },
                    "pm2": {
                        "crit1": c_val,
                        "crit2": c_val,
                        "crit3": c_val,
                        "crit4": c4_val,
                        "total": avg,
                        "remarks": pm2_remarks,
                    },
                    "researchDirector": {
                        "crit1": c_val,
                        "crit2": c_val,
                        "crit3": c_val,
                        "crit4": c4_val,
                        "total": avg,
                        "remarks": rd_remarks,
                    },
                    "associateDean": {
                        "crit1": c_val,
                        "crit2": c_val,
                        "crit3": c_val,
                        "crit4": c4_val,
                        "total": avg,
                        "remarks": ad_remarks,
                    },
                },
                "pm1": avg,
                "pm2": avg,
                "researchDirector": avg,
                "associateDean": avg,
                "total": total,
                "combined": total,
                "average": avg,
                "score50": im,
                "remarks": existing_remarks,
                "updatedAt": datetime.now().isoformat(),
            }

            db[coll_name].update_one(
                {"_id": c["_id"]},
                {"$set": {"internalEvaluation": eval_data}},
                upsert=False
            )
            count += 1

        updated_counts[coll_name] = count
        print(f"Successfully populated internalEvaluation for {count} candidates in '{coll_name}'.")

    return updated_counts

if __name__ == "__main__":
    populate_internal_evaluations()
