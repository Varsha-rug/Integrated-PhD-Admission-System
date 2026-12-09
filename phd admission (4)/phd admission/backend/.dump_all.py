import io, os
os.makedirs(r'd:\phd admission\_DUMP', exist_ok=True)
NL = chr(10)
targets = [
    ('applications', 'app/routes/applications.py'),
    ('payments', 'app/routes/payments.py'),
    ('receipts', 'app/routes/receipts.py'),
    ('elig', 'app/services/eligibility_service.py'),
    ('schemas', 'app/models/schemas.py'),
    ('config', 'app/config.py'),
    ('idgen', 'app/services/id_generator.py'),
    ('pdf', 'app/services/pdf_service.py'),
    ('tflow', 'tests/test_flow.py'),
    ('tpub', 'tests/test_publish_workflow.py'),
    ('te2e', 'tests/test_e2e_requirements.py'),
    ('telig', 'tests/test_eligibility.py'),
]
for name, p in targets:
    try:
        lines = io.open(p, encoding='utf-8').read().splitlines()
        out = NL.join('%d: %s' % (i + 1, l) for i, l in enumerate(lines))
        io.open(r'd:\phd admission\_DUMP\%s.txt' % name, 'w', encoding='utf-8').write(out)
        print(name, len(lines))
    except Exception as e:
        print('ERR', name, e)
print('DONE')
