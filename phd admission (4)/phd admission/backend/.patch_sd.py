import py_compile
f = "app/routes/applications.py"
lines = open(f, encoding="utf-8").read().split("\n")
assert lines[685].startswith("def save_scrutiny_decision"), "anchor685: "+repr(lines[685])
assert lines[684].strip() == ''@admin_router.post("/scrutiny/decision")'', "anchor684: "+repr(lines[684])
new_fn = '''@admin_router.post("/scrutiny/decision")
def save_scrutiny_decision(
    req: ScrutinyDecisionRequest,
    admin_user: dict = Depends(get_current_admin)
):
    """
    Saves scrutiny decision (APPROVED / REJECTED / PENDING) for a specific department application.

    Scrutiny VERIFIES the system-generated eligibility result; it does not compute eligibility from scratch.
    APPROVE is blocked unless the eligibility engine already determined the application is eligible
    (rule_eligible == True). Only system-eligible + scrutiny-approved applications enter the published list.
    """
    db = get_database()
    raw_dec = req.decision.strip().upper()
    if raw_dec in ["PENDING", "PENDING REVIEW"]:
        decision = "PENDING"
    elif raw_dec == "APPROVED":
        decision = "APPROVED"
    elif raw_dec == "REJECTED":
        decision = "REJECTED"
    else:
        raise HTTPException(status_code=400, detail="Decision must be APPROVED, REJECTED, or PENDING.")

    app_doc = db.applications.find_one({"application_id": req.application_id})
    if not app_doc:
        raise HTTPException(status_code=404, detail=f"Application ''{req.application_id}'' not found.")

    # Scrutiny cannot approve a system-INELIGIBLE application.
    # System eligibility is computed by the eligibility engine (rule_eligible), not decided manually by scrutiny.
    if decision == "APPROVED" and not app_doc.get("rule_eligible"):
        reason = (
            app_doc.get("eligibility_reason")
            or app_doc.get("system_eligibility_reason")
            or "does not satisfy the applicable PTU eligibility criteria"
        )
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot APPROVE ''{req.application_id}'': system eligibility is INELIGIBLE "
                f"({reason}). Scrutiny may only approve system-eligible applications."
            ),
        )

    now = datetime.utcnow()
    update_data = {
        "scrutiny_status": decision,
        "scrutiny_remarks": (req.remarks or "").strip(),
        "scrutinized_at": now,
        "scrutinized_by": admin_user.get("email", "admin@ptuniv.edu.in"),
        "updated_at": now
    }

    # If application is not already paid/submitted, sync general status to decision
    if app_doc.get("status") not in ["PAID", "SUBMITTED"]:
        update_data["status"] = decision

    db.applications.update_one(
        {"application_id": req.application_id},
        {"$set": update_data}
    )

    return {
        "status": "success",
        "message": f"Application ''{req.application_id}'' marked as {decision}.",
        "application_id": req.application_id,
        "decision": decision
    }'''
new_lines = lines[:684] + new_fn.split("\n") + lines[729:]
open(f, "w", encoding="utf-8").write("\n".join(new_lines))

# schema description update
sf = "app/models/schemas.py"
ssrc = open(sf, encoding="utf-8").read()
old_desc = ''description="ELIGIBLE, INELIGIBLE, or PENDING REVIEW"''
new_desc = ''description="APPROVED, REJECTED, or PENDING (scrutiny verification of system eligibility)"''
if old_desc in ssrc:
    ssrc = ssrc.replace(old_desc, new_desc)
    open(sf, "w", encoding="utf-8").write(ssrc)
    print("schema desc updated")
else:
    print("schema desc pattern NOT found (may already be updated)")

py_compile.compile(f, doraise=True)
py_compile.compile(sf, doraise=True)
print("OK patched + compiled applications.py and schemas.py")
