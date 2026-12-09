import re

# ---------- Safe, assertion-guarded patches ----------
pa = 'app/routes/applications.py'
pp = 'app/routes/payments.py'

# EDIT 1: scrutiny decision validation -> APPROVED/REJECTED/PENDING (new model)
s = open(pa, encoding='utf-8').read()
s2, n = re.subn(r'\["ELIGIBLE",\s*"INELIGIBLE",\s*"PENDING REVIEW"\]',
               '["APPROVED", "REJECTED", "PENDING"]', s)
assert n == 1, "E1 count=%d" % n
open(pa, 'w', encoding='utf-8').write(s2)
print("E1 applied: scrutiny decision validation updated")

# EDIT 2: payment gate -> system eligibility (rule_eligible), per-department
sp = open(pp, encoding='utf-8').read()
sp2, n = re.subn(r'\.get\("scrutiny_status"\)\s*==\s*"ELIGIBLE"',
                '.get("rule_eligible") == True', sp)
assert n == 1, "E2 count=%d" % n
open(pp, 'w', encoding='utf-8').write(sp2)
print("E2 applied: payment gate now uses rule_eligible")

# ---------- Dump exact bytes for edits 3 & 4 ----------
out = []
def dump(path, start_pat, span=70):
    lines = open(path, encoding='utf-8').read().split('\n')
    start = None
    for i, l in enumerate(lines):
        if re.search(start_pat, l):
            start = i
            break
    out.append("===== %s (match: %s) =====" % (path, start_pat))
    if start is None:
        out.append("NOT FOUND")
        return
    for j in range(start, min(start + span, len(lines))):
        out.append("%d: %s" % (j + 1, lines[j]))
    out.append("")

dump(pa, r'def save_scrutiny_decision')
dump(pp, r'entrance_exam|ENTRANCE|entrance')
open(r'd:\phd admission\.gtdump.txt', 'w', encoding='utf-8').write('\n'.join(out))
print("dump written")
