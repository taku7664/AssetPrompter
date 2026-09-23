import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  inspectAuthoringTemplate,
  normalizeTemplateInput,
  resolveWorkflow,
  typeToSlug,
} from "./mpd-ri-helper.mjs";

const templatesRoot = dirname(fileURLToPath(import.meta.url));
const helperSource = readFileSync(join(templatesRoot, "mpd-ri-helper.mjs"), "utf8");

const authoringTemplates = [
  ["character", "character", "character"],
  ["expression", "expression", "expression"],
  ["pose", "pose", "pose"],
  ["style", "style", "style"],
  ["composition", "composition", "composition"],
];

test("모든 MPD Authoring Template에서 type과 버전을 읽는다", () => {
  for (const [folder, prefix, type] of authoringTemplates) {
    const templatePath = join(
      templatesRoot,
      folder,
      `${prefix}-mpd-authoring-template.md`,
    );
    const inspected = inspectAuthoringTemplate(templatePath, templatesRoot);
    assert.equal(inspected.type, type);
    assert.equal(inspected.slug, prefix);
    assert.equal(inspected.templatePrefix, prefix);
    assert.match(inspected.schemaVersion, /^\d+(?:\.\d+)*$/);
  }
});

test("밑줄이 있는 type은 하이픈 파일 접두어로 바꾼다", () => {
  assert.equal(typeToSlug("costume_props"), "costume-props");
});

test("콘솔에 드롭된 따옴표 포함 경로를 파일 경로로 정리한다", () => {
  assert.equal(
    normalizeTemplateInput('  "C:\\Project Files\\character-mpd-authoring-template.md"  '),
    "C:\\Project Files\\character-mpd-authoring-template.md",
  );
  assert.equal(
    normalizeTemplateInput("C:\\Project Files\\character-mpd-authoring-template.md"),
    "C:\\Project Files\\character-mpd-authoring-template.md",
  );
});

test("Character Template은 공용 헬퍼가 실행할 파일을 모두 찾는다", () => {
  const templatePath = join(
    templatesRoot,
    "character",
    "character-mpd-authoring-template.md",
  );
  const workflow = resolveWorkflow(templatePath, templatesRoot);

  assert.equal(workflow.type, "character");
  assert.deepEqual(workflow.missing, []);
  assert.equal(workflow.outputDirectory, join(dirname(templatesRoot), "temp", "helper", "character"));
  assert.equal(workflow.mpdPrompt, join(templatesRoot, "character", "character-mpd-generation-prompt.md"));
  assert.equal(workflow.riPrompt, join(templatesRoot, "character", "character-ri-generation-prompt.md"));
  assert.equal(workflow.validator, join(templatesRoot, "character", "validate-character-mpd.mjs"));
  assert.equal(workflow.riCompiler, join(templatesRoot, "character", "compile-character-ri-input.mjs"));
});

test("아직 실행 파일이 없는 유형도 type을 인식한 뒤 부족한 파일을 보고한다", () => {
  const templatePath = join(
    templatesRoot,
    "expression",
    "expression-mpd-authoring-template.md",
  );
  const workflow = resolveWorkflow(templatePath, templatesRoot);

  assert.equal(workflow.type, "expression");
  assert.deepEqual(workflow.missing, [
    "expression-mpd-generation-prompt.md",
    "expression-ri-generation-prompt.md",
    "validate-expression-mpd.mjs",
    "compile-expression-ri-input.mjs",
  ]);
});

test("루트 Batch는 드래그한 Template을 공용 실행기에 전달한다", () => {
  const batch = readFileSync(join(templatesRoot, "mpd-ri-helper.bat"), "utf8");
  assert.match(batch, /mpd-ri-helper\.mjs" "%~1"/);
  assert.match(batch, /if "%~1"==""/);
  assert.match(batch, /node\.exe "%~dp0mpd-ri-helper\.mjs"\s*\r?\n/);
});

test("Character 폴더에는 전용 Batch 진입점을 남기지 않는다", () => {
  assert.equal(
    existsSync(join(templatesRoot, "character", "character-mpd-ri-helper.bat")),
    false,
  );
  assert.equal(
    existsSync(join(templatesRoot, "character", "validate-character-mpd.bat")),
    false,
  );
});

test("생성 단계와 마지막 단계에서 R 재시도를 제공한다", () => {
  assert.match(helperSource, /async function askChoice/);
  assert.match(helperSource, /\["Y", "N", "R"\]/);
  assert.match(helperSource, /stepOneChoice === "R"[\s\S]*copyFileToClipboard/);
  assert.match(helperSource, /stepTwoChoice === "R"[\s\S]*retryMpdGeneration = true/);
  assert.match(helperSource, /stepThreeChoice === "R"[\s\S]*copyRiPromptToClipboard/);
  assert.match(helperSource, /finalChoice === "R"[\s\S]*처음부터 다시 시작합니다/);
});
