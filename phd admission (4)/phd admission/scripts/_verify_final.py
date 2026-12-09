"""Verify all fixes are in place."""
content = open('frontend/js/app.js', 'rb').read().decode('utf-8', 'ignore')

print('Braces balanced:', content.count('{') == content.count('}'))
print('Open:', content.count('{'), 'Close:', content.count('}'))

checks = [
    ('admin-login-dept', 'Department dropdown in HTML'),
    ('toggleAdminDeptRow', 'Department visibility function'),
    ('phd_admission_incharge', 'PhD Admission In-charge role'),
    ('forwarded_to_ad', 'Forwarding status field'),
    ('Forwarded to AD', 'Forwarding badge text'),
    ('getDicForwardedCandidates', 'DIC API call'),
    ('get_current_admin', 'Admin auth dependency'),
    ('department', 'Department extraction in JWT'),
]

for k, v in checks:
    status = 'OK' if k in content else 'MISSING'
    print('  ' + k + ': ' + status + ' (' + v + ')')