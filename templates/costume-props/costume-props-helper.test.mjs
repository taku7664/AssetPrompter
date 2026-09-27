import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { resolveWorkflow } from "../mpd-ri-helper.mjs";
import { compileCostumeRiGenerationInput } from "./compile-costume-props-ri-input.mjs";
import { extractTemplateSchema, parseYamlText, serializeYaml, validateCostumeMpd } from "./validate-costume-props-mpd.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const templatesRoot = dirname(here);
const templatePath = join(here, "costume-props-mpd-authoring-template.md");

function validMpd() {
  return {
    format: "assetprompter_mpd",
    schema_version: "0.6",
    id: "costume-01",
    type: "costume_props",
    version: 1,
    mpd_number: 1,
    name: "시험 의상",
    references: [{
      image_number: 1,
      id: "ref-front",
      path: "assets/costume-front.png",
      sha256: null,
      role: "costume_visual_source",
      observed_views: ["front"],
      use_for: ["whole_costume_set"],
    }],
    costume_set: { clarifications: [{
      kind: "count_and_side",
      target: "right_gauntlet",
      count: 1,
      anatomical_side: "right",
      related_target: null,
      relationship: null,
      mutually_exclusive_with: [],
      material: null,
      color: null,
    }] },
    evidence: [{
      path: "costume_set.clarifications[0]",
      state: "observed",
      source_reference_ids: ["ref-front"],
      confidence: "high",
      note: "정면에서 보임",
    }],
    unknowns: [{ target: "back_fastening", reason: "후면 자료 없음" }],
  };
}

test("Costume Helper는 Character처럼 RI 생성 Prompt 경로를 사용한다", () => {
  const workflow = resolveWorkflow(templatePath, templatesRoot);
  assert.equal(workflow.riMode, "prompt");
  assert.equal(workflow.riPrompt, join(here, "costume-props-ri-generation-prompt.md"));
  assert.equal(workflow.riAssemblyTemplate, null);
  assert.equal(workflow.riAssembler, null);
  assert.deepEqual(workflow.missing, []);
});

test("Costume MPD의 번호와 근거를 검사하고 RI 생성 입력에 남긴다", () => {
  const mpd = validMpd();
  assert.deepEqual(validateCostumeMpd(mpd).errors, []);
  const input = compileCostumeRiGenerationInput(mpd);
  assert.equal(input.format, "assetprompter_costume_ri_input");
  assert.equal(input.references[0].id, "ref-front");
  assert.equal(input.references[0].image_number, 1);
  assert.deepEqual(input.unknowns, mpd.unknowns);
  assert.deepEqual(input.evidence, [{
    path: "costume_set.clarifications[0]",
    state: "observed",
    source_reference_ids: ["ref-front"],
  }]);
  assert.equal(input.review_status, undefined);
  assert.equal(input.preview_prompt, undefined);
  assert.equal(input.crops, undefined);
});

test("Costume MPD는 건너뛴 이미지 번호와 없는 근거 Reference를 거부한다", () => {
  const mpd = validMpd();
  mpd.references[0].image_number = 2;
  mpd.evidence[0].source_reference_ids = ["missing-ref"];
  const codes = validateCostumeMpd(mpd).errors.map(({ code }) => code);
  assert.ok(codes.includes("image_number_order"));
  assert.ok(codes.includes("unknown_reference"));
});

test("Costume MPD는 프로젝트 밖 경로와 모순된 한쪽 부품 개수를 거부한다", () => {
  const mpd = validMpd();
  mpd.references[0].path = "../other-project/costume.png";
  mpd.costume_set.clarifications[0].anatomical_side = "bilateral";
  const codes = validateCostumeMpd(mpd).errors.map(({ code }) => code);
  assert.ok(codes.includes("invalid_reference_path"));
  assert.ok(codes.includes("count_side_conflict"));
});

test("Costume MPD는 종류별 필수 관계와 조작 상태 혼입을 거부한다", () => {
  const mpd = validMpd();
  mpd.costume_set.clarifications[0].count = null;
  mpd.ri_binding = { selected_ri_id: "fake" };
  const codes = validateCostumeMpd(mpd).errors.map(({ code }) => code);
  assert.ok(codes.includes("count_required"));
  assert.ok(codes.includes("unknown_field"));
});

