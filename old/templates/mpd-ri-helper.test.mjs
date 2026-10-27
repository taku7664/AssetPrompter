import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  discoverAuthoringTemplates,
  inspectAuthoringTemplate,
  nextRiCandidatePath,
  renderAndSaveRiPrompt,
  resolveWorkflow,
  typeToSlug,
} from "./mpd-ri-helper.mjs";

const templatesRoot = dirname(fileURLToPath(import.meta.url));
const helperSource = readFileSync(join(templatesRoot, "mpd-ri-helper.mjs"), "utf8");

function discoverAuthoringTemplatePaths(root) {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((directory) =>
      readdirSync(join(root, directory.name), { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isFile() && entry.name.endsWith("-mpd-authoring-template.md"),
        )
        .map((entry) => join(root, directory.name, entry.name)),
    )
    .sort();
}

const authoringTemplates = discoverAuthoringTemplatePaths(templatesRoot);

test("모든 MPD Authoring Template에서 type과 버전을 읽는다", () => {
  assert.ok(authoringTemplates.length > 0, "MPD Authoring Template이 없습니다.");
  for (const templatePath of authoringTemplates) {
    const inspected = inspectAuthoringTemplate(templatePath, templatesRoot);
    const prefix = basename(templatePath).replace(/-mpd-authoring-template\.md$/, "");
    assert.equal(inspected.slug, prefix);
    assert.equal(inspected.templatePrefix, prefix);
    assert.match(inspected.schemaVersion, /^\d+(?:\.\d+)*$/);
  }
});

test("밑줄이 있는 type은 하이픈 파일 접두어로 바꾼다", () => {
  assert.equal(typeToSlug("costume_props"), "costume-props");
});

test("templates 하위 폴더에서 유효한 MPD Authoring Template만 찾는다", (context) => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "assetprompter-helper-discovery-"));
  context.after(() => rmSync(fixtureRoot, { recursive: true, force: true }));

  const validDirectory = join(fixtureRoot, "new-kind");
  const invalidDirectory = join(fixtureRoot, "broken-kind");
  const unrelatedDirectory = join(fixtureRoot, "notes");
  mkdirSync(validDirectory);
  mkdirSync(invalidDirectory);
  mkdirSync(unrelatedDirectory);
  writeFileSync(
    join(validDirectory, "new-kind-mpd-authoring-template.md"),
    '```yaml\nformat: assetprompter_mpd\nschema_version: "1.0"\ntype: new_kind\n```\n',
    "utf8",
  );
  writeFileSync(
    join(invalidDirectory, "broken-kind-mpd-authoring-template.md"),
    '```yaml\nformat: wrong_format\nschema_version: "1.0"\ntype: broken_kind\n```\n',
    "utf8",
  );
  writeFileSync(join(unrelatedDirectory, "README.md"), "no mpd\n", "utf8");

  const discovered = discoverAuthoringTemplates(fixtureRoot);
  assert.deepEqual(discovered.map((entry) => entry.type), ["new_kind"]);
  assert.equal(discovered[0].schemaVersion, "1.0");
});

test("실행 파일이 갖춰진 모든 Template은 공용 헬퍼가 자동으로 연결한다", () => {
  const workflows = authoringTemplates
    .map((templatePath) => resolveWorkflow(templatePath, templatesRoot))
    .filter((workflow) => workflow.missing.length === 0);
  assert.ok(workflows.length > 0, "실행 파일이 갖춰진 Template이 없습니다.");

  for (const workflow of workflows) {
    const typeDirectory = dirname(workflow.templatePath);
    assert.equal(
      workflow.outputDirectory,
      join(dirname(templatesRoot), "temp", "helper", workflow.slug),
    );
    assert.equal(
      workflow.mpdPrompt,
      join(typeDirectory, `${workflow.templatePrefix}-mpd-generation-prompt.md`),
    );
    if (workflow.riMode === "source_assembly") {
      assert.equal(workflow.riPrompt, null);
      assert.equal(
        workflow.riAssemblyTemplate,
        join(typeDirectory, `${workflow.templatePrefix}-ri-generation-template.md`),
      );
    } else {
      assert.equal(
        workflow.riPrompt,
        join(typeDirectory, `${workflow.templatePrefix}-ri-generation-prompt.md`),
      );
    }
    if (workflow.type === "character") {
      assert.equal(
        workflow.riProviderRelaxation1,
        join(typeDirectory, "character-ri-provider-relaxation-1.md"),
      );
    }
    assert.equal(
      workflow.validator,
      join(typeDirectory, `validate-${workflow.templatePrefix}-mpd.mjs`),
    );
    assert.equal(
      workflow.riCompiler,
      join(typeDirectory, `compile-${workflow.templatePrefix}-ri-input.mjs`),
    );
  }
});

