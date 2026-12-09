"""Fix indentation of section() function."""
APP_JS = r"D:\phd admission\frontend\js\app.js"

with open(APP_JS, "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace(
    "        function section(title, content) {\n        return '<div style=\"background:#fff",
    "    function section(title, content) {\n        return '<div style=\"background:#fff"
)

with open(APP_JS, "w", encoding="utf-8") as f:
    f.write(content)

print("Indentation fixed.")