import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  extractCanonicalYaml,
  extractTemplateSchema,
  migratePoseMpd,
  parseYamlText,
  serializeYaml,
  validatePoseMpd,
} from "./validate-pose-mpd.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const templateText = readFileSync(join(here, "pose-mpd-authoring-template.md"), "utf8");
const promptText = readFileSync(join(here, "pose-mpd-generation-prompt.md"), "utf8");

function collectObjectKeyPaths(value, path = [], output = []) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return output;
  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    output.push(childPath.join("."));
    collectObjectKeyPaths(child, childPath, output);
  }
  return output;
}

test("Authoring Template과 실행 Prompt의 Pose MPD 필드 구조가 같다", () => {
  const schema = extractTemplateSchema(templateText);
  const promptMpd = parseYamlText(extractCanonicalYaml(promptText));

  assert.deepEqual(collectObjectKeyPaths(promptMpd), collectObjectKeyPaths(schema.root));
  assert.deepEqual(validatePoseMpd(promptMpd, schema).errors, []);
});

test("0.4 Pose MPD는 Pose frame과 임의 관절 구조를 검사한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.id = "pose-neutral-front-01";
  source.name = "neutral front";
  source.references = [
    {
      image_number: 1,
      id: "pose-ref-01",
      path: "references/pose.png",
      sha256: null,
      role: "pose_visual_source",
      copy_scope: ["pose_silhouette", "joint_layout", "orientation", "weight", "contact"],
      ignore_scope: ["character_identity", "hairstyle", "costume", "body_proportion", "expression", "style", "background"],
    },
  ];
  source.pose.frame.source_reference_id = "pose-ref-01";
  source.pose.landmarks = [
    { id: "pelvis_center", anatomical_side: "center", position: { x: 0.5, y: 0.5 }, visibility: "observed" },
    { id: "left_upper_wing_tip", anatomical_side: "left", position: { x: 0.1, y: 0.3 }, visibility: "observed" },
  ];
  source.pose.connections = [
    { id: "left_upper_wing", from_landmark_id: "pelvis_center", to_landmark_id: "left_upper_wing_tip" },
  ];
  source.pose.ground_contacts = [
    { subject_id: "left_foot", contact_landmark_ids: [], contact_type: "full_sole", bears_weight: true, weight_share: 1 },
  ];

  const result = validatePoseMpd(source, schema);
  assert.deepEqual(result.errors, []);
});

test("0.4 Pose MPD는 구도 안의 Pose 대상과 화면 좌표를 검사한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.composition.canvas = { aspect_ratio: { width: 2, height: 3 }, orientation: "portrait" };
  source.composition.pose_subject_id = "subject_01";
  source.composition.subjects = [{
    id: "subject_01",
    role: "primary",
    bbox: { x: 0.25, y: 0.08, width: 0.5, height: 0.84 },
    center: { x: 0.5, y: 0.5 },
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    facing_direction: "forward",
    lead_room: null,
    headroom: 0.08,
    footroom: 0.08,
    overlap_order: 1,
  }];

  assert.deepEqual(validatePoseMpd(source, schema).errors, []);

  source.composition.pose_subject_id = "missing";
  source.composition.subjects[0].bbox.x = 0.8;
  source.composition.subjects[0].bbox.width = 0.4;
  const codes = validatePoseMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("unknown_pose_subject"));
  assert.ok(codes.includes("composition_bbox_out_of_bounds"));
});

test("Reference 번호, 좌표 범위, 연결 대상과 깊이 순환을 거부한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.references = [
    { image_number: 2, id: "ref-a", path: null, sha256: null, role: "pose_visual_source", copy_scope: [], ignore_scope: [] },
    { image_number: 2, id: "ref-b", path: null, sha256: null, role: "pose_visual_source", copy_scope: [], ignore_scope: [] },
  ];
  source.pose.frame.source_reference_id = "missing-ref";
  source.pose.frame.crop_box_normalized = { x: 0.8, y: 0, width: 0.4, height: 1 };
  source.pose.landmarks = [
    { id: "a", anatomical_side: "center", position: { x: 1.2, y: 0.5 }, visibility: "observed" },
  ];
  source.pose.connections = [
    { id: "segment-a", from_landmark_id: "a", to_landmark_id: "missing" },
  ];
  source.pose.depth_relations = [
    { nearer_subject_id: "segment-a", farther_subject_id: "segment-b" },
    { nearer_subject_id: "segment-b", farther_subject_id: "segment-a" },
  ];

  const codes = validatePoseMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("duplicate_image_number"));
  assert.ok(codes.includes("non_contiguous_image_numbers"));
  assert.ok(codes.includes("unknown_reference"));
  assert.ok(codes.includes("crop_out_of_bounds"));
  assert.ok(codes.includes("coordinate_out_of_bounds"));
  assert.ok(codes.includes("unknown_landmark"));
  assert.ok(codes.includes("depth_cycle"));
});

test("가려진 관절에 좌표를 만들거나 관찰 관절의 좌표를 비우면 거부한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.pose.landmarks = [
    { id: "left_knee", anatomical_side: "left", position: { x: 0.4, y: 0.7 }, visibility: "occluded" },
    { id: "right_knee", anatomical_side: "right", position: { x: null, y: null }, visibility: "observed" },
  ];

  const codes = validatePoseMpd(source, schema).errors.map((item) => item.code);
  assert.equal(codes.filter((code) => code === "visibility_coordinate_conflict").length, 2);
});