test("새 유형은 type을 인식한 뒤 부족한 실행 파일을 보고한다", (context) => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "assetprompter-helper-incomplete-"));
  context.after(() => rmSync(fixtureRoot, { recursive: true, force: true }));
  const typeDirectory = join(fixtureRoot, "future-type");
  mkdirSync(typeDirectory);
  const templatePath = join(typeDirectory, "future-type-mpd-authoring-template.md");
  writeFileSync(
    templatePath,
    '```yaml\nformat: assetprompter_mpd\nschema_version: "1.0"\ntype: future_type\n```\n',
    "utf8",
  );
  const workflow = resolveWorkflow(templatePath, fixtureRoot);

  assert.equal(workflow.type, "future_type");
  assert.deepEqual(workflow.missing, [
    "future-type-mpd-generation-prompt.md",
    "future-type-ri-generation-prompt.md",
    "validate-future-type-mpd.mjs",
    "compile-future-type-ri-input.mjs",
  ]);
});

test("루트 Batch는 경로를 받지 않고 유형 선택 화면을 연다", () => {
  const batch = readFileSync(join(templatesRoot, "mpd-ri-helper.bat"), "utf8");
  assert.match(batch, /node\.exe "%~dp0mpd-ri-helper\.mjs"\s*\r?\n/);
  assert.doesNotMatch(batch, /%~1/);
  assert.doesNotMatch(batch, /mpd-ri-helper\.mjs" "%~1"/);
});

test("대화형 시작 화면은 경로 대신 발견한 MPD 유형을 번호로 나열한다", () => {
  assert.match(helperSource, /discoverAuthoringTemplates\(here\)/);
  assert.match(helperSource, /사용할 MPD 유형 번호/);
  assert.doesNotMatch(helperSource, /MPD Authoring Template 파일을 이 창으로 끌어다 놓거나/);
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
  assert.match(helperSource, /stepThreeChoice === "L"[\s\S]*RI\.prompt\.relaxed-1\.txt/);
  assert.match(helperSource, /finalChoice === "R"[\s\S]*처음부터 다시 시작합니다/);
});

test("대화형 실행은 RI Prompt와 클립보드 이미지 후보를 덮어쓰지 않고 저장한다", (context) => {
  const outputDirectory = mkdtempSync(join(tmpdir(), "assetprompter-helper-ri-output-"));
  context.after(() => rmSync(outputDirectory, { recursive: true, force: true }));
  const riInput = join(outputDirectory, "MPD.ri.yml");
  const renderedPrompt = join(outputDirectory, "RI.prompt.txt");
  writeFileSync(
    riInput,
    'format: "assetprompter_character_ri_input"\nschema_version: "0.10"\n',
    "utf8",
  );

  renderAndSaveRiPrompt(
    join(templatesRoot, "character", "character-ri-generation-prompt.md"),
    riInput,
    renderedPrompt,
  );

  assert.equal(existsSync(renderedPrompt), true);
  const prompt = readFileSync(renderedPrompt, "utf8");
  assert.doesNotMatch(prompt, /\{여기에 RI 실행 입력 YAML 전체를 붙여 넣기\}/);
  assert.match(prompt, /assetprompter_character_ri_input/);

  assert.equal(
    nextRiCandidatePath(outputDirectory),
    join(outputDirectory, "RI.candidate-001.png"),
  );
  writeFileSync(join(outputDirectory, "RI.candidate-001.png"), "first", "utf8");
  assert.equal(
    nextRiCandidatePath(outputDirectory),
    join(outputDirectory, "RI.candidate-002.png"),
  );
  assert.match(helperSource, /stepThreeChoice === "Y"[\s\S]*saveClipboardImage/);
  assert.match(helperSource, /작업을 완료했습니다[\s\S]*openOutputDirectory/);
});

test("AI 검증 모드는 클립보드 없이 전체 MPD-RI 조립 흐름을 실행한다", (context) => {
  const outputDirectory = mkdtempSync(join(tmpdir(), "assetprompter-helper-verify-"));
  context.after(() => rmSync(outputDirectory, { recursive: true, force: true }));

  const templatePath = join(
    templatesRoot,
    "character",
    "character-mpd-authoring-template.md",
  );
  const result = spawnSync(
    process.execPath,
    [
      join(templatesRoot, "mpd-ri-helper.mjs"),
      "--verify",
      templatePath,
      "--output",
      outputDirectory,
    ],
    { encoding: "utf8" },
  );

  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  for (const name of [
    "MPD.source.yml",
    "MPD.yml",
    "MPD.report.json",
    "MPD.ri.yml",
    "RI.prompt.txt",
    "RI.prompt.relaxed-1.txt",
    "verification-report.json",
  ]) {
    assert.equal(existsSync(join(outputDirectory, name)), true, `${name}이 없습니다.`);
  }

  const prompt = readFileSync(join(outputDirectory, "RI.prompt.txt"), "utf8");
  assert.doesNotMatch(prompt, /\{여기에 RI 실행 입력 YAML 전체를 붙여 넣기\}/);
  assert.match(prompt, /format:\s*"assetprompter_character_ri_input"/);
  const relaxedPrompt = readFileSync(join(outputDirectory, "RI.prompt.relaxed-1.txt"), "utf8");
  assert.match(relaxedPrompt, /provider_relaxed_garment_v1/);
  assert.doesNotMatch(relaxedPrompt, /불투명한 무채색 스포츠 브라형 상의와 기본 브리프만/);
  assert.match(relaxedPrompt, /format:\s*"assetprompter_character_ri_input"/);

  const report = JSON.parse(
    readFileSync(join(outputDirectory, "verification-report.json"), "utf8"),
  );
  assert.equal(report.status, "pass");
  assert.equal(report.type, "character");
  assert.equal(report.checks.validator_passed, true);
  assert.equal(report.checks.ri_compiler_passed, true);
  assert.equal(report.checks.ri_prompt_rendered, true);
  assert.equal(report.checks.ri_prompt_relaxed_1_rendered, true);
  assert.equal(report.checks.visual_result_checked, false);

  const suppliedMpdOutput = join(outputDirectory, "supplied-mpd");
  const suppliedMpdResult = spawnSync(
    process.execPath,
    [
      join(templatesRoot, "mpd-ri-helper.mjs"),
      "--verify",
      templatePath,
      "--mpd",
      join(outputDirectory, "MPD.yml"),
      "--output",
      suppliedMpdOutput,
    ],
    { encoding: "utf8" },
  );
  assert.equal(
    suppliedMpdResult.status,
    0,
    `${suppliedMpdResult.stdout}\n${suppliedMpdResult.stderr}`,
  );
  const suppliedMpdReport = JSON.parse(
    readFileSync(join(suppliedMpdOutput, "verification-report.json"), "utf8"),
  );
  assert.equal(suppliedMpdReport.input.kind, "mpd_file");
  assert.equal(suppliedMpdReport.status, "pass");
});

test("AI 검증 모드는 실패 단계와 한계를 기계 판독 보고서에 남긴다", (context) => {
  const outputDirectory = mkdtempSync(join(tmpdir(), "assetprompter-helper-failure-"));
  context.after(() => rmSync(outputDirectory, { recursive: true, force: true }));
  const invalidMpd = join(outputDirectory, "wrong-type.yml");
  const resultDirectory = join(outputDirectory, "result");
  writeFileSync(
    invalidMpd,
    'format: assetprompter_mpd\nschema_version: "0.10"\ntype: pose\n',
    "utf8",
  );

  const result = spawnSync(
    process.execPath,
    [
      join(templatesRoot, "mpd-ri-helper.mjs"),
      "--verify",
      join(templatesRoot, "character", "character-mpd-authoring-template.md"),
      "--mpd",
      invalidMpd,
      "--output",
      resultDirectory,
    ],
    { encoding: "utf8" },
  );

  assert.notEqual(result.status, 0);
  const report = JSON.parse(
    readFileSync(join(resultDirectory, "verification-report.json"), "utf8"),
  );
  assert.equal(report.status, "fail");
  assert.equal(report.failed_stage, "source");
  assert.match(report.error, /Template type은 'character'.*MPD type은 'pose'/);
  assert.equal(report.checks.visual_result_checked, false);
});

test("AI 검증 모드는 실행 파일이 갖춰진 모든 유형을 자동으로 실행한다", (context) => {
  const rootOutputDirectory = mkdtempSync(join(tmpdir(), "assetprompter-helper-types-"));
  context.after(() => rmSync(rootOutputDirectory, { recursive: true, force: true }));
  const workflows = authoringTemplates
    .map((templatePath) => resolveWorkflow(templatePath, templatesRoot))
    .filter((workflow) => workflow.missing.length === 0);
  assert.ok(workflows.length > 0, "자동 검증할 수 있는 Template이 없습니다.");

  for (const workflow of workflows) {
    const outputDirectory = join(rootOutputDirectory, workflow.slug);
    const result = spawnSync(
      process.execPath,
      [
        join(templatesRoot, "mpd-ri-helper.mjs"),
        "--verify",
        workflow.templatePath,
        "--output",
        outputDirectory,
      ],
      { encoding: "utf8" },
    );
    assert.equal(
      result.status,
      0,
      `${workflow.type}\n${result.stdout}\n${result.stderr}`,
    );

    const report = JSON.parse(
      readFileSync(join(outputDirectory, "verification-report.json"), "utf8"),
    );
    assert.equal(report.status, "pass");
    assert.equal(report.type, workflow.type);
    assert.equal(report.checks.visual_result_checked, false);
  }
});
