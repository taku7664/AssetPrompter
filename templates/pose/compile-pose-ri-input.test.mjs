import assert from "node:assert/strict";
import test from "node:test";

import { compilePoseRiInput } from "./compile-pose-ri-input.mjs";

test("전체 Pose MPD에서 RI 조립에 필요한 값과 Reference 순서만 컴파일한다", () => {
  const source = {
    format: "assetprompter_mpd",
    schema_version: "0.3",
    id: "pose-01",
    type: "pose",
    version: 2,
    name: "wing pose",
    references: [
      { image_number: 2, id: "detail", path: "detail.png", sha256: "def", role: "pose_visual_source", copy_scope: [], ignore_scope: [] },
      { image_number: 1, id: "main", path: "main.png", sha256: "abc", role: "pose_visual_source", copy_scope: [], ignore_scope: [] },
    ],
    pose: {
      frame: {
        coordinate_space: "pose_frame",
        source_reference_id: "main",
        crop_box_normalized: { x: 0.1, y: 0.2, width: 0.8, height: 0.7 },
        ground_line_y: 0.95,
      },
      view: { camera_direction: "front", camera_height: "eye_level", projection: "orthographic_like" },
      center_of_mass_normalized: { x: 0.5, y: 0.5 },
      landmarks: [
        { id: "wing_tip", anatomical_side: "left", position: { x: 0.1, y: 0.3 }, visibility: "observed" },
        { id: "hidden_knee", anatomical_side: "left", position: { x: null, y: null }, visibility: "occluded" },
      ],
      connections: [],
      depth_relations: [],
      ground_contacts: [],
      orientations: [],
    },
    compatibility: { incompatible_conditions: [] },
    evidence: [{ path: "pose.landmarks[0]", state: "observed", source_reference_ids: ["main"], confidence: "high", note: "visible" }],
    unknowns: [{ paths: ["pose.landmarks[1].position"], reason: "occluded" }],
  };

  const output = compilePoseRiInput(source);
  assert.equal(output.format, "assetprompter_pose_ri_input");
  assert.equal(output.compiler_version, "0.1");
  assert.deepEqual(output.reference_ids, ["main", "detail"]);
  assert.deepEqual(output.references.map((item) => item.id), ["main", "detail"]);
  assert.equal(output.pose.landmarks.length, 1);
  assert.equal(output.pose.landmarks[0].id, "wing_tip");
  assert.equal("compatibility" in output, false);
  assert.equal("evidence" in output, false);
  assert.equal(output.output_status, "preview_only");
});

test("미확정 항목이 없으면 Preview 상태를 만들지 않는다", () => {
  const output = compilePoseRiInput({
    format: "assetprompter_mpd",
    schema_version: "0.3",
    id: "pose-01",
    type: "pose",
    version: 1,
    name: "pose",
    references: [],
    pose: { landmarks: [] },
    unknowns: [],
  });

  assert.equal("output_status" in output, false);
});

test("Pose MPD가 아니면 거부한다", () => {
  assert.throws(
    () => compilePoseRiInput({ format: "assetprompter_mpd", type: "character" }),
    /type은 pose여야 합니다/,
  );
});
