import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  extractCanonicalYaml,
  extractTemplateSchema,
  migrateStyleMpd,
  parseYamlText,
  validateStyleMpd,
} from "./validate-style-mpd.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const templateText = readFileSync(join(here, "style-mpd-authoring-template.md"), "utf8");
const promptText = readFileSync(join(here, "style-mpd-generation-prompt.md"), "utf8");

function collectObjectKeyPaths(value, path = [], output = []) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return output;
  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    output.push(childPath.join("."));
    collectObjectKeyPaths(child, childPath, output);
  }
  return output;
}

function validReference(overrides = {}) {
  return {
    image_number: 1,
    id: "style-ref-01",
    path: "references/style-01.png",
    sha256: null,
    role: "style_visual_source",
    usage_scope: "internal_validation",
    crop_box_normalized: { x: 0, y: 0, width: 1, height: 1 },
    copy_scope: ["linework", "coloring", "shading"],
    priority: 1,
    ...overrides,
  };
}

test("Authoring Template과 실행 Prompt의 Style MPD 필드 구조가 같다", () => {
  const schema = extractTemplateSchema(templateText);
  const promptMpd = parseYamlText(extractCanonicalYaml(promptText));

  assert.deepEqual(collectObjectKeyPaths(promptMpd), collectObjectKeyPaths(schema.root));
  assert.deepEqual(validateStyleMpd(promptMpd, schema).errors, []);
});

test("0.3 Style MPD는 범위가 나뉜 Reference 묶음을 통과시킨다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.id = "style-oil-01";
  source.name = "oil rendering";
  source.references = [
    validReference(),
    validReference({
      image_number: 2,
      id: "style-ref-02",
      path: "references/style-02.png",
      copy_scope: ["material_rendering", "surface_texture"],
      priority: 2,
    }),
  ];
  source.application.required_consistency = ["coloring", "shading"];
  source.application.optional_scopes = ["surface_texture"];

  assert.deepEqual(validateStyleMpd(source, schema).errors, []);
});

test("Reference 번호, ID, 우선순위, crop과 지원하지 않는 scope를 거부한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.references = [
    validReference({
      image_number: 2,
      crop_box_normalized: { x: 0.8, y: 0, width: 0.4, height: 1 },
      copy_scope: ["linework", "character_identity"],
    }),
    validReference({ image_number: 2 }),
  ];

  const codes = validateStyleMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("duplicate_image_number"));
  assert.ok(codes.includes("non_contiguous_image_numbers"));
  assert.ok(codes.includes("duplicate_reference_id"));
  assert.ok(codes.includes("duplicate_priority"));
  assert.ok(codes.includes("crop_out_of_bounds"));
  assert.ok(codes.includes("unsupported_style_scope"));
});

test("필수와 선택 scope가 겹치거나 Reference가 담당하지 않는 scope면 거부한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.references = [validReference({ copy_scope: ["linework"] })];
  source.application.required_consistency = ["linework", "palette"];
  source.application.optional_scopes = ["linework"];

  const codes = validateStyleMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("overlapping_application_scope"));
  assert.ok(codes.includes("unassigned_application_scope"));
});

test("근거가 존재하지 않는 Reference를 가리키면 거부한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.references = [validReference()];
  source.evidence = [{
    path: "references[0].copy_scope",
    state: "observed",
    source_reference_ids: ["missing"],
    confidence: "high",
    note: null,
  }];

  assert.ok(validateStyleMpd(source, schema).errors.some((item) => item.code === "unknown_reference"));
});

test("Reference 추적값과 근거·미확정 항목의 허용 형식을 검사한다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.references = [validReference({ path: 3, sha256: "not-a-hash" })];
  source.evidence = [{
    path: "references[0].copy_scope",
    state: "guessed",
    source_reference_ids: ["style-ref-01"],
    confidence: "certain",
    note: null,
  }];
  source.unknowns = [{ paths: [], reason: "" }];

  const codes = validateStyleMpd(source, schema).errors.map((item) => item.code);
  assert.ok(codes.includes("invalid_reference_path"));
  assert.ok(codes.includes("invalid_sha256"));
  assert.ok(codes.includes("invalid_evidence_state"));
  assert.ok(codes.includes("invalid_confidence"));
  assert.ok(codes.includes("empty_unknown_paths"));
  assert.ok(codes.includes("invalid_unknown_reason"));
});

test("0.2 Style MPD를 0.3 구조로 옮기고 운영 상태와 자유문장 제약을 제거한다", () => {
  const schema = extractTemplateSchema(templateText);
  const legacy = {
    format: "assetprompter_mpd",
    schema_version: "0.2",
    id: "legacy-style",
    type: "style",
    version: 1,
    name: "legacy",
    review: { status: "draft" },
    references: [{
      id: "legacy-ref",
      path: "legacy.png",
      sha256: null,
      role: "style_visual_source",
      usage_scope: "internal_validation",
      copy_scope: ["linework", "coloring"],
      ignore_scope: ["character_identity"],
      priority: 1,
    }],
    ri_binding: { cardinality: "one", selected_ri_id: null },
    authority_scope: { authoritative: ["rendering_style"], non_authoritative: [] },
    application: { merge_policy: "scoped", required_consistency: ["linework"], optional_scopes: [] },
    hard_constraints: ["keep lines"],
    negative_constraints: ["do not copy subject"],
    unknowns: [],
    notes: ["memo"],
  };

  const migrated = migrateStyleMpd(legacy, schema);
  assert.equal(migrated.document.schema_version, "0.3");
  assert.equal(migrated.document.references[0].image_number, 1);
  assert.deepEqual(migrated.document.references[0].crop_box_normalized, { x: 0, y: 0, width: 1, height: 1 });
  assert.equal("review" in migrated.document, false);
  assert.equal("ri_binding" in migrated.document, false);
  assert.equal("hard_constraints" in migrated.document, false);
  assert.ok(migrated.report.removed_paths.includes("review"));
  assert.deepEqual(validateStyleMpd(migrated.document, schema).errors, []);
});

test("현재보다 높은 Schema 버전은 낮추지 않는다", () => {
  const schema = extractTemplateSchema(templateText);
  const source = structuredClone(schema.root);
  source.schema_version = "9.0";

  const migrated = migrateStyleMpd(source, schema);
  assert.equal(migrated.document.schema_version, "9.0");
  assert.ok(migrated.report.errors.some((item) => item.code === "newer_schema_version"));
});
