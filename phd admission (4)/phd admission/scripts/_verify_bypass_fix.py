"""Verify all rule_eligible bypass fixes."""
import re

APP_PY = r"D:\phd admission\backend\app\routes\applications.py"

with open(APP_PY, "r", encoding="utf-8") as f:
    py = f.read()

# Find all remaining rule_eligible bypass patterns
bypass_patterns = re.findall(r'== "ELIGIBLE"\) or \(.*rule_eligible.*== True\)', py)
print(f"Remaining rule_eligible bypass patterns: {len(bypass_patterns)}")
for p in bypass_patterns:
    print(f"  {p.strip()[:100]}")

# Verify the payment endpoint check
pay_idx = py.find("def process_mock_payment")
if pay_idx > 0:
    section = py[pay_idx:pay_idx+2000]
    has_bypass = "rule_eligible" in section and "or" in section
    print(f"\nPayment endpoint has rule_eligible bypass: {has_bypass}")

# Verify the department-incharge-decision check
dic_idx = py.find("def save_department_incharge_decision")
if dic_idx > 0:
    section = py[dic_idx:dic_idx+2000]
    has_bypass = "rule_eligible" in section and "or" in section
    print(f"Department-incharge-decision has rule_eligible bypass: {has_bypass}")

# Verify the final-approval check
fa_idx = py.find("def save_final_approval")
if fa_idx > 0:
    section = py[fa_idx:fa_idx+2000]
    has_bypass = "rule_eligible" in section and "or" in section
    print(f"Final-approval has rule_eligible bypass: {has_bypass}")

# Verify braces
print(f"\nBraces balanced: {py.count('{') == py.count('}')}")
print(f"Open: {py.count('{')}, Close: {py.count('}')}")