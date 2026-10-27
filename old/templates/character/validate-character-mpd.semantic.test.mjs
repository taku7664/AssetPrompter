import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  extractTemplateSchema,
  validateCharacterMpd,
} from "./validate-character-mpd.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const authoringPath = join(here, "character-mpd-authoring-template.md");
const schema = extractTemplateSchema(readFileSync(authoringPath, "utf8"), authoringPath);
const canonical = schema.root;

function measurement(min, max) {
  return { target: null, min, max };
}

function evidence(path, measurementContextId) {
  return {
    path,
    state: "inferred",
    source_reference_ids: ["ref_01"],
    measurement_context_id: measurementContextId,
    confidence: "low",
    note: "회귀 시험",
  };
}

test("3/4 user_target도 정면 너비나 측면 깊이의 측정 근거가 되지 않는다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  const widthPath = "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth";
  const depthPath = "identity.body.proportion_guide.lateral_depths_in_skull_widths.ribcage_depth";

  guide.measurement_contexts = [{
    id: "ctx_3q",
    source_reference_ids: ["ref_01"],
    view: "three_quarter",
    projection: "near_orthographic",
    stance: "posed",
    contour_basis: "user_target",
    occlusion: "partial",
  }];
  guide.frontal_widths_in_skull_widths.shoulder_breadth = measurement(1.0, 1.2);
  guide.lateral_depths_in_skull_widths.ribcage_depth = measurement(0.4, 0.6);
  source.evidence = [evidence(widthPath, "ctx_3q"), evidence(depthPath, "ctx_3q")];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "measurement_view_mismatch" && item.path === widthPath));
  assert.ok(errors.some((item) => item.code === "measurement_view_mismatch" && item.path === depthPath));
});

test("정면과 측면 측정 환경은 대응하는 치수만 허용한다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  const widthPath = "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth";
  const depthPath = "identity.body.proportion_guide.lateral_depths_in_skull_widths.ribcage_depth";

  guide.measurement_contexts = [
    {
      id: "ctx_front",
      source_reference_ids: ["ref_front"],
      view: "front",
      projection: "near_orthographic",
      stance: "neutral",
      contour_basis: "body_surface",
      occlusion: "none",
    },
    {
      id: "ctx_side",
      source_reference_ids: ["ref_side"],
      view: "side",
      projection: "near_orthographic",
      stance: "neutral",
      contour_basis: "body_surface",
      occlusion: "none",
    },
  ];
  guide.frontal_widths_in_skull_widths.shoulder_breadth = measurement(1.0, 1.2);
  guide.lateral_depths_in_skull_widths.ribcage_depth = measurement(0.4, 0.6);
  source.evidence = [evidence(widthPath, "ctx_front"), evidence(depthPath, "ctx_side")];

  const { errors } = validateCharacterMpd(source, schema);

  assert.equal(errors.some((item) => item.code === "measurement_view_mismatch"), false);
});

test("원근 정면과 의상 외곽은 해부학적 정면 너비의 근거가 되지 않는다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  const perspectivePath = "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth";
  const clothedPath = "identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_outer_width";

  guide.measurement_contexts = [
    {
      id: "ctx_perspective",
      source_reference_ids: ["ref_01"],
      view: "front",
      projection: "perspective",
      stance: "neutral",
      contour_basis: "body_surface",
      occlusion: "none",
    },
    {
      id: "ctx_clothed",
      source_reference_ids: ["ref_01"],
      view: "front",
      projection: "near_orthographic",
      stance: "neutral",
      contour_basis: "clothed_silhouette",
      occlusion: "partial",
    },
  ];
  guide.frontal_widths_in_skull_widths.shoulder_breadth = measurement(1.0, 1.2);
  guide.frontal_widths_in_skull_widths.waist_outer_width = measurement(0.6, 0.8);
  source.evidence = [
    evidence(perspectivePath, "ctx_perspective"),
    evidence(clothedPath, "ctx_clothed"),
  ];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "measurement_projection_mismatch" && item.path === perspectivePath));
  assert.ok(errors.some((item) => item.code === "contour_basis_mismatch" && item.path === clothedPath));
});

test("multiple 표기만으로 3/4 Reference를 정면 근거로 바꿀 수 없다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  const path = "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth";
  source.references = [{
    id: "ref_01",
    path: null,
    sha256: null,
    role: "character_visual_source",
    observed_views: ["three_quarter"],
    copy_scope: ["visible_body"],
    ignore_scope: [],
  }];
  guide.measurement_contexts = [{
    id: "ctx_multiple",
    source_reference_ids: ["ref_01"],
    view: "multiple",
    projection: "near_orthographic",
    stance: "posed",
    contour_basis: "body_surface",
    occlusion: "partial",
  }];
  guide.frontal_widths_in_skull_widths.shoulder_breadth = measurement(1.0, 1.2);
  source.evidence = [evidence(path, "ctx_multiple")];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "measurement_view_mismatch" && item.path === path));
});

