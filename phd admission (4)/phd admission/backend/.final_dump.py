import io, re
def func_body(path, name):
    lines = open(path, encoding="utf-8").read().splitlines()
    start = None
    for i,l in enumerate(lines):
        if re.match(r"\s*(async\s+)?def\s+"+re.escape(name)+r"\s*\(", l):
            start = i; break
    if start is None: return "NOT FOUND def: "+name
    d = start
    while d-1>=0 and lines[d-1].strip().startswith("@"):
        d -= 1
    end = len(lines)
    for j in range(start+1, len(lines)):
        if re.match(r"(async\s+)?def\s+\w+\s*\(|class\s+\w+", lines[j]) and (len(lines[j]) - len(lines[j].lstrip()))==0:
            end = j; break
    return "".join(f"{i+1}: {lines[i]}\n" for i in range(d, end))
def class_body(path, name):
    lines = open(path, encoding="utf-8").read().splitlines()
    start=None
    for i,l in enumerate(lines):
        if re.match(r"class\s+"+re.escape(name)+r"\b", l):
            start=i; break
    if start is None: return "NOT FOUND class: "+name
    end=len(lines)
    for j in range(start+1,len(lines)):
        if re.match(r"class\s+\w+", lines[j]) and (len(lines[j])-len(lines[j].lstrip()))==0:
            end=j; break
    return "".join(f"{i+1}: {lines[i]}\n" for i in range(start,end))
parts=[]
parts.append("===== save_scrutiny_decision (applications.py) =====")
parts.append(func_body("app/routes/applications.py","save_scrutiny_decision"))
parts.append("===== ScrutinyDecisionRequest (schemas.py) =====")
parts.append(class_body("app/models/schemas.py","ScrutinyDecisionRequest"))
ps=open("app/routes/payments.py",encoding="utf-8").read()
names=sorted(set(re.findall(r"def\s+(\w*entrance\w*)\s*\(", ps, re.I)))
parts.append("===== entrance fns in payments.py: "+str(names)+" =====")
for n in names:
    parts.append(func_body("app/routes/payments.py", n))
blob="\n".join(parts)
open("../.final_dump.txt","w",encoding="utf-8").write(blob)
print("WROTE", len(blob), "chars to .final_dump.txt")