test("접지 하중 비율을 모두 적었으면 합계가 1이어야 한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.pose.ground_contacts = [
    { subject_id: "left_foot", contact_landmark_ids: [], contact_type: "full_sole", bears_weight: true, weight_share: 0.7 },
    { subject_id: "right_foot", contact_landmark_ids: [], contact_type: "full_sole", bears_weight: true, weight_share: 0.4 },
  ];

  const codes = validatePoseMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("weight_share_sum"));
});

test("배열 항목의 빠진 필드를 현재 Template 기본값으로 복구한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.references = [{ id: "ref-01" }];
  source.pose.landmarks = [{ id: "left_knee" }];

  const { document, report } = migratePoseMpd(source, schema);
  assert.equal(document.references[0].image_number, null);
  assert.deepEqual(document.references[0].copy_scope, []);
  assert.equal(document.pose.landmarks[0].anatomical_side, null);
  assert.deepEqual(document.pose.landmarks[0].position, { x: null, y: null });
  assert.ok(report.added_paths.includes("references[0].image_number"));
  assert.ok(report.added_paths.includes("pose.landmarks[0].position"));
});

test("Pose 전용 열거값을 벗어나면 거부한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.pose.frame.coordinate_space = "output_frame";
  source.pose.landmarks = [
    { id: "left_knee", anatomical_side: "screen_left", position: { x: 0.4, y: 0.7 }, visibility: "guessed" },
  ];
  source.pose.ground_contacts = [
    { subject_id: "left_foot", contact_landmark_ids: [], contact_type: "maybe", bears_weight: "yes", weight_share: null },
  ];
  source.pose.orientations = [{ subject_id: "left_hand", facing: "diagonal" }];

  const codes = validatePoseMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("invalid_coordinate_space"));
  assert.ok(codes.includes("invalid_anatomical_side"));
  assert.ok(codes.includes("invalid_visibility"));
  assert.ok(codes.includes("invalid_contact_type"));
  assert.ok(codes.includes("invalid_bears_weight"));
  assert.ok(codes.includes("invalid_orientation"));
});

test("0.2의 고정 관절 구조를 0.4 목록·구도 구조로 옮기고 운영 필드를 제거한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = parseYamlText(`
format: assetprompter_mpd
schema_version: "0.2"
id: pose-neutral-front-01
type: pose
version: 1
name: neutral front
review: {status: draft, reviewed_by: null, reviewed_at: null}
references:
  - id: pose-ref-01
    path: references/pose.png
    sha256: null
    role: pose_visual_source
    copy_scope: [pose_silhouette]
    ignore_scope: [character_identity]
ri_binding: {cardinality: one, selected_ri_id: null}
authority_scope: {authoritative: [joint_layout], non_authoritative: [character_identity]}
pose:
  view: {camera_direction: front, camera_height: eye_level, projection: orthographic_like}
  center_of_mass_normalized: {x: 0.5, y: 0.5}
  weight_bearing: bilateral
  ground_contacts:
    - {subject: left_foot, contact: full_sole, bearing_weight: true}
  landmarks_normalized:
    left_shoulder: {x: 0.4, y: 0.2}
    left_elbow: {x: 0.35, y: 0.4}
    right_shoulder: {x: 0.6, y: 0.2}
  z_order: [left_arm, torso, right_arm]
  hand_orientation: {left: inward, right: inward}
  foot_orientation: {left: forward, right: forward}
compatibility: {incompatible_conditions: []}
hard_constraints: []
unknowns: []
notes: []
`);

  const { document, report } = migratePoseMpd(source, schema);
  assert.equal(document.schema_version, "0.4");
  assert.equal(document.references[0].image_number, 1);
  assert.equal(document.pose.frame.coordinate_space, "pose_frame");
  assert.equal(document.pose.frame.source_reference_id, "pose-ref-01");
  assert.deepEqual(document.pose.frame.crop_box_normalized, { x: 0, y: 0, width: 1, height: 1 });
  assert.deepEqual(document.pose.landmarks.map((item) => item.id), ["left_shoulder", "left_elbow", "right_shoulder"]);
  assert.deepEqual(document.pose.connections, [
    { id: "left_upper_arm", from_landmark_id: "left_shoulder", to_landmark_id: "left_elbow" },
  ]);
  assert.deepEqual(document.pose.depth_relations, [
    { nearer_subject_id: "left_arm", farther_subject_id: "torso" },
    { nearer_subject_id: "torso", farther_subject_id: "right_arm" },
  ]);
  assert.deepEqual(document.pose.orientations, [
    { subject_id: "left_hand", facing: "inward" },
    { subject_id: "right_hand", facing: "inward" },
    { subject_id: "left_foot", facing: "forward" },
    { subject_id: "right_foot", facing: "forward" },
  ]);
  assert.equal("review" in document, false);
  assert.equal("ri_binding" in document, false);
  assert.equal("authority_scope" in document, false);
  assert.equal("hard_constraints" in document, false);
  assert.equal("notes" in document, false);
  assert.ok(document.unknowns.some((item) => item.paths.includes("composition")));
  assert.ok(report.removed_paths.includes("review"));
  assert.deepEqual(validatePoseMpd(document, schema).errors, []);
});

test("마이그레이션 결과를 YAML로 다시 읽어도 같은 데이터가 나온다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.id = "pose-01";
  source.name = "pose";
  const { document } = migratePoseMpd(source, schema);

  assert.deepEqual(parseYamlText(serializeYaml(document)), document);
});
