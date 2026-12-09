import re
import urllib.request

url = "https://ptuniv.edu.in/"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
print("len", len(html))
imgs = re.findall(r'(?:src|href)=["\']([^"\']+\.(?:png|jpg|jpeg|svg|webp|ico))', html, re.I)
print("all images:")
for i in imgs[:80]:
    print(i)
print("--- logo-like ---")
for i in imgs:
    if re.search(r"logo|emblem|ptu|brand", i, re.I):
        print(i)
