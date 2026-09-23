import assert from "node:assert/strict";
import test from "node:test";

import { compileCharacterRiInput } from "./compile-character-ri-input.mjs";

function assertNoNullOrEmpty(value, path = "$") {
  assert.notEqual(value, null, `${path}에 null이 남았습니다.`);
  if (Array.isArray(value)) {
    assert.ok(value.length > 0, `${path}에 빈 목록이 남았습니다.`);
    value.forEach((item, index) => assertNoNullOrEmpty(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    assert.ok(Object.keys(value).length > 0, `${path}에 빈 객체가 남았습니다.`);
    for (const [key, child] of Object.entries(value)) {
      assertNoNullOrEmpty(child, `${path}.${key}`);
    }
  }
}

test("전체 MPD에서 RI 생성에 필요한 값만 컴파일한다", () => {
  const source = {
    format: "assetprompter_mpd",
    schema_version: "0.10",
    id: "character-01",
    type: "character",
    version: 3,
    name: "테스트 캐릭터",
    references: [
      { id: "ref_01", path: null, observed_views: ["three_quarter"] },
      { id: null, path: null, observed_views: [] },
    ],
    identity: {
      declared_age_group: "unknown",
      body: {
        proportion_guide: {
          source_reference_ids: ["ref_01"],
          approved_shape_reference_ids: [],
          shape_standard: { reference_id: null, preset_id: null },
          measurement_contexts: [{ id: "mc_01", view: "three_quarter" }],
          head_count: { target: null, min: null, max: null },
          landmarks_normalized: {
            skull_crown: { target: 0, min: null, max: null },
            chin: { target: null, min: null, max: null },
            sole: { target: 1, min: null, max: null },
          },
          frontal_widths_in_skull_widths: {
            shoulder_breadth: { target: 1.42, min: null, max: null },
            bust_outer_width: { target: null, min: 2.75, max: 3.1 },
            waist_outer_width: { target: null, min: null, max: null },
          },
          generation_priorities: {
            extreme_regions: [
              "identity.body.proportion_guide.frontal_widths_in_skull_widths.bust_outer_width",
              "identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_outer_width",
            ],
            compensation_locks: [
              "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth",
              "identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_outer_width",
            ],
          },
          acceptance: {
            max_width_error_in_skull_widths: 0.02,
            per_measurement: [],
          },
        },
        distinct_parts: [
          {
            category: "floating_horn",
            relation_to_base: "additional",
            count: 2,
            anatomical_side: "bilateral",
            connection_to_body: "floating",
            attachment_anchors: [],
            replaces: [],
            visual_source_ids: ["ref_01"],
            observed_views: [],
          },
        ],
      },
      located_features: [],
    },
    evidence: [{ path: "identity.body.proportion_guide.head_count", confidence: "low" }],
    unknowns: [
      {
        paths: ["identity.body.proportion_guide.head_count"],
        reason: "전신이 보이지 않음",
      },
    ],
  };

  const output = compileCharacterRiInput(source);

  assert.equal(output.format, "assetprompter_character_ri_input");
  assert.equal(output.compiler_version, "0.2");
  assert.deepEqual(output.source_mpd, {
    id: "character-01",
    schema_version: "0.10",
    version: 3,
    name: "테스트 캐릭터",
  });
  assert.deepEqual(output.reference_ids, ["ref_01"]);
  assert.equal(output.output_status, "preview_only");
  assert.equal(output.identity.declared_age_group, "unknown");
  assert.equal("evidence" in output, false);
  assert.equal("unknowns" in output, false);

  const guide = output.identity.body.proportion_guide;
  assert.equal("measurement_contexts" in guide, false);
  assert.equal("acceptance" in guide, false);
  assert.equal("head_count" in guide, false);
  assert.equal("chin" in guide.landmarks_normalized, false);
  assert.deepEqual(guide.frontal_widths_in_skull_widths.bust_outer_width, {
    min: 2.75,
    max: 3.1,
  });
  assert.deepEqual(guide.generation_priorities, {
    extreme_regions: [
      "identity.body.proportion_guide.frontal_widths_in_skull_widths.bust_outer_width",
    ],
    compensation_locks: [
      "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth",
    ],
  });
  assert.deepEqual(output.panel_consistency_plan, {
    format: "assetprompter_character_panel_consistency_plan",
    version: 1,
    measurements: [
      {
        path: "identity.body.proportion_guide.landmarks_normalized.skull_crown",
        generation_value: 0,
        applicable_panels: ["front", "three_quarter", "side", "back"],
      },
      {
        path: "identity.body.proportion_guide.landmarks_normalized.sole",
        generation_value: 1,
        applicable_panels: ["front", "three_quarter", "side", "back"],
      },
      {
        path: "identity.body.proportion_guide.frontal_widths_in_skull_widths.shoulder_breadth",
        generation_value: 1.42,
        applicable_panels: ["front", "back"],
        max_panel_spread: 0.02,
      },
      {
        path: "identity.body.proportion_guide.frontal_widths_in_skull_widths.bust_outer_width",
        generation_value: 2.925,
        applicable_panels: ["front", "back"],
        max_panel_spread: 0.175,
      },
    ],
  });
  assert.equal("attachment_anchors" in output.identity.body.distinct_parts[0], false);
  assert.equal("replaces" in output.identity.body.distinct_parts[0], false);
  assertNoNullOrEmpty(output);
});

test("패널 계획은 항목별 허용 오차와 측정 종류별 적용 패널을 사용한다", () => {
  const source = {
    format: "assetprompter_mpd",
    schema_version: "0.10",
    type: "character",
    version: 1,
    references: [],
    identity: {
      body: {
        proportion_guide: {
          head_count: { min: 5.5, max: 6.5 },
          shoulder_slope_degrees: { left: { target: 12 }, right: {} },
          lateral_depths_in_skull_widths: {
            ribcage_depth: { target: 0.8 },
          },
          acceptance: {
            max_head_count_error: 0.1,
            max_depth_error_in_skull_widths: 0.06,
            max_shoulder_slope_error_degrees: 1,
            per_measurement: [
              {
                path: "identity.body.proportion_guide.head_count",
                max_absolute_error: 0.1,
              },
              {
                path: "identity.body.proportion_guide.lateral_depths_in_skull_widths.ribcage_depth",
                max_absolute_error: 0.03,
              },
            ],
          },
        },
      },
    },
    unknowns: [],
  };

  const output = compileCharacterRiInput(source);

  assert.deepEqual(output.panel_consistency_plan.measurements, [
    {
      path: "identity.body.proportion_guide.head_count",
      generation_value: 6,
      applicable_panels: ["front", "three_quarter", "side", "back"],
      max_panel_spread: 0.1,
    },
    {
      path: "identity.body.proportion_guide.shoulder_slope_degrees.left",
      generation_value: 12,
      applicable_panels: ["front", "back"],
      max_panel_spread: 1,
    },
    {
      path: "identity.body.proportion_guide.lateral_depths_in_skull_widths.ribcage_depth",
      generation_value: 0.8,
      applicable_panels: ["side"],
      max_panel_spread: 0.03,
    },
  ]);
});

test("미확정 항목이 없으면 Preview 상태를 만들지 않는다", () => {
  const source = {
    format: "assetprompter_mpd",
    schema_version: "0.10",
    id: null,
    type: "character",
    version: 1,
    name: null,
    references: [],
    identity: {
      declared_age_group: "adult",
      body: { proportion_guide: {}, distinct_parts: [] },
      located_features: [],
    },
    evidence: [],
    unknowns: [],
  };

  const output = compileCharacterRiInput(source);

  assert.equal("output_status" in output, false);
  assert.deepEqual(output.source_mpd, { schema_version: "0.10", version: 1 });
  assert.deepEqual(output.identity, { declared_age_group: "adult" });
  assertNoNullOrEmpty(output);
});

test("객체가 아닌 입력은 거부한다", () => {
  assert.throws(() => compileCharacterRiInput([]), /객체/);
  assert.throws(() => compileCharacterRiInput(null), /객체/);
});
