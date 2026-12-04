"""Compose one straight rigid prop from an explicit annotation spec.

The foreground mask assumes a near-white background and needs per-image review.
This is a diagnostic helper, not an application feature or automatic detector.
"""

import argparse
import json
from math import hypot
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).parent
parser = argparse.ArgumentParser()
parser.add_argument("spec", type=Path, help="JSON with input, output, axis, shape, foreground")
args = parser.parse_args()
spec_path = args.spec.resolve()
spec = json.loads(spec_path.read_text(encoding="utf-8"))
input_path = (spec_path.parent / spec["input"]).resolve()
output_path = (spec_path.parent / spec["output"]).resolve()
source = Image.open(input_path).convert("RGB")
scale = 4
width, height = source.size
canvas = source.resize((width * scale, height * scale), Image.Resampling.BICUBIC)
draw = ImageDraw.Draw(canvas)

guard = tuple(float(value) for value in spec["axis"]["guard"])
tip = tuple(float(value) for value in spec["axis"]["tip"])
axis_length = hypot(tip[0] - guard[0], tip[1] - guard[1])
if axis_length < 20:
    raise ValueError("The guard and tip must define a visible longitudinal axis.")
u = ((tip[0] - guard[0]) / axis_length, (tip[1] - guard[1]) / axis_length)
v = (u[1], -u[0])
shape = spec["shape"]
half_width = float(shape["blade_half_width"])
transition = float(shape["blade_tip_transition"])
if half_width <= 0 or not (0 < transition < axis_length):
    raise ValueError("Blade width and tip transition must fit the axis.")


def point(along, across=0.0):
    return (
        round(scale * (guard[0] + u[0] * along + v[0] * across)),
        round(scale * (guard[1] + u[1] * along + v[1] * across)),
    )


def polygon(points, fill, outline=None, stroke=1):
    draw.polygon([point(*p) for p in points], fill=fill)
    if outline:
        draw.line([point(*p) for p in points + [points[0]]], fill=outline, width=stroke * scale, joint="curve")


# The long body, grip and pommel share exactly one local longitudinal axis.
polygon([(0, -half_width), (0, half_width), (axis_length - transition, 15), (axis_length, 0), (axis_length - transition, -15)], "#bfc0c2", "#53565b")
polygon([(1, -6), (1, 6), (axis_length - transition + 2, 2), (axis_length, 0), (axis_length - transition + 2, -2)], "#e7e8e9")
draw.line([point(0, 0), point(axis_length, 0)], fill="#8d8f93", width=scale)
draw.line([point(shape["handle_start"], 0), point(shape["handle_end"], 0)], fill="#66676a", width=round(shape["handle_width"] * scale))
draw.line([point(shape["handle_start"], -5), point(shape["handle_end"], -5)], fill="#b6b7b9", width=8 * scale)
cx, cy = point(shape["pommel_center"], 0)
r = round(shape["pommel_radius"] * scale)
draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill="#aeb0b3", outline="#47494d", width=2 * scale)
half_cross = float(shape["crosspiece_half_length"])
cross_width = float(shape["crosspiece_half_width"])
polygon([(-cross_width + 1, -half_cross), (cross_width, -half_cross), (cross_width, half_cross), (-cross_width + 1, half_cross)], "#afb0b3", "#4d4f52", 2)
draw.line([point(-4, -half_cross + 9), point(-4, half_cross - 9)], fill="#d6d7d9", width=3 * scale)

canvas = canvas.resize((width, height), Image.Resampling.LANCZOS)

# Reuse the annotated foreground so the grip sits behind the fingers. A bright
# background is required; neither the box nor threshold is inferred here.
hand_mask = Image.new("L", source.size, 0)
mask_pixels = hand_mask.load()
source_pixels = source.load()
left, top, right, bottom = (int(value) for value in spec["foreground"]["box"])
if not (0 <= left < right <= width and 0 <= top < bottom <= height):
    raise ValueError("The foreground box must fit the source image.")
background_brightness = float(spec["foreground"]["background_brightness"])
slope = float(spec["foreground"]["slope"])
for y in range(top, bottom):
    for x in range(left, right):
        red, green, blue = source_pixels[x, y]
        brightness = (red + green + blue) / 3
        mask_pixels[x, y] = max(0, min(255, round((background_brightness - brightness) * slope)))

canvas.paste(source, (0, 0), hand_mask)
canvas.save(output_path)
print(f"axis=(guard={guard}, tip={tip}), image={width}x{height}, output={output_path.name}")