test("Reference에서 얻은 측정값은 measurement_context_id를 생략할 수 없다", () => {
  const source = structuredClone(canonical);
  const path = "identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_arm_width";
  source.identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_arm_width = measurement(0.2, 0.3);
  source.evidence = [evidence(path, null)];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "measurement_context_required" && item.path === path));
});

test("값이 없는 경로는 생성 우선순위나 보상 잠금으로 만들 수 없다", () => {
  const source = structuredClone(canonical);
  const missingPath = "identity.body.proportion_guide.frontal_widths_in_skull_widths.full_hip_outer_width";
  source.identity.body.proportion_guide.generation_priorities.compensation_locks = [missingPath];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "priority_without_value" && item.path.endsWith("compensation_locks[0]")));
});

test("정규화 상수 외의 측정값은 근거 경로 없이 확정할 수 없다", () => {
  const source = structuredClone(canonical);
  const path = "identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_arm_width";
  source.identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_arm_width = measurement(0.2, 0.3);

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "measurement_evidence_missing" && item.path === path));
});

test("unmeasurable 근거와 값이 동시에 있으면 거부한다", () => {
  const source = structuredClone(canonical);
  const path = "identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_arm_width";
  source.identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_arm_width = measurement(0.2, 0.3);
  source.evidence = [{
    ...evidence(path, null),
    state: "unmeasurable",
  }];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "unmeasurable_with_value" && item.path === path));
});

test("파생 비율 범위는 원본 치수 범위의 가능한 최솟값과 최댓값이어야 한다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  guide.frontal_widths_in_skull_widths.upper_thigh_width = measurement(0.40, 0.47);
  guide.frontal_widths_in_skull_widths.calf_width = measurement(0.30, 0.35);
  guide.derived_ratios.upper_thigh_to_calf_width_ratio = measurement(1.22, 1.45);

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "derived_ratio_mismatch"));
});

test("계산된 파생 비율 범위는 통과한다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  guide.frontal_widths_in_skull_widths.upper_thigh_width = measurement(0.40, 0.47);
  guide.frontal_widths_in_skull_widths.calf_width = measurement(0.30, 0.35);
  guide.derived_ratios.upper_thigh_to_calf_width_ratio = measurement(0.40 / 0.35, 0.47 / 0.30);

  const { errors } = validateCharacterMpd(source, schema);

  assert.equal(errors.some((item) => item.code === "derived_ratio_mismatch"), false);
});

test("원본 치수가 없는 파생 비율은 이미지 추정값으로 만들 수 없다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  const path = "identity.body.proportion_guide.derived_ratios.bust_to_waist_width_ratio";
  guide.derived_ratios.bust_to_waist_width_ratio = measurement(1.55, 1.85);
  source.evidence = [evidence(path, "ctx_front")];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "derived_ratio_sources_missing" && item.path === path));
});

test("사용자가 비율 자체를 지정하면 원본 치수 없이도 허용한다", () => {
  const source = structuredClone(canonical);
  const guide = source.identity.body.proportion_guide;
  const path = "identity.body.proportion_guide.derived_ratios.bust_to_waist_width_ratio";
  guide.derived_ratios.bust_to_waist_width_ratio = measurement(1.55, 1.85);
  source.evidence = [{
    ...evidence(path, null),
    state: "user_provided",
    source_reference_ids: [],
  }];

  const { errors } = validateCharacterMpd(source, schema);

  assert.equal(errors.some((item) => item.code === "derived_ratio_sources_missing"), false);
});

test("근거 상태를 임의 문자열로 써서 사용자 제공값 검사를 우회할 수 없다", () => {
  const source = structuredClone(canonical);
  const path = "identity.body.proportion_guide.derived_ratios.bust_to_waist_width_ratio";
  source.identity.body.proportion_guide.derived_ratios.bust_to_waist_width_ratio = measurement(1.55, 1.85);
  source.evidence = [{
    ...evidence(path, null),
    state: "provided_by_user",
    source_reference_ids: [],
  }];

  const { errors } = validateCharacterMpd(source, schema);

  assert.ok(errors.some((item) => item.code === "invalid_evidence_state" && item.path === "evidence[0].state"));
  assert.ok(errors.some((item) => item.code === "derived_ratio_sources_missing" && item.path === path));
});
