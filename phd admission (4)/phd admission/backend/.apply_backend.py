import re, sys

def load(p):
    return open(p, encoding='utf-8').read()

def save(p, s):
    open(p, 'w', encoding='utf-8', newline='').write(s)

log = []

# 1) payments.py gate: <var>.get("scrutiny_status") == "ELIGIBLE"  ->  <var>.get("rule_eligible") == True
p = 'app/routes/payments.py'
s = load(p)
s2, n = re.subn(
    r'(\w+)\.get\("scrutiny_status"\)\s*==\s*"ELIGIBLE"',
    lambda m: m.group(1) + '.get("rule_eligible") == True',
    s)
log.append('payments_gate subn=%d' % n)
if n:
    save(p, s2)

# 2) applications.py: scrutiny decision validation tokens -> APPROVED/REJECTED/PENDING
p = 'app/routes/applications.py'
s = load(p)
b = s
s = s.replace('["ELIGIBLE", "INELIGIBLE", "PENDING REVIEW"]', '["APPROVED", "REJECTED", "PENDING"]')
s = s.replace('["ELIGIBLE","INELIGIBLE","PENDING REVIEW"]', '["APPROVED", "REJECTED", "PENDING"]')
log.append('validation_tokens changed=%s' % (s != b))
save(p, s)

# 3) dumps for surgical approval-block + entrance deactivation + test assertion
s = load('app/routes/applications.py')
i = s.find('def save_scrutiny_decision')
if i >= 0:
    open('../.dump_scrutiny.txt', 'w', encoding='utf-8').write(s[i:i + 2600])
    log.append('dumped scrutiny @%d' % i)
else:
    log.append('NO save_scrutiny_decision')

s = load('app/routes/payments.py')
j = s.find('entrance')
if j >= 0:
    open('../.dump_payentr.txt', 'w', encoding='utf-8').write(s[max(0, j - 150):j + 2000])
    log.append('dumped entrance @%d' % j)
else:
    log.append('NO entrance in payments')

try:
    t = load('tests/test_publish_workflow.py')
    k = t.find('appid1')
    if k >= 0:
        open('../.dump_testpub.txt', 'w', encoding='utf-8').write(t[max(0, k - 500):k + 800])
        log.append('dumped testpub @%d' % k)
except Exception as e:
    log.append('testpub dump err %s' % e)

open('../.patch_log.txt', 'w', encoding='utf-8').write('\n'.join(log))
print('\n'.join(log))
