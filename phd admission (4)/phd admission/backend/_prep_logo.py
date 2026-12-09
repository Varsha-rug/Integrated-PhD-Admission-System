import os
from PIL import Image

src = os.path.join(os.path.dirname(__file__), "..", "frontend", "assets", "logo.png")
dest = os.path.join(os.path.dirname(__file__), "..", "frontend", "assets", "ptu-logo.png")
im = Image.open(src).convert("RGBA")
pixels = list(im.getdata())
cleaned = []
for r, g, b, a in pixels:
    if r < 18 and g < 18 and b < 18:
        cleaned.append((0, 0, 0, 0))
    else:
        cleaned.append((r, g, b, a))
im.putdata(cleaned)
im.save(dest, "PNG")
print("saved", dest, im.size, os.path.getsize(dest))
