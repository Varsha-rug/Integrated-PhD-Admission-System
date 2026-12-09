# -*- coding: utf-8 -*-
# Surgical, guarded transition of scrutiny/publish + entrance-payment model.
import re, io, shutil

BACKEND = r"d:\phd admission\backend"
APP = BACKEND + r"\app\routes\applications.py"
PAY = BACKEND + r"\app\routes\payments.py"
SCH = BACKEND + r"\app\models\schemas.py"

report = []


def read(p):
    return open(p, encoding="utf-8").read()


def backup(p):
    shutil.copy(p, p + ".bak")


def syntax_ok(src, path):
    try:
        compile(src, path, "exec")
        return True
    except SyntaxError as e:
        report.append("SYNTAX FAIL %s: %s" % (path, e))
        return False


def write_if_ok(p, old, new, label):
    if new == old:
        report.append("%s: no change" % label)
        return
    if not syntax_ok(new, p):
        report.append("%s: ABORTED (syntax error, file NOT written)" % label)
        return
    backup(p)
    open(p, "w", encoding="utf-8").write(new)
    report.append("%s: APPLIED" % label)


def func_region(lines, name):
    start = None
    for i, l in enumerate(lines):
        if re.match(r'\s*def\s+' + re.escape(name) + r'\s*\(', l):
            start = i
            break
    if start is None:
        return None
    sig_end = start
    for j in range(start, len(lines)):
        sig_end = j
        if lines[j].rstrip().endswith(":"):
            break
    end = len(lines)
    for j in range(sig_end + 1, len(lines)):
        if re.match(r'(def |@router|@app|class )', lines[j]):
            end = j
            break
    return start, sig_end, end


# ---------------- 1) applications.py : save_scrutiny_decision ----------------
src = read(APP)
lines = src.splitlines(keepends=True)
region = func_region(lines, "save_scrutiny_decision")
if region is None:
    report.append("APP: save_scrutiny_decision NOT FOUND (skip)")
else:
    start, sig_end, end = region
    body = "".join(lines[start:end])
    orig = body
    nb = body
    nb = nb.replace('"PENDING REVIEW"', '"PENDING"')
    nb = nb.replace('["ELIGIBLE", "INELIGIBLE", "PENDING"]', '["APPROVED", "REJECTED", "PENDING"]')
    nb = nb.replace('"ELIGIBLE", "INELIGIBLE"', '"APPROVED", "REJECTED"')
    nb = nb.replace('"INELIGIBLE"', '"REJECTED"')
    nb = nb.replace('"ELIGIBLE"', '"APPROVED"')
    block = (
        '    if decision == "APPROVED" and not app_doc.get("rule_eligible"):\n'
        '        raise HTTPException(status_code=400, detail="Cannot approve an academically ineligible application: system eligibility is not ELIGIBLE.")\n'
    )
    if ("Cannot approve an academically ineligible" not in nb
            and re.search(r'\bdecision\b', nb) and re.search(r'\bapp_doc\b', nb)):
        m = re.search(r'^[ \t]*\S.*\.(update_one|find_one_and_update|update_many)\(', nb, re.M)
        if m:
            nb = nb[:m.start()] + block + nb[m.start():]
        else:
            report.append("APP: approval-block NOT inserted (no update call found)")
    new_src = "".join(lines[:start]) + nb + "".join(lines[end:])
    write_if_ok(APP, src, new_src, "APP save_scrutiny_decision")

# ---------------- 2) payments.py : deactivate entrance-exam payment ----------------
src = read(PAY)
lines = src.splitlines(keepends=True)
region = func_region(lines, "process_entrance_exam_payment")
if region is None:
    report.append("PAY: process_entrance_exam_payment NOT FOUND (skip)")
else:
    start, sig_end, end = region
    cur = "".join(lines[start:end])
    if "no separate fee" in cur.lower():
        report.append("PAY: entrance payment already deactivated")
    else:
        sig = "".join(lines[start:sig_end + 1])
        ind = "    "
        stub = (
            sig
            + ind + '"""Deactivated: the entrance examination has NO separate fee.\n'
            + ind + 'The department application fee (Rs.2,000 / Rs.1,000) already covers\n'
            + ind + 'application and entrance processing. No new entrance transaction is\n'
            + ind + 'ever created. Historical entrance-payment records are preserved.\n'
            + ind + '"""\n'
            + ind + 'raise HTTPException(\n'
            + ind + '    status_code=400,\n'
            + ind + '    detail="Entrance examination has no separate fee. The department application fee already covers application and entrance processing.",\n'
            + ind + ')\n\n'
        )
        new_src = "".join(lines[:start]) + stub + "".join(lines[end:])
        if "from fastapi import HTTPException" not in src and "import HTTPException" not in src:
            new_src = "from fastapi import HTTPException\n" + new_src
        write_if_ok(PAY, src, new_src, "PAY entrance deactivate")

# ---------------- 3) schemas.py : ScrutinyDecisionRequest vocabulary ----------------
src = read(SCH)
if "ScrutinyDecisionRequest" not in src:
    report.append("SCH: ScrutinyDecisionRequest NOT FOUND (skip)")
else:
    ns = src
    ns = ns.replace('"ELIGIBLE", "INELIGIBLE", "PENDING REVIEW"', '"APPROVED", "REJECTED", "PENDING"')
    ns = ns.replace('"ELIGIBLE", "INELIGIBLE"', '"APPROVED", "REJECTED"')
    ns = ns.replace('"PENDING REVIEW"', '"PENDING"')
    write_if_ok(SCH, src, ns, "SCH ScrutinyDecisionRequest")

out = BACKEND + r"\.apply_model_report.txt"
open(out, "w", encoding="utf-8").write("\n".join(report) + "\n")
print("\n".join(report))
