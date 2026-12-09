import os
import urllib.request

out_dir = os.path.join(os.path.dirname(__file__), "..", "frontend", "assets")
os.makedirs(out_dir, exist_ok=True)

urls = [
    "https://ptuniv.edu.in/old-android-icon-192x192.png",
    "https://ptuniv.edu.in/old-apple-icon-180x180.png",
    "https://ptuniv.edu.in/images/logo.png",
    "https://ptuniv.edu.in/assets/images/logo.png",
    "https://ptuniv.edu.in/static/img/logo.png",
    "https://ptuniv.edu.in/img/ptu-logo.png",
    "https://beta.ptuniv.edu.in/old-android-icon-192x192.png",
]

opener = urllib.request.build_opener()
opener.addheaders = [("User-Agent", "Mozilla/5.0")]
urllib.request.install_opener(opener)

for url in urls:
    dest = os.path.join(out_dir, os.path.basename(url).replace("old-", "candidate-"))
    try:
        urllib.request.urlretrieve(url, dest)
        print("OK", url, os.path.getsize(dest), dest)
    except Exception as e:
        print("FAIL", url, e)
