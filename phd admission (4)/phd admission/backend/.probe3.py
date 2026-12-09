import re
out=[]
# schema
sch=open('app/models/schemas.py',encoding='utf-8').read()
m=re.search(r'class ScrutinyDecisionRequest.*?(?=\nclass |\Z)', sch, re.DOTALL)
out.append('===== ScrutinyDecisionRequest =====')
out.append(m.group(0) if m else 'NOT FOUND')
# frontend references
import os
for root,_,files in os.walk('../frontend'):
    for fn in files:
        if fn.endswith('.js') or fn.endswith('.html'):
            p=os.path.join(root,fn)
            c=open(p,encoding='utf-8',errors='ignore').read()
            for kw in ['scrutiny/decision','decision:','ELIGIBLE','INELIGIBLE','APPROVED','REJECTED','entrance-exam','entrance_exam']:
                for i,ln in enumerate(c.split('\n'),1):
                    if kw in ln:
                        out.append(f'{fn}:{i}: {ln.strip()[:140]}')
open('../.schema_fe.txt','w',encoding='utf-8').write('\n'.join(out))
print('ok', len(out))


