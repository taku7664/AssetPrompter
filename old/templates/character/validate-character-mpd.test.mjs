import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  extractCanonicalYaml,
  extractTemplateSchema,
  migrateCharacterMpd,
  parseYamlText,
  serializeYaml,
  validateCharacterMpd,
} from "./validate-character-mpd.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const promptPath = join(here, "character-mpd-generation-prompt.md");
const promptText = readFileSync(promptPath, "utf8");
const promptCanonical = parseYamlText(extractCanonicalYaml(promptText), promptPath);
const authoringPath = join(here, "character-mpd-authoring-template.md");
const authoringText = readFileSync(authoringPath, "utf8");
const schema = extractTemplateSchema(authoringText, authoringPath);
const canonical = schema.root;
const helperText = readFileSync(join(here, "..", "mpd-ri-helper.mjs"), "utf8");
const riPromptText = readFileSync(join(here, "character-ri-generation-prompt.md"), "utf8");
const relaxationPromptText = readFileSync(
  join(here, "character-ri-provider-relaxation-1.md"),
  "utf8",
);
const riTemplateText = readFileSync(
  join(here, "character-identity-ri-generation-template.md"),
  "utf8",
);

function collectObjectKeyPaths(value, path = [], output = []) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return output;
  }
  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    output.push(childPath.join("."));
    collectObjectKeyPaths(child, childPath, output);
  }
  return output;
}

test("Authoring Template의 표시된 Schema를 읽고 그대로 검증한다", () => {
  assert.equal(canonical.format, "assetprompter_mpd");
  assert.equal(canonical.schema_version, "0.10");
  for (const removedField of [
    "authoring",
    "review",
    "ri_binding",
    "ri_readiness",
    "authority_scope",
    "hard_constraints",
    "notes",
  ]) {
    assert.equal(removedField in canonical, false);
  }
  assert.equal("visual_source_ids" in canonical.identity, false);
  assert.equal("rendered_guide" in canonical.identity.body.proportion_guide, false);
  assert.equal("locked_dimensions" in canonical.identity.body.proportion_guide, false);
  assert.equal(
    "measurement_basis" in canonical.identity.body.proportion_guide.frontal_widths_in_skull_widths,
    false,
  );
  assert.equal(
    "structural_anatomy" in canonical.identity.body.proportion_guide.generation_priorities,
    false,
  );
  assert.ok(schema.arrayItems.has("identity.body.proportion_guide.acceptance.per_measurement"));

  const migrated = migrateCharacterMpd(canonical, schema);
  const validation = validateCharacterMpd(migrated.document, schema);

  assert.deepEqual(migrated.report.added_paths, []);
  assert.deepEqual(migrated.report.renamed_paths, []);
  assert.deepEqual(validation.errors, []);
});

test("작성 Template과 실행 Prompt의 MPD 필드 구조가 같다", () => {
  assert.deepEqual(
    collectObjectKeyPaths(canonical),
    collectObjectKeyPaths(promptCanonical),
  );
  assert.deepEqual(validateCharacterMpd(promptCanonical, schema).errors, []);
});

test("Template의 배열 항목 필드를 바꾸면 코드 수정 없이 검사와 복구에 반영한다", () => {
  const changedTemplate = authoringText.replace(
    '  reason: "{reason}"',
    '  reason: "{reason}"\n  recovery_hint: "{recovery_hint}"',
  );
  const changedSchema = extractTemplateSchema(changedTemplate, "changed authoring template");
  const source = structuredClone(canonical);
  source.unknowns = [{ paths: ["identity.declared_age_group"], reason: "자료 없음" }];

  const before = validateCharacterMpd(source, changedSchema);
  assert.ok(before.errors.some((item) => item.path === "unknowns[0].recovery_hint"));

  const { document, report } = migrateCharacterMpd(source, changedSchema);
  assert.equal(document.unknowns[0].recovery_hint, null);
  assert.ok(report.added_paths.includes("unknowns[0].recovery_hint"));
  assert.deepEqual(validateCharacterMpd(document, changedSchema).errors, []);
});

