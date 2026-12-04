"""Derive a candidate straight prop axis from two manually selected boxes.

This is a single-image diagnostic. It retains the case-specific prop shape and
hand foreground mask from the provided base spec.
"""

import argparse
import json
import subprocess
import sys
from math import cos, radians, sin
from pathlib import Path


ROOT = Path(__file__).parent
parser = argparse.ArgumentParser()
parser.add_argument("boxes", type=Path, help="JSON with source, blade_box, guard_box, base_spec, output")
args = parser.parse_args()
config_path = args.boxes.resolve()
config = json.loads(config_path.read_text(encoding="utf-8"))
source = (config_path.parent / config["source"]).resolve()
detector = ROOT / "detect-linear-prop-axis.py"


def detect(box):
    result = subprocess.run(
        [sys.executable, str(detector), str(source), "--box", *(str(n) for n in box)],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(result.stdout)


blade_box = config["blade_box"]
guard_box = config["guard_box"]
blade = detect(blade_box)
guard = detect(guard_box)
blade_angle = radians(blade["angle_deg_from_right"])
guard_angle = radians(guard["angle_deg_from_right"])
blade_u = (cos(blade_angle), sin(blade_angle))
guard_u = (cos(guard_angle), sin(guard_angle))
blade_center = ((blade_box[0] + blade_box[2]) / 2, (blade_box[1] + blade_box[3]) / 2)
guard_center = ((guard_box[0] + guard_box[2]) / 2, (guard_box[1] + guard_box[3]) / 2)
dx = guard_center[0] - blade_center[0]
dy = guard_center[1] - blade_center[1]
determinant = blade_u[0] * guard_u[1] - blade_u[1] * guard_u[0]
if abs(determinant) < 0.2:
    raise ValueError("Blade and guard axes do not have a stable intersection.")
along_blade = (dx * guard_u[1] - dy * guard_u[0]) / determinant
anchor = (blade_center[0] + along_blade * blade_u[0], blade_center[1] + along_blade * blade_u[1])
if not (guard_box[0] <= anchor[0] <= guard_box[2] and guard_box[1] <= anchor[1] <= guard_box[3]):
    raise ValueError(f"Intersection {anchor} falls outside the selected guard box.")
if blade_u[1] <= 0.05:
    raise ValueError("The selected blade is not sufficiently downward for this diagnostic endpoint rule.")
tip_y = blade_box[3]
tip_x = anchor[0] + (tip_y - anchor[1]) * blade_u[0] / blade_u[1]
if not blade_box[0] <= tip_x <= blade_box[2]:
    raise ValueError("Projected tip falls outside the selected blade box.")

base_path = (config_path.parent / config["base_spec"]).resolve()
spec = json.loads(base_path.read_text(encoding="utf-8"))
spec["axis"] = {
    "guard": [round(anchor[0], 2), round(anchor[1], 2)],
    "tip": [round(tip_x, 2), tip_y],
}
spec["output"] = config["output"]
spec_path = (config_path.parent / config["output_spec"]).resolve()
spec_path.write_text(json.dumps(spec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
print(json.dumps({"blade_angle": blade["angle_deg_from_right"], "guard_angle": guard["angle_deg_from_right"], "derived_axis": spec["axis"], "spec": spec_path.name}, ensure_ascii=False))
