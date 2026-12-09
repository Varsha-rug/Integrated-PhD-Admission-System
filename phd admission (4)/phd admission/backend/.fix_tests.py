# Idempotent surgical test fixes. Safe to run repeatedly.
import glob, io, os

BASE = os.path.join(os.path.dirname(__file__), "tests")

def patch(path, replacements):
    s = open(path, encoding="utf-8").read()
    orig = s
    for a, b in replacements:
        s = s.replace(a, b)
    if s != orig:
        open(path, "w", encoding="utf-8").write(s)
        print("PATCHED", os.path.basename(path))
    else:
        print("no-change", os.path.basename(path))

# 1) Registration now enforces Gmail-only. Fix any @ptu.edu.in test emails.
for f in glob.glob(os.path.join(BASE, "test_*.py")):
    s = open(f, encoding="utf-8").read()
    if "@ptu.edu.in" in s:
        n = s.count("@ptu.edu.in")
        open(f, "w", encoding="utf-8").write(s.replace("@ptu.edu.in", "@gmail.com"))
        print("EMAILS FIXED", os.path.basename(f), n)
    else:
        print("emails-ok", os.path.basename(f))
