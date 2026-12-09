import re, io, py_compile

def read(p): return open(p, encoding='utf-8').read()
def write(p,s): open(p,'w',encoding='utf-8').write(s)

log = []

# ---------- 0. compile-check all app files ----------
import glob
bad=[]
for f in glob.glob('app/**/*.py', recursive=True):
    try: py_compile.compile(f, doraise=True)
    except Exception as e: bad.append((f,str(e)))
log.append("PRE-COMPILE: "+("OK" if not bad else str(bad)))

# ---------- applications.py: save_scrutiny_decision ----------
f1='app/routes/applications.py'
s1=read(f1)

pat = re.compile(
    r'if decision\.decision not in \[[^\]]*\]:\s*\n'
    r'([ \t]*)raise HTTPException\(status_code=400,\s*detail="Invalid decision"\)'
)
repl_indent_tpl = (
    'if decision.decision not in ["APPROVED", "REJECTED", "PENDING"]:\n'
    '{i}raise HTTPException(status_code=400, detail="Invalid decision")\n'
    '{i}\n'
    '{i}if decision.decision == "APPROVED" and not app_doc.get("rule_eligible"):\n'
    '{i}    raise HTTPException(status_code=400, detail="Cannot APPROVE: the system did not evaluate this application as eligible for the department")'
)
if 'Cannot APPROVE' in s1 and '["APPROVED", "REJECTED", "PENDING"]' in s1:
    log.append('applications.py: save_scrutiny_decision already NEW model')
else:
    m=pat.search(s1)
    if m:
        repl = repl_indent_tpl.format(i=m.group(1))
        s1 = s1[:m.start()] + repl + s1[m.end():]
        log.append('applications.py: save_scrutiny_decision transitioned (vocab+approval-block)')
    else:
        log.append('applications.py: WARN validation block not found (manual check needed)')

write(f1, s1)

# ---------- payments.py: deactivate entrance-exam payment ----------
f2='app/routes/payments.py'
s2=read(f2)
ENTRANCE_MSG='Entrance examination payment is not required; the department application processing fee already covers it.'
if ENTRANCE_MSG in s2:
    log.append('payments.py: entrance payment already deactivated')
else:
    m2=re.search(r'(async def [A-Za-z_]*entrance[A-Za-z_]*\([^)]*\)[^\n]*:\s*\n)', s2, re.IGNORECASE)
    if m2:
        ins=m2.end()
        rest=s2[ins:ins+500]
        dm=re.match(r'[ \t]*("""(?:.|\n)*?"""|\'\'\'(?:.|\n)*?\'\'\')[ \t]*\n', rest)
        if dm: ins+=dm.end()
        s2=s2[:ins]+'    raise HTTPException(status_code=400, detail="'+ENTRANCE_MSG+'")\n'+s2[ins:]
        log.append('payments.py: entrance payment deactivated')
    else:
        log.append('payments.py: WARN entrance function not found')
write(f2, s2)

# ---------- post-compile ----------
bad2=[]
for f in ['app/routes/applications.py','app/routes/payments.py']:
    try: py_compile.compile(f, doraise=True)
    except Exception as e: bad2.append((f,str(e)))
log.append("POST-COMPILE: "+("OK" if not bad2 else str(bad2)))

# ---------- dump save_scrutiny_decision for verification ----------
s1b=read(f1)
mm=re.search(r'async def save_scrutiny_decision\(.*?(?=\nasync def |\ndef |\n@router)', s1b, re.DOTALL)
if mm: log.append('---- save_scrutiny_decision (patched) ----\n'+mm.group(0))

# ---------- remaining old-model anchors ----------
for name,txt in [('applications.py',s1b)]:
    for pat2 in ['"scrutiny_status": "ELIGIBLE"','scrutiny_status.*ELIGIBLE','"ELIGIBLE", "INELIGIBLE"']:
        c=len(re.findall(pat2,txt))
        log.append(f'{name}: remaining "{pat2}" count={c}')

print('\n'.join(log))
