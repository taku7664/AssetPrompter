"""Create contact sheets for read-only visual selection of a second source."""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps


root = Path.home() / "Downloads"
output = Path(__file__).parent
entries = []
for path in sorted(root.iterdir(), key=lambda p: p.name.lower()):
    if path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
        continue
    try:
        with Image.open(path) as image:
            if image.width < 500 or image.height < 500:
                continue
            entries.append({"name": path.name, "width": image.width, "height": image.height})
    except (OSError, ValueError):
        continue

for page, start in enumerate(range(0, len(entries), 25), 1):
    sheet = Image.new("RGB", (1250, 1450), "#f4f4f2")
    draw = ImageDraw.Draw(sheet)
    for local_index, entry in enumerate(entries[start : start + 25]):
        index = start + local_index
        x = (local_index % 5) * 250
        y = (local_index // 5) * 290
        with Image.open(root / entry["name"]) as image:
            preview = ImageOps.contain(image.convert("RGB"), (238, 260), Image.Resampling.LANCZOS)
        sheet.paste(preview, (x + (250 - preview.width) // 2, y))
        draw.text((x + 5, y + 263), f"{index:03d} {entry['name'][:20]}", fill="#202020")
    sheet.save(output / f"downloads-contact-{page:02d}.jpg", quality=85)

(output / "downloads-contact-index.json").write_text(
    json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
)
print(json.dumps({"images": len(entries), "pages": (len(entries) + 24) // 25}))