test("공용 Helper의 2번 단계가 원문을 보존하고 선택한 Template으로 MPD.yml을 만든다", () => {
  assert.match(helperText, /"MPD\.source\.yml"/);
  assert.match(
    helperText,
    /"--migrate",[\s\S]*"--output",[\s\S]*"--template",[\s\S]*workflow\.templatePath/,
  );
  assert.match(helperText, /generated\.type !== workflow\.type/);
  assert.doesNotMatch(helperText, /^choice\s/im);
});

test("공용 Helper가 경량 RI 실행 입력만 Prompt에 넣는다", () => {
  assert.match(helperText, /"MPD\.ri\.yml"/);
  assert.match(
    helperText,
    /runNodeScript\(workflow\.riCompiler, \[mpdOutput, "--output", riInput\]\)/,
  );
  assert.match(
    helperText,
    /renderAndSaveRiPrompt\(promptPath, riInputPath, outputPath\)/,
  );
  assert.match(helperText, /readFileSync\(riInputPath, "utf8"\)/);
  assert.doesNotMatch(helperText, /renderAndSaveRiPrompt\([^)]*mpdOutput/);

  const marker = "{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}";
  assert.equal(riPromptText.split(marker).length - 1, 1);
  assert.doesNotMatch(riPromptText, /여기에 Character MPD YAML 전체/);
  assert.match(riPromptText, /입력에서 생략된 체형은 확정된 캐릭터 정보가 아닙니다/);
  assert.match(riPromptText, /한 부위의 극단값을 전체 체형 유형으로 일반화하지 마세요/);
  assert.match(riPromptText, /생략된 부위는 새로운 시각적 극단으로 만들지 마세요/);
  assert.match(riPromptText, /declared_age_group이 unknown이면 RI 생성에서 adult로 해석/);
  assert.match(riPromptText, /하나의 공유 체형 리그/);
  assert.match(riPromptText, /head_count와 세로 기준점은 네 패널이 같은 생성값/);
  assert.match(riPromptText, /정면과 후면 패널은 같은 frontal_widths_in_skull_widths/);
  assert.match(riPromptText, /각 패널을 서로 독립적인 캐릭터로 만들지 마세요/);
  assert.match(riPromptText, /브리프의 허리밴드는 자연 허리선 아래/);
  assert.match(riPromptText, /자연 허리선 아래의 중간 밑위/);
  assert.match(riPromptText, /가슴 외곽을 압박해 줄이거나 패딩으로 키우지 마세요/);
  assert.match(riPromptText, /좌우 삼각 컵이나 끈으로 나뉘지 않는 연속된 앞판/);
  assert.match(riPromptText, /로우라이즈, 하이컷, 치키, 통과 끈형 옆선/);
  assert.match(riPromptText, /둔부 아래 경계선까지 덮는 후면/);
  assert.match(riPromptText, /홍채의 기본색과 눈매, 얼굴 외곽과 이목구비 배치/);
  assert.match(riPromptText, /머리 실루엣 특징을 뿔, 귀나 장식으로 임의 분류하지 마세요/);
  assert.match(riPromptText, /여러 Reference 영역이 같은 항목에서 서로 충돌하면 하나를 임의로 고르거나 섞지 마세요/);
  assert.match(riPromptText, /기준복을 제거했다고 가정해도 같은 신체 외곽이 이어져야 합니다/);
  assert.match(riPromptText, /지지·압박·보정 기능이 없는 얇고 장력이 낮은 측정복/);
  assert.match(riPromptText, /허리밴드와 다리 파임이 복부·골반·둔부·대퇴를 누르거나 파고들지 않게/);
  assert.match(relaxationPromptText, /쇼츠의 허리밴드와 밑단이 복부·골반·둔부·대퇴를 누르거나 파고들지 않게/);
  assert.match(relaxationPromptText, /기준복을 제거했다고 가정해도 같은 신체 외곽/);
  assert.match(relaxationPromptText, /지지·압박·보정 기능이 없는 얇고 장력이 낮은 소재/);
});

