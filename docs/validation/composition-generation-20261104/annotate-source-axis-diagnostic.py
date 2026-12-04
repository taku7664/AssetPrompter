"""Mark manually inferred rigid-prop geometry on one source, for diagnosis only."""

from pathlib import Path

from PIL import Image, ImageDraw


root = Path(__file__).parent
image = Image.open(root / "reference.png").convert("RGB")
image = image.resize((image.width * 4, image.height * 4), Image.Resampling.LANCZOS)
draw = ImageDraw.Draw(image, "RGBA")

# Source-space points are inferred from visible blade/guard and an occluded grip.
# They are not automatically measured, and the hidden grip position is uncertain.
grip = (26, 119)
guard = (43, 151)
tip = (115, 286)
guard_left = (16, 154)
guard_right = (60, 136)


def px(point):
    return tuple(round(value * 4) for value in point)


draw.line([px(grip), px(guard), px(tip)], fill=(0, 188, 205, 180), width=3)
draw.line([px(guard_left), px(guard_right)], fill=(235, 35, 160, 170), width=3)
for point, color in ((grip, (0, 188, 205, 230)), (guard, (245, 245, 245, 235)), (tip, (0, 188, 205, 230))):
    x, y = px(point)
    draw.ellipse((x - 6, y - 6, x + 6, y + 6), fill=color, outline=(30, 40, 45, 240), width=1)

image.save(root / "reference-axis-overlay-manual.png")
print(f"source={image.width}x{image.height}, grip={grip}, guard={guard}, tip={tip}")
