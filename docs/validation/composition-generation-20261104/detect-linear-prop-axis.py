"""Estimate the dominant straight axis inside a supplied prop box.

The box is a manual input, and the result is an orientation estimate only.
It does not identify object parts, hands, occlusion, or an edit mask.
"""

import argparse
import json
from math import atan2, cos, radians, sin
from pathlib import Path

from PIL import Image, ImageFilter


parser = argparse.ArgumentParser()
parser.add_argument("image", type=Path)
parser.add_argument("--box", nargs=4, type=int, required=True, metavar=("L", "T", "R", "B"))
args = parser.parse_args()
image = Image.open(args.image).convert("L")
left, top, right, bottom = args.box
if not (0 <= left < right <= image.width and 0 <= top < bottom <= image.height):
    raise ValueError("The prop box must fit the image.")
crop = image.crop((left, top, right, bottom))
scale = min(1.0, 500 / crop.width, 500 / crop.height)
if scale < 1:
    crop = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.Resampling.LANCZOS)
edges = crop.filter(ImageFilter.FIND_EDGES)
pixels = edges.load()
points = [
    (x, y)
    for y in range(2, crop.height - 2)
    for x in range(2, crop.width - 2)
    if pixels[x, y] >= 35
]
if len(points) < 12:
    raise ValueError("Too few visible edges in the supplied prop box.")

guess = atan2(crop.height, crop.width) * 180 / 3.141592653589793
guesses = (guess, 180 - guess)
best = None
for degree in range(180):
    distance = min(abs(degree - center) for center in guesses)
    if distance > 25:
        continue
    angle = radians(degree)
    nx, ny = -sin(angle), cos(angle)
    bins = {}
    for x, y in points:
        rho = round(x * nx + y * ny)
        bins[rho] = bins.get(rho, 0) + 1
    rho, count = max(bins.items(), key=lambda pair: pair[1])
    score = count - distance * 0.02
    if best is None or score > best[0]:
        best = (score, degree, rho, count)

_, degree, rho, count = best
print(json.dumps({
    "image": args.image.name,
    "box": [left, top, right, bottom],
    "angle_deg_from_right": degree,
    "edge_points": len(points),
    "peak_votes": count,
    "peak_rho_in_resized_box": rho,
    "box_diagonal_guess_deg": round(guess, 2),
}, ensure_ascii=False))