test("RI 0.22 Template은 기준복이 신체 외곽을 변형하지 않는지 판정한다", () => {
  assert.match(riTemplateText, /^# Character Identity RI Generation Template 0\.22$/m);
  assert.match(riTemplateText, /전체 Character MPD가 유일한 원본입니다/);
  assert.match(riTemplateText, /`evidence`, 상세 `unknowns`[\s\S]*이미지 생성기에 보내지 않습니다/);
  assert.match(riTemplateText, /`output_status: preview_only`/);
  assert.match(riTemplateText, /한 부위의 극단값을 전체 체형 유형으로 일반화하면 안 됩니다/);
  assert.match(riTemplateText, /단일 3\/4 Reference는 대응하는 3\/4 패널의 시각 비교 근거로 사용하되, 보이지 않은 측면 깊이와 후면 돌출량을 확정하지 않습니다/);
  assert.match(riTemplateText, /panel_consistency_plan/);
  assert.match(riTemplateText, /범위 폭의 절반/);
  assert.match(riTemplateText, /panel_measurements/);
  assert.match(riTemplateText, /`head_count`와 값이 있는 `landmarks_normalized`는 네 패널/);
  assert.match(riTemplateText, /정면 너비와 어깨 기울기는 정면과 후면/);
  assert.match(riTemplateText, /원본 MPD 범위 통과와 패널 간 일관성 통과는 서로 다른 판정/);
  assert.match(riTemplateText, /서로 다른 후보의 패널을 섞거나 패널별 배율을 바꿔 편차를 숨긴 결과/);
  assert.match(riTemplateText, /자연 허리선 아래에 두고 다리 부분이 대퇴로 내려오지 않는 중간 밑위/);
  assert.doesNotMatch(riTemplateText, /제공자 호환안|대체 기준복|짧은 운동용 상의/);
  assert.match(riTemplateText, /같은 Reference, MPD, RI 실행 입력, 기준복과 생성 Prompt로 최대 5회/);
  assert.match(riTemplateText, /완화 입력도 같은 내용으로 최대 5회/);
  assert.match(riTemplateText, /5회 모두 실패한 뒤에만 최종 `provider_constraint`/);
  assert.match(riTemplateText, /body_reference_garment_acceptance/);
  assert.match(riTemplateText, /back_coverage: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /둔부 아래 경계선/);
  assert.match(riTemplateText, /한 패널이라도 `unmeasurable`이면 기준복 통과로 판정하지 않습니다/);
  assert.match(riTemplateText, /기준복을 두 번 보정한 뒤에도/);
  assert.match(riTemplateText, /provider_relaxed_garment_v1/);
  assert.match(riTemplateText, /정확 입력이 5회 모두/);
  assert.match(riTemplateText, /두 번째 완화안은 만들지 않습니다/);
  assert.match(riTemplateText, /가려진 체형 경로는 `unmeasurable`/);
  assert.match(riTemplateText, /근거가 없는 부위가 생성 결과의 새로운 시각적 극단이 되면 확정 RI로 채택하지 않습니다/);
  assert.match(riTemplateText, /reference_identity_acceptance/);
  assert.match(riTemplateText, /iris_base_hue: pass \| fail \| unmeasurable \| not_applicable \| source_conflict/);
  assert.match(riTemplateText, /visible_head_silhouette_features: pass \| fail \| unmeasurable \| not_applicable \| source_conflict/);
  assert.match(riTemplateText, /머리 실루엣 특징을 뿔·귀·장식으로 임의 분류하지 않습니다/);
  assert.match(riTemplateText, /identity_mismatch/);
  assert.match(riTemplateText, /정체성만 바꾸고 이미 통과한 체형과 기준복을 다시 검사/);
  assert.match(riTemplateText, /같은 정체성 항목을 두 번 보정한 뒤에도/);
  assert.match(riTemplateText, /source_conflict/);
  assert.match(riTemplateText, /turnaround_panel_acceptance/);
  assert.match(riTemplateText, /observed_panel_count: 4/);
  assert.match(riTemplateText, /required_order: \[front, three_quarter, side, back\]/);
  assert.match(riTemplateText, /viewpoint: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /full_body_uncropped: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /panel_layout_mismatch/);
  assert.match(riTemplateText, /패널 구성 판정을 통과하기 전에는 체형·기준복·정체성의 전체 통과를 기록하지 않습니다/);
  assert.match(riTemplateText, /같은 패널 구성 항목을 두 번 보정한 뒤에도/);
  assert.match(riTemplateText, /top_no_bust_compression: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /underband_no_torso_indentation: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /waistband_no_abdomen_or_hip_indentation: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /leg_opening_no_upper_thigh_indentation: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /no_garment_created_spillover: pass \| fail \| unmeasurable/);
  assert.match(riTemplateText, /garment_deformation_mismatch/);
  assert.match(riTemplateText, /신체나 MPD를 후보에 맞춰 바꾸지 않고 기준복의 장력과 경계만 보정/);
  assert.match(riTemplateText, /자세와 해부 구조에서 생긴 자연스러운 피부 주름/);
  assert.doesNotMatch(riTemplateText, /\{unknowns_block\}/);
});

test("0.4의 이름과 단일 수치를 0.10 구조로 옮기고 폐기 필드를 제거한다", () => {
  const legacy = {
    format: "assetprompter_mpd",
    schema_version: "0.4",
    id: "legacy-character",
    type: "character",
    version: 1,
    name: "Legacy",
    references: [],
    ri_binding: { cardinality: "one", selected_ri_id: null },
    authority_scope: {
      authoritative: ["character_visual_identity", "body_proportions", "body_feature_location"],
      non_authoritative: ["costume", "equipment", "accessories", "expression", "pose", "style", "composition", "background"],
    },
    identity: {
      declared_age_group: "unknown",
      visual_source_ids: [],
      body: {
        proportion_guide: {
          source_reference_ids: [],
          measurement_basis: "orthographic_neutral_stance",
          head_count: 6,
          landmarks_normalized: { skull_crown: 0, sole: 1 },
          widths_in_skull_widths: {
            measurement_basis: "full_width_divided_by_skull_width",
            head_width: 1,
            waist_width: 0.72,
            hip_width: 1.18,
            thigh_width: 0.42,
          },
          shoulder_slope_degrees: { left: 8, right: 8 },
          depths_in_skull_widths: { torso_depth: 0.68, hip_depth: 0.74 },
        },
      },
      located_features: [],
    },
    hard_constraints: [],
    evidence: [],
    unknowns: [],
    notes: [],
  };

  const { document, report } = migrateCharacterMpd(legacy, schema);

  assert.equal(document.schema_version, "0.10");
  assert.deepEqual(document.identity.body.proportion_guide.head_count, {
    target: 6,
    min: null,
    max: null,
  });
  assert.equal(
    document.identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_outer_width.target,
    0.72,
  );
  assert.equal(
    document.identity.body.proportion_guide.frontal_widths_in_skull_widths.full_hip_outer_width.target,
    1.18,
  );
  assert.equal(
    document.identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_thigh_width.target,
    0.42,
  );
  assert.equal(
    document.identity.body.proportion_guide.lateral_depths_in_skull_widths.ribcage_depth.target,
    0.68,
  );
  assert.equal(
    document.identity.body.proportion_guide.lateral_depths_in_skull_widths.pelvis_depth.target,
    0.74,
  );
  assert.ok(report.renamed_paths.length >= 7);
  assert.ok(report.converted_paths.includes("identity.body.proportion_guide.head_count"));
  for (const path of [
    "ri_binding",
    "authority_scope",
    "identity.visual_source_ids",
    "identity.body.proportion_guide.measurement_basis",
    "identity.body.proportion_guide.frontal_widths_in_skull_widths.measurement_basis",
    "hard_constraints",
    "notes",
  ]) {
    assert.ok(report.removed_paths.includes(path), path);
  }
  assert.equal("ri_binding" in document, false);
  assert.equal("authority_scope" in document, false);
  assert.equal("visual_source_ids" in document.identity, false);
  assert.equal("hard_constraints" in document, false);
  assert.equal("notes" in document, false);
});

test("배열 항목의 잃어버린 안전한 필드를 기본값으로 복구한다", () => {
  const source = structuredClone(canonical);
  delete source.id;
  delete source.name;
  source.references = [{ id: "reference-1" }];
  source.evidence = [{ path: "identity.body.proportion_guide.head_count" }];
  source.identity.body.proportion_guide.acceptance.per_measurement = [
    { path: "identity.body.proportion_guide.head_count" },
  ];

  const { document, report } = migrateCharacterMpd(source, schema);

  assert.equal(document.id, null);
  assert.equal(document.name, null);
  assert.deepEqual(document.references[0], {
    id: "reference-1",
    path: null,
    sha256: null,
    role: null,
    observed_views: [],
    copy_scope: [],
    ignore_scope: [],
  });
  assert.equal(document.evidence[0].state, null);
  assert.equal(
    document.identity.body.proportion_guide.acceptance.per_measurement[0].max_absolute_error,
    null,
  );
  assert.equal("acceptance" in document.evidence[0], false);
  assert.ok(report.added_paths.includes("references[0].path"));
  assert.ok(report.added_paths.includes("evidence[0].state"));
  assert.ok(
    report.added_paths.includes(
      "identity.body.proportion_guide.acceptance.per_measurement[0].max_absolute_error",
    ),
  );
});

test("0.9의 실행 상태 필드를 0.10 마이그레이션에서 모두 제거한다", () => {
  const source = structuredClone(canonical);
  source.schema_version = "0.9";
  source.authoring = { input_mode: "reference_first" };
  source.review = { status: "draft" };
  source.ri_binding = { cardinality: "one", selected_ri_id: null };
  source.ri_readiness = { status: "preview_only", blocking_unknown_paths: [] };
  source.authority_scope = { authoritative: [], non_authoritative: [] };
  source.identity.visual_source_ids = [];
  source.identity.body.proportion_guide.rendered_guide = { front_path: null };
  source.identity.body.proportion_guide.frontal_widths_in_skull_widths.measurement_basis =
    "full_width_divided_by_skull_width";
  source.identity.body.proportion_guide.regional_constraints.chest.baseline_width_path =
    "identity.body.proportion_guide.frontal_widths_in_skull_widths.ribcage_width";
  source.identity.body.proportion_guide.regional_constraints.chest.outer_width_path =
    "identity.body.proportion_guide.frontal_widths_in_skull_widths.bust_outer_width";
  source.identity.body.proportion_guide.regional_constraints.chest.front_projection_path =
    "identity.body.proportion_guide.lateral_depths_in_skull_widths.bust_front_projection";
  source.identity.body.proportion_guide.regional_constraints.hip_and_upper_thigh = {
    hip_width_path:
      "identity.body.proportion_guide.frontal_widths_in_skull_widths.full_hip_outer_width",
    upper_thigh_width_path:
      "identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_thigh_width",
    seat_projection_path:
      "identity.body.proportion_guide.lateral_depths_in_skull_widths.seat_back_projection",
  };
  source.identity.body.proportion_guide.generation_priorities.structural_anatomy = [];
  source.identity.body.proportion_guide.locked_dimensions = [];
  source.hard_constraints = [];
  source.evidence = [
    {
      path: "identity.body.proportion_guide.head_count",
      state: "measured",
      source_reference_ids: [],
      measurement_context_id: null,
      confidence: "high",
      acceptance: "accepted",
      note: null,
    },
  ];
  source.notes = [];

  const { document, report } = migrateCharacterMpd(source, schema);

  for (const path of [
    "authoring",
    "review",
    "ri_binding",
    "ri_readiness",
    "authority_scope",
    "identity.visual_source_ids",
    "identity.body.proportion_guide.rendered_guide",
    "identity.body.proportion_guide.frontal_widths_in_skull_widths.measurement_basis",
    "identity.body.proportion_guide.regional_constraints.chest.baseline_width_path",
    "identity.body.proportion_guide.regional_constraints.chest.outer_width_path",
    "identity.body.proportion_guide.regional_constraints.chest.front_projection_path",
    "identity.body.proportion_guide.regional_constraints.hip_and_upper_thigh",
    "identity.body.proportion_guide.generation_priorities.structural_anatomy",
    "identity.body.proportion_guide.locked_dimensions",
    "hard_constraints",
    "notes",
    "evidence[0].acceptance",
  ]) {
    assert.ok(report.removed_paths.includes(path), path);
  }
  assert.equal(document.schema_version, "0.10");
  assert.deepEqual(validateCharacterMpd(document, schema).errors, []);
});

test("실제 생성 결과의 예전 distinct_parts 필드와 참조 경로를 새 규격으로 옮긴다", () => {
  const source = structuredClone(canonical);
  source.references = [
    {
      id: "ref_01",
      path: null,
      sha256: null,
      role: "character_visual_source",
      observed_views: ["three_quarter"],
      copy_scope: ["face", "eyes", "hair", "skin", "visible_body", "distinct_body_parts"],
      ignore_scope: ["costume", "equipment", "accessories", "expression", "pose", "style", "background"],
    },
  ];
  source.identity.body.distinct_parts = [
    {
      id: "cranial_external_ear_pair",
      type: "external_ear",
      count: 2,
      laterality: ["left", "right"],
      connection: "direct_anatomical_attachment",
      attachment_site: "superolateral_cranium",
      replaces: null,
    },
  ];
  source.evidence = [
    {
      path: "identity.body.distinct_parts[0]",
      state: "inferred",
      source_reference_ids: ["ref_01"],
      measurement_context_id: null,
      confidence: "medium",
      acceptance: "pending",
      note: "두개골에 직접 이어진 한 쌍의 외이",
    },
  ];

  const { document, report } = migrateCharacterMpd(source, schema);
  const part = document.identity.body.distinct_parts[0];

  assert.equal(part.category, "external_ear");
  assert.equal(part.relation_to_base, "additional");
  assert.equal(part.anatomical_side, "bilateral");
  assert.equal(part.connection_to_body, "attached");
  assert.deepEqual(part.attachment_anchors, ["superolateral_cranium"]);
  assert.deepEqual(part.replaces, []);
  assert.deepEqual(part.visual_source_ids, ["ref_01"]);
  assert.deepEqual(part.observed_views, ["three_quarter"]);
  assert.equal("id" in part, false);
  assert.ok(report.removed_paths.includes("identity.body.distinct_parts[0].id"));
  assert.ok(report.removed_paths.includes("evidence[0].acceptance"));
  assert.equal("type" in part, false);
  assert.equal("laterality" in part, false);
  assert.equal("hard_constraints" in document, false);
});

test("타입 충돌과 동시에 채운 target/range를 오류로 남긴다", () => {
  const source = structuredClone(canonical);
  source.references = "복구할 수 없는 원문";
  source.identity.body.proportion_guide.head_count = { target: 6, min: 5.8, max: 6.2 };

  const { document } = migrateCharacterMpd(source, schema);
  const validation = validateCharacterMpd(document, schema);

  assert.equal(document.references, "복구할 수 없는 원문");
  assert.ok(validation.errors.some((item) => item.path === "references"));
  assert.ok(
    validation.errors.some(
      (item) => item.path === "identity.body.proportion_guide.head_count",
    ),
  );
});

test("더 높은 Schema 버전은 낮추지 않는다", () => {
  const future = structuredClone(canonical);
  future.schema_version = "1.0";

  const { document, report } = migrateCharacterMpd(future, schema);

  assert.equal(document.schema_version, "1.0");
  assert.ok(report.errors.some((item) => item.code === "future_schema_version"));
});

test("코드 펜스를 벗기고 YAML을 읽으며 잘못된 YAML은 거부한다", () => {
  const fenced = "```yaml\nformat: assetprompter_mpd\nschema_version: \"0.10\"\n```";
  assert.equal(parseYamlText(fenced, "fenced").schema_version, "0.10");
  assert.throws(() => parseYamlText("format: [broken", "broken"));
});

test("마이그레이션 결과를 YAML로 다시 써도 같은 데이터가 나온다", () => {
  const source = {
    format: "assetprompter_mpd",
    schema_version: "0.10",
    name: "한글과 : 기호",
    values: [null, true, 1.25, "front"],
    nested: { note: "첫째 줄\n둘째 줄" },
  };

  const yaml = serializeYaml(source);
  assert.deepEqual(parseYamlText(yaml, "roundtrip"), source);
});