test("숨은 결합을 관찰 사실로 기록하거나 보완 정보의 근거를 빼면 거부한다", () => {
  const mpd = validMpd();
  mpd.costume_set.clarifications[0] = {
    ...mpd.costume_set.clarifications[0],
    kind: "hidden_attachment",
    count: null,
    anatomical_side: null,
    related_target: "inner_belt",
    relationship: "fastened_to",
  };
  assert.ok(validateCostumeMpd(mpd).errors.some(({ code }) => code === "user_source_required"));
  mpd.evidence = [];
  assert.ok(validateCostumeMpd(mpd).errors.some(({ code }) => code === "missing_evidence"));
});

test("Costume Template와 MPD 생성 Prompt의 최상위 YAML 규격이 같다", () => {
  const schema = extractTemplateSchema(readFileSync(templatePath, "utf8"));
  const prompt = readFileSync(join(here, "costume-props-mpd-generation-prompt.md"), "utf8");
  const yaml = prompt.slice(prompt.indexOf("format: assetprompter_mpd"));
  assert.deepEqual(parseYamlText(yaml), schema.root);
});

test("Template 골격 예외로 실제 Reference 없는 MPD를 통과시키지 않는다", () => {
  const mpd = validMpd();
  mpd.references = [];
  assert.ok(validateCostumeMpd(mpd, { allowEmptyReferences: true }).errors.some(({ code }) => code === "missing_reference"));
  const noId = validMpd();
  noId.id = null;
  assert.ok(validateCostumeMpd(noId).errors.some(({ code }) => code === "invalid_id"));
});

test("Costume --verify는 RI Prompt와 생성 입력을 만들지만 이미지는 채택하지 않는다", (context) => {
  const directory = mkdtempSync(join(tmpdir(), "assetprompter-costume-helper-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, "output");
  const result = spawnSync(process.execPath, [
    join(templatesRoot, "mpd-ri-helper.mjs"), "--verify", templatePath, "--output", output,
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.equal(existsSync(join(output, "MPD.ri.yml")), true);
  assert.equal(existsSync(join(output, "RI.prompt.txt")), true);
  const report = JSON.parse(readFileSync(join(output, "verification-report.json"), "utf8"));
  assert.equal(report.status, "pass");
  assert.equal(report.ri_mode, "prompt");
  assert.equal(report.checks.ri_prompt_rendered, true);
  assert.equal(report.outputs.riOutput, undefined);
  assert.equal(report.checks.visual_result_checked, false);

  const validInput = join(directory, "valid.yml");
  writeFileSync(validInput, serializeYaml(validMpd()), "utf8");
  const realOutput = join(directory, "real-output");
  const real = spawnSync(process.execPath, [
    join(templatesRoot, "mpd-ri-helper.mjs"), "--verify", templatePath,
    "--mpd", validInput, "--output", realOutput,
  ], { encoding: "utf8" });
  assert.equal(real.status, 0, `${real.stdout}\n${real.stderr}`);
  const input = parseYamlText(readFileSync(join(realOutput, "MPD.ri.yml"), "utf8"));
  assert.equal(input.references[0].id, "ref-front");
  assert.equal(input.crops, undefined);
  const prompt = readFileSync(join(realOutput, "RI.prompt.txt"), "utf8");
  assert.match(prompt, /3열.2행/);
  assert.match(prompt, /ref-front/);
  assert.doesNotMatch(prompt, /crop 계획 YAML|RI\.svg|Codex 이미지 2026년/);
  assert.equal(existsSync(join(realOutput, "RI.svg")), false);
  assert.equal(JSON.parse(readFileSync(join(realOutput, "verification-report.json"), "utf8")).checks.ri_prompt_rendered, true);
  assert.equal(JSON.parse(readFileSync(join(realOutput, "verification-report.json"), "utf8")).outputs.riOutput, undefined);

  const inputPath = join(directory, "invalid.yml");
  writeFileSync(inputPath, "format: assetprompter_mpd\nschema_version: '0.6'\ntype: costume_props\nreferences: []\n", "utf8");
  const failed = spawnSync(process.execPath, [
    join(templatesRoot, "mpd-ri-helper.mjs"), "--verify", templatePath,
    "--mpd", inputPath, "--output", join(directory, "invalid-output"),
  ], { encoding: "utf8" });
  assert.notEqual(failed.status, 0);
});

test("Costume --verify는 옛 crop 계획 옵션을 받지 않는다", () => {
  const result = spawnSync(process.execPath, [
    join(templatesRoot, "mpd-ri-helper.mjs"), "--verify", templatePath,
    "--ri-plan", "obsolete.yml",
  ], { encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /알 수 없는 --verify 옵션/);
});
