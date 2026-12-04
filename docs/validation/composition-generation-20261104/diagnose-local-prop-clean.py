"""Diagnose local cleanup of one failed prop result; coordinates are case-specific."""

from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).parent
source = Image.open(ROOT / "preview-clean-base-prop-first.png").convert("RGB")
width, height = source.size
mask = Image.new("L", source.size, 0)
draw = ImageDraw.Draw(mask)

# This traces the visible wrong sword in one diagnostic image, not a product rule.
draw.line([(210, 920), (548, 1490)], fill=255, width=56)
draw.line([(112, 950), (290, 840)], fill=255, width=24)
for x, y, radius in [(112, 950, 25), (290, 840, 25), (93, 806, 28)]:
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)

mask.save(ROOT / "diagnostic-old-prop-mask.png")
overlay = Image.blend(source, Image.new("RGB", source.size, "#d54632"), 0.45)
Image.composite(overlay, source, mask).save(ROOT / "diagnostic-old-prop-mask-overlay.png")

pixels = source.load()
masked = mask.load()
filled = source.copy()
out = filled.load()
queue = deque()
seen = bytearray(width * height)

left, top, right, bottom = mask.getbbox()
for y in range(max(1, top), min(height - 1, bottom)):
    for x in range(max(1, left), min(width - 1, right)):
        if not masked[x, y]:
            continue
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if not masked[nx, ny]:
                out[x, y] = pixels[nx, ny]
                seen[y * width + x] = 1
                queue.append((x, y))
                break

while queue:
    x, y = queue.popleft()
    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
        if nx < left or nx >= right or ny < top or ny >= bottom:
            continue
        index = ny * width + nx
        if not masked[nx, ny] or seen[index]:
            continue
        out[nx, ny] = out[x, y]
        seen[index] = 1
        queue.append((nx, ny))

# Smooth only the reconstructed region and feather its seam against known pixels.
smoothed = filled.filter(ImageFilter.GaussianBlur(5))
inner = Image.composite(smoothed, source, mask)
feathered = mask.filter(ImageFilter.GaussianBlur(2))
cleaned = Image.composite(inner, source, feathered)
cleaned.save(ROOT / "diagnostic-local-prop-cleaned.png")
