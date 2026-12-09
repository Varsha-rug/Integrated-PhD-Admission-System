import re

# ============ applications.py: rewrite save_scrutiny_decision ============
pa = 'app/routes/applications.py'
s = open(pa, encoding='utf-8').read()

start_anchor = '@admin_router.post("/scrutiny/decision")'
start = s.index(start_anchor)

# find end = next top-level decorator/def after start
m = re.search(r'\n(?=(@admin_router|@router|@app|def )\b)', s[start + len(start_anchor):])
end = start + len(start_anchor) + (m.start() if m else len(s) - start - len(start_anchor))

new_func = '''@admin_router.post("/scrutiny/decision")
def save_scrutiny_decision(
    req: ScrutinyDecisionRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Saves scrutiny decision (APPROVED / REJECTED / PENDING) for a specific department application.

    The system has already computed academic eligibility (rule_eligible) using the PTU
    prospectus rules. Scrutiny only VERIFIES / APPROVES that system-generated result.
    APPROVED is blocked unless the system has determined the application is ELIGIBLE
    (rule_eligible == True).
    """
    db = get_database()
    raw_dec = req.decision.strip().upper()
    if raw_dec in ["PENDING", "PENDING REVIEW"]:
        decision = "PENDING"
    elif raw_dec in ["APPROVED", "REJECTED"]:
        decision = raw_dec
    else:
        raise HTTPException(status_code=400, detail="Decision must be APPROVED, REJECTED, or PENDING.")

    app_doc = db.applications.find_one({"application_id": req.application_id})
    if not app_doc:
        raise HTTPException(status_code=404, detail=f"Application '{req.application_id}' not found.")

    # Scrutiny may only APPROVE an application the system has already deemed ELIGIBLE.
    if decision == "APPROVED" and app_doc.get("rule_eligible") is not True:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot APPROVE: application '{req.application_id}' is not system-eligible for "
                f"'{app_doc.get('department_code') or app_doc.get('department')}'. Only system-eligible "
                f"(rule_eligible = ELIGIBLE) applications may be approved by scrutiny."
            )
        )

    now = datetime.utcnow()
    update_data = {
        "scrutiny_status": decision,
        "scrutiny_remarks": (req.remarks or "").strip(),
        "scrutinized_at": now,
        "scrutinized_by": admin_user.get("email", "admin@ptuniv.edu.in"),
        "updated_at": now
    }

    db.applications.update_one(
        {"application_id": req.application_id},
        {"$set": update_data}
    )

    return {
        "status": "success",
        "message": f"Application '{req.application_id}' marked as {decision}.",
        "application_id": req.application_id,
        "decision": decision
    }

'''

s2 = s[:start] + new_func + s[end:]
open(pa, 'w', encoding='utf-8').write(s2)
print("E3 applied: save_scrutiny_decision -> APPROVED/REJECTED/PENDING + approval-block")

# ============ payments.py: payment gate -> rule_eligible ============
pp = 'app/routes/payments.py'
sp = open(pp, encoding='utf-8').read()

# gate line + comment
sp, n1 = re.subn(
    r'    # Check application eligibility status - strictly ELIGIBLE by scrutiny\n'
    r'    is_eligible = \(app_doc\.get\("scrutiny_status"\) == "ELIGIBLE"\)',
    '    # Check SYSTEM eligibility (auto-evaluated against PTU rules) for this department\n'
    '    is_eligible = (app_doc.get("rule_eligible") is True)',
    sp)
assert n1 == 1, "gate n1=%d" % n1

# error message referencing scrutiny ELIGIBLE
sp, n2 = re.subn(
    r"Payment is allowed ONLY after this department is marked ELIGIBLE by the Scrutiny Committee\.",
    "Payment is allowed only after the system has determined this department application is ELIGIBLE.",
    sp)
assert n2 == 1, "gate n2=%d" % n2
open(pp, 'w', encoding='utf-8').write(sp)
print("E4 applied: department payment gate -> rule_eligible")

print("PASS")
