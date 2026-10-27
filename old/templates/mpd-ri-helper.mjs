#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const RI_INPUT_MARKER = "{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}";

function readYamlScalar(yaml, key) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = yaml.match(
    new RegExp(
      `^${escapedKey}:\\s*(?:"([^"]*)"|'([^']*)'|([^\\s#]+))\\s*(?:#.*)?$`,
      "m",
    ),
  );
  return match ? (match[1] ?? match[2] ?? match[3]) : null;
}

function extractMpdYaml(templateText, label) {
  const normalized = templateText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const blocks = [...normalized.matchAll(/```ya?ml[^\n]*\n([\s\S]*?)\n```/gi)].map(
    (match) => match[1],
  );
  const yaml = blocks.find(
    (block) =>
      readYamlScalar(block, "format") === "assetprompter_mpd" &&
      readYamlScalar(block, "type") !== null,
  );
  if (!yaml) {
    throw new Error(`${label}에서 format과 type이 있는 MPD YAML 블록을 찾지 못했습니다.`);
  }
  return yaml;
}

function isInsideRoot(path, root) {
  const candidate = relative(root, path);
  return candidate !== "" && !candidate.startsWith("..") && !isAbsolute(candidate);
}

export function typeToSlug(type) {
  return type.replaceAll("_", "-");
}

export function inspectAuthoringTemplate(templatePath, templatesRoot = here) {
  const root = resolve(templatesRoot);
  const selectedPath = resolve(templatePath);
  if (!existsSync(selectedPath)) {
    throw new Error(`Template 파일을 찾지 못했습니다: ${selectedPath}`);
  }
  if (!isInsideRoot(selectedPath, root)) {
    throw new Error(`templates 폴더 안의 MPD Authoring Template만 사용할 수 있습니다: ${selectedPath}`);
  }

  const yaml = extractMpdYaml(readFileSync(selectedPath, "utf8"), selectedPath);
  const format = readYamlScalar(yaml, "format");
  const type = readYamlScalar(yaml, "type");
  const schemaVersion = readYamlScalar(yaml, "schema_version");
  if (format !== "assetprompter_mpd") {
    throw new Error("Template의 format은 assetprompter_mpd여야 합니다.");
  }
  if (!type || !/^[a-z][a-z0-9_]*$/.test(type)) {
    throw new Error(`Template의 type을 읽을 수 없습니다: ${type ?? "없음"}`);
  }
  if (!schemaVersion) {
    throw new Error("Template의 schema_version을 읽을 수 없습니다.");
  }

  const slug = typeToSlug(type);
  const nameMatch = basename(selectedPath).match(/^(.+)-mpd-authoring-template\.md$/i);
  if (!nameMatch) {
    throw new Error("파일명이 <type>-mpd-authoring-template.md 형식이어야 합니다.");
  }
  const templatePrefix = nameMatch[1].toLowerCase();
  if (templatePrefix !== slug) {
    throw new Error(
      `Template의 type '${type}'과 파일 접두어 '${templatePrefix}'가 서로 맞지 않습니다.`,
    );
  }

  return { templatePath: selectedPath, type, slug, templatePrefix, schemaVersion };
}

export function discoverAuthoringTemplates(templatesRoot = here) {
  const root = resolve(templatesRoot);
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
    .flatMap((templatePath) => {
      try {
        return [inspectAuthoringTemplate(templatePath, root)];
      } catch {
        return [];
      }
    })
    .sort((left, right) => left.slug.localeCompare(right.slug, "en"));
}

export function resolveWorkflow(templatePath, templatesRoot = here) {
  const inspected = inspectAuthoringTemplate(templatePath, templatesRoot);
  const typeDirectory = dirname(inspected.templatePath);
  const configPath = join(typeDirectory, `${inspected.templatePrefix}-helper-workflow.json`);
  const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, "utf8")) : null;
  const riMode = config?.ri_mode ?? "prompt";
  if (!["prompt", "source_assembly"].includes(riMode)) {
    throw new Error(`지원하지 않는 RI 실행 경로입니다: ${riMode}`);
  }
  const assemblyTemplateName = `${inspected.templatePrefix}-ri-generation-template.md`;
  if (riMode === "source_assembly" && config.ri_template !== assemblyTemplateName) {
    throw new Error(`원본 조립 경로의 RI Template은 ${assemblyTemplateName}여야 합니다.`);
  }
  const assemblerName = config?.ri_assembler ?? null;
  const expectedAssemblerName = `assemble-${inspected.templatePrefix}-ri.mjs`;
  if (assemblerName !== null && assemblerName !== expectedAssemblerName) {
    throw new Error(`RI 조립기는 ${expectedAssemblerName}여야 합니다.`);
  }
  const names = {
    mpdPrompt: `${inspected.templatePrefix}-mpd-generation-prompt.md`,
    ...(riMode === "prompt"
      ? { riPrompt: `${inspected.templatePrefix}-ri-generation-prompt.md` }
      : { riAssemblyTemplate: assemblyTemplateName }),
    ...(assemblerName ? { riAssembler: assemblerName } : {}),
    validator: `validate-${inspected.templatePrefix}-mpd.mjs`,
    riCompiler: `compile-${inspected.templatePrefix}-ri-input.mjs`,
  };
  const paths = Object.fromEntries(
    Object.entries(names).map(([key, name]) => [key, join(typeDirectory, name)]),
  );
  const missing = Object.entries(paths)
    .filter(([, path]) => !existsSync(path))
    .map(([key]) => names[key]);
  const relaxationPath = join(
    typeDirectory,
    `${inspected.templatePrefix}-ri-provider-relaxation-1.md`,
  );

  return {
    ...inspected,
    ...paths,
    riMode,
    allowEmptyTemplate: config?.allow_empty_template === true,
    riPrompt: paths.riPrompt ?? null,
    riAssemblyTemplate: paths.riAssemblyTemplate ?? null,
    riAssembler: paths.riAssembler ?? null,
    riProviderRelaxation1: riMode === "prompt" && existsSync(relaxationPath) ? relaxationPath : null,
    missing,
    outputDirectory: join(dirname(resolve(templatesRoot)), "temp", "helper", inspected.slug),
  };
}

function runPowerShell(script, environment = {}, stdio = "ignore") {
  return spawnSync(
    "powershell.exe",
    ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
    {
      env: { ...process.env, ...environment },
      stdio,
    },
  );
}

function copyFileToClipboard(path) {
  const result = runPowerShell(
    "$text = [System.IO.File]::ReadAllText($env:AP_CLIPBOARD_FILE, [System.Text.Encoding]::UTF8); Set-Clipboard -Value $text",
    { AP_CLIPBOARD_FILE: path },
  );
  if (result.status !== 0) {
    throw new Error(`클립보드에 파일을 복사하지 못했습니다: ${path}`);
  }
}

function saveClipboardMpd(path) {
  return runPowerShell(
    "$content = Get-Clipboard -Raw; if ([string]::IsNullOrWhiteSpace($content)) { exit 10 }; $content = $content.Trim(); $content = [regex]::Replace($content, '(?i)\\A```(?:yaml|yml)?[ \\t]*\\r?\\n', ''); $content = [regex]::Replace($content, '\\r?\\n```[ \\t]*\\z', ''); if ($content -notmatch '\\Aformat:\\s*assetprompter_mpd\\s*(?:\\r?\\n|\\z)') { exit 11 }; $lf = [char]10; $content = $content -replace '\\r\\n?', $lf; [System.IO.File]::WriteAllText($env:AP_MPD_SOURCE, $content.TrimEnd() + $lf, [System.Text.UTF8Encoding]::new($false))",
    { AP_MPD_SOURCE: path },
  ).status;
}

export function renderAndSaveRiPrompt(promptPath, riInputPath, outputPath) {
  const rendered = renderRiPrompt(
    readFileSync(promptPath, "utf8"),
    readFileSync(riInputPath, "utf8"),
    basename(promptPath),
  );
  writeFileSync(outputPath, rendered, "utf8");
  return outputPath;
}

function copyRiPromptToClipboard(promptPath, riInputPath, outputPath) {
  renderAndSaveRiPrompt(promptPath, riInputPath, outputPath);
  copyFileToClipboard(outputPath);
}

export function nextRiCandidatePath(outputDirectory) {
  let index = 1;
  while (true) {
    const candidate = join(
      outputDirectory,
      `RI.candidate-${String(index).padStart(3, "0")}.png`,
    );
    if (!existsSync(candidate)) return candidate;
    index += 1;
  }
}

export function saveClipboardImage(outputPath) {
  const script = [
    "Add-Type -AssemblyName System.Windows.Forms",
    "Add-Type -AssemblyName System.Drawing",
    "$source = $null",
    "if ([System.Windows.Forms.Clipboard]::ContainsImage()) { $source = [System.Windows.Forms.Clipboard]::GetImage() }",
    "elseif ([System.Windows.Forms.Clipboard]::ContainsFileDropList()) {",
    "  $files = [System.Windows.Forms.Clipboard]::GetFileDropList()",
    "  if ($files.Count -ne 1) { exit 13 }",
    "  try { $source = [System.Drawing.Image]::FromFile($files[0]) } catch { exit 14 }",
    "}",
    "if ($null -eq $source) { exit 12 }",
    "$copy = $null",
    "try {",
    "  $copy = [System.Drawing.Bitmap]::new($source)",
    "  $copy.Save($env:AP_RI_IMAGE, [System.Drawing.Imaging.ImageFormat]::Png)",
    "} finally {",
    "  if ($null -ne $copy) { $copy.Dispose() }",
    "  $source.Dispose()",
    "}",
  ].join("; ");
  return spawnSync(
    "powershell.exe",
    ["-NoLogo", "-NoProfile", "-Sta", "-ExecutionPolicy", "Bypass", "-Command", script],
    {
      env: { ...process.env, AP_RI_IMAGE: outputPath },
      stdio: "ignore",
    },
  ).status;
}

function openOutputDirectory(outputDirectory) {
  return spawnSync("explorer.exe", [resolve(outputDirectory)], {
    stdio: "ignore",
  }).status;
}

export function renderRiPrompt(promptText, riInputText, label = "RI 생성 Prompt") {
  const markerCount = promptText.split(RI_INPUT_MARKER).length - 1;
  if (markerCount !== 1) {
    throw new Error(
      `${label}에는 RI 실행 입력 자리표시자가 정확히 한 번 있어야 합니다. 현재 ${markerCount}개입니다.`,
    );
  }
  return promptText.replace(RI_INPUT_MARKER, riInputText.trim());
}

export function renderRelaxedRiPrompt(
  promptText,
  riInputText,
  relaxationText,
  label = "RI 생성 Prompt 한 단계 완화안",
) {
  const rendered = renderRiPrompt(promptText, riInputText, label);
  const startMarker = "[기준복]\n\n";
  const endMarker = "\n[패널]";
  const start = rendered.indexOf(startMarker);
  const end = rendered.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end < 0 || rendered.indexOf(startMarker, start + 1) >= 0) {
    throw new Error(`${label}에서 교체할 기준복 블록을 하나로 식별하지 못했습니다.`);
  }
  const relaxation = relaxationText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  if (!relaxation.startsWith("[기준복]\n\n")) {
    throw new Error(`${label}의 완화 블록은 [기준복]으로 시작해야 합니다.`);
  }
  return `${rendered.slice(0, start)}${relaxation}\n${rendered.slice(end)}`;
}

function runNodeScript(scriptPath, args) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], { stdio: "inherit" });
  return result.status ?? 1;
}

function normalizeMpdSourceText(text, label) {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  const fenced = normalized.match(/^```(?:yaml|yml)?[^\n]*\n([\s\S]*?)\n```$/i);
  const yaml = (fenced ? fenced[1] : normalized).trim();
  if (readYamlScalar(yaml, "format") !== "assetprompter_mpd") {
    throw new Error(`${label}에서 format: assetprompter_mpd를 찾지 못했습니다.`);
  }
  return `${yaml}\n`;
}

function writeVerificationReport(reportPath, report) {
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}

export function verifyWorkflow(
  workflow,
  { mpdPath = null, outputDirectory = null } = {},
) {
  if (workflow.missing.length > 0) {
    throw new Error(
      `type '${workflow.type}'은 인식했지만 검증에 필요한 파일이 없습니다:\n- ${workflow.missing.join("\n- ")}`,
    );
  }

  const targetDirectory = resolve(
    outputDirectory ?? join(dirname(here), "temp", "verify", workflow.slug),
  );
  mkdirSync(targetDirectory, { recursive: true });

  const paths = {
    source: join(targetDirectory, "MPD.source.yml"),
    mpd: join(targetDirectory, "MPD.yml"),
    migrationReport: join(targetDirectory, "MPD.report.json"),
    riInput: join(targetDirectory, "MPD.ri.yml"),
    ...(workflow.riAssembler
      ? { riOutput: join(targetDirectory, "RI.svg"), riRun: join(targetDirectory, "RI.run.json") }
      : {}),
    ...(workflow.riMode === "prompt" ? { riPrompt: join(targetDirectory, "RI.prompt.txt") } : {}),
    ...(workflow.riProviderRelaxation1
      ? { riPromptRelaxed1: join(targetDirectory, "RI.prompt.relaxed-1.txt") }
      : {}),
    verificationReport: join(targetDirectory, "verification-report.json"),
  };
  const report = {
    format: "assetprompter_helper_verification",
    version: 1,
    status: "fail",
    type: workflow.type,
    ri_mode: workflow.riMode,
    ...(workflow.riMode === "source_assembly"
      ? { ri_assembly_template: workflow.riAssemblyTemplate }
      : {}),
    schema_version: workflow.schemaVersion,
    input: {
      kind: mpdPath ? "mpd_file" : "authoring_template_schema",
      path: resolve(mpdPath ?? workflow.templatePath),
    },
    checks: {
      template_resolved: true,
      source_loaded: false,
      validator_passed: false,
      ri_compiler_passed: false,
      ...(workflow.riMode === "prompt"
        ? { ri_prompt_rendered: false }
        : { ri_assembly_input_compiled: false }),
      ...(workflow.riAssembler ? { ri_assembled: false } : {}),
      ...(workflow.riProviderRelaxation1 ? { ri_prompt_relaxed_1_rendered: false } : {}),
      visual_result_checked: false,
    },
    outputs: { ...paths },
    limitations: [
      ...(!workflow.riAssembler ? ["RI 이미지 생성이나 결정론적 조립은 실행하지 않습니다."] : []),
      "RI 결과 이미지의 시각적 정확성은 검사하지 않습니다.",
      ...(workflow.riMode === "source_assembly"
        ? [workflow.riAssembler
          ? "RI 채택 적합성은 검사하지 않습니다."
          : "원본 이미지 파일의 존재와 crop 좌표, RI 채택 적합성은 검사하지 않습니다."]
        : []),
    ],
  };

  let stage = "source";
  try {
    let sourceText;
    if (mpdPath) {
      const resolvedMpdPath = resolve(mpdPath);
      if (!existsSync(resolvedMpdPath)) {
        throw new Error(`검증할 MPD 파일을 찾지 못했습니다: ${resolvedMpdPath}`);
      }
      sourceText = normalizeMpdSourceText(
        readFileSync(resolvedMpdPath, "utf8"),
        resolvedMpdPath,
      );
    } else {
      const templateText = readFileSync(workflow.templatePath, "utf8");
      sourceText = `${extractMpdYaml(templateText, workflow.templatePath).trim()}\n`;
    }

    const sourceType = readYamlScalar(sourceText, "type");
    if (sourceType !== workflow.type) {
      throw new Error(
        `선택한 Template type은 '${workflow.type}'이지만 검증할 MPD type은 '${sourceType ?? "없음"}'입니다.`,
      );
    }
    writeFileSync(paths.source, sourceText, "utf8");
    report.checks.source_loaded = true;

    stage = "validator";
    const validationStatus = runNodeScript(workflow.validator, [
      paths.source,
      "--migrate",
      "--output",
      paths.mpd,
      "--template",
      workflow.templatePath,
      ...(workflow.allowEmptyTemplate && !mpdPath ? ["--allow-empty-template"] : []),
    ]);
    if (validationStatus !== 0) {
      throw new Error(`MPD Validator가 오류 코드 ${validationStatus}로 종료했습니다.`);
    }
    report.checks.validator_passed = true;

    stage = "ri_compiler";
    const compilerStatus = runNodeScript(workflow.riCompiler, [
      paths.mpd,
      "--output",
      paths.riInput,
      ...(workflow.allowEmptyTemplate && !mpdPath ? ["--allow-empty-template"] : []),
    ]);
    if (compilerStatus !== 0) {
      throw new Error(`RI Compiler가 오류 코드 ${compilerStatus}로 종료했습니다.`);
    }
    report.checks.ri_compiler_passed = true;

    if (workflow.riMode === "source_assembly") {
      stage = "ri_assembly_template";
      readFileSync(workflow.riAssemblyTemplate, "utf8");
      report.checks.ri_assembly_input_compiled = true;
      if (workflow.riAssembler && mpdPath) {
        stage = "ri_assembler";
        const assemblerStatus = runNodeScript(workflow.riAssembler, [
          paths.riInput,
          "--output",
          paths.riOutput,
          "--run-output",
          paths.riRun,
          "--reference-root",
          dirname(here),
        ]);
        if (assemblerStatus !== 0) {
          throw new Error(`RI 조립기가 오류 코드 ${assemblerStatus}로 종료했습니다.`);
        }
        report.checks.ri_assembled = true;
      } else if (workflow.riAssembler) {
        report.limitations.push("Authoring Template 골격 검증에서는 실제 Reference가 없어 RI를 조립하지 않습니다.");
      }
      report.status = "pass";
      writeVerificationReport(paths.verificationReport, report);
      return report;
    }

    stage = "ri_prompt";
    const renderedPrompt = renderRiPrompt(
      readFileSync(workflow.riPrompt, "utf8"),
      readFileSync(paths.riInput, "utf8"),
      basename(workflow.riPrompt),
    );
    writeFileSync(paths.riPrompt, renderedPrompt, "utf8");
    report.checks.ri_prompt_rendered = true;
    if (workflow.riProviderRelaxation1) {
      const relaxedPrompt = renderRelaxedRiPrompt(
        readFileSync(workflow.riPrompt, "utf8"),
        readFileSync(paths.riInput, "utf8"),
        readFileSync(workflow.riProviderRelaxation1, "utf8"),
        basename(workflow.riProviderRelaxation1),
      );
      writeFileSync(paths.riPromptRelaxed1, relaxedPrompt, "utf8");
      report.checks.ri_prompt_relaxed_1_rendered = true;
    }
    report.status = "pass";
    writeVerificationReport(paths.verificationReport, report);
    return report;
  } catch (error) {
    report.failed_stage = stage;
    report.error = error.message;
    writeVerificationReport(paths.verificationReport, report);
    throw new Error(
      `자동 검증이 '${stage}' 단계에서 실패했습니다: ${error.message}\n검증 보고서: ${paths.verificationReport}`,
    );
  }
}

async function askChoice(reader, message, choices = ["Y", "N", "R"]) {
  const allowed = new Set(choices);
  while (true) {
    const answer = (
      await reader.question(`${message} [${choices.join("/")}] `)
    ).trim().toUpperCase();
    if (allowed.has(answer)) return answer;
    console.log(`${choices.join(", ")} 중 하나만 입력하세요. 삐 소리는 나지 않습니다.`);
  }
}

async function askWorkflowFromConsole() {
  const templates = discoverAuthoringTemplates(here);
  if (templates.length === 0) {
    throw new Error("templates 하위 폴더에서 유효한 MPD Authoring Template을 찾지 못했습니다.");
  }
  const reader = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("사용할 MPD 유형을 고르세요.\n");
    templates.forEach((template, index) => {
      const folder = basename(dirname(template.templatePath));
      console.log(`${index + 1}. ${template.type} / MPD ${template.schemaVersion} (${folder})`);
    });

    while (true) {
      const answer = (await reader.question("\n사용할 MPD 유형 번호를 입력하세요. 종료하려면 N을 입력하세요.\n> ")).trim();
      if (answer.toUpperCase() === "N") return null;
      const selection = Number(answer);
      if (!Number.isInteger(selection) || selection < 1 || selection > templates.length) {
        console.log(`1부터 ${templates.length} 사이의 번호나 N을 입력하세요.`);
        continue;
      }

      try {
        return resolveWorkflow(templates[selection - 1].templatePath, here);
      } catch (error) {
        console.log(`\n[오류] ${error.message}`);
        console.log("다른 유형 번호를 고르거나 N으로 종료하세요.");
      }
    }
  } finally {
    reader.close();
  }
}

function inspectGeneratedMpd(path) {
  const yaml = readFileSync(path, "utf8");
  return {
    format: readYamlScalar(yaml, "format"),
    type: readYamlScalar(yaml, "type"),
  };
}

async function completeMpdPhase(workflow, reader, mpdSource, mpdOutput) {
  while (true) {
    copyFileToClipboard(workflow.mpdPrompt);
    console.log("\n[1/4] MPD 생성용 Template Prompt를 클립보드에 복사했습니다.");
    console.log("대상 이미지를 이 Prompt와 같이 첨부해 MPD를 산출하세요.");

    while (true) {
      const stepOneChoice = await askChoice(
        reader,
        "MPD 산출을 마쳤으면 Y, 취소하려면 N, Prompt를 다시 복사하려면 R을 입력하세요.",
      );
      if (stepOneChoice === "N") return "cancelled";
      if (stepOneChoice === "R") {
        copyFileToClipboard(workflow.mpdPrompt);
        console.log("[재복사] MPD 생성용 Template Prompt를 클립보드에 다시 복사했습니다.");
        continue;
      }
      break;
    }

    let retryMpdGeneration = false;
    while (true) {
      console.log("\n[2/4] 산출한 MPD의 YAML 코드 블록 전체를 클립보드에 복사하세요.");
      console.log(
        `Y를 누르면 원문을 보존하고 ${workflow.type} MPD Schema ${workflow.schemaVersion} 규격을 검사합니다.`,
      );
      const stepTwoChoice = await askChoice(
        reader,
        "클립보드 복사를 마쳤으면 Y, 취소하려면 N, MPD 생성을 다시 하려면 R을 입력하세요.",
      );
      if (stepTwoChoice === "N") return "cancelled";
      if (stepTwoChoice === "R") {
        retryMpdGeneration = true;
        break;
      }

      const clipboardStatus = saveClipboardMpd(mpdSource);
      if (clipboardStatus !== 0) {
        if (clipboardStatus === 10) console.log("\n[오류] 클립보드가 비어 있습니다.");
        else if (clipboardStatus === 11) {
          console.log("\n[오류] format: assetprompter_mpd로 시작하는 YAML을 찾지 못했습니다.");
        } else console.log(`\n[오류] 클립보드를 저장하지 못했습니다. 오류 코드: ${clipboardStatus}`);
        continue;
      }

      const generated = inspectGeneratedMpd(mpdSource);
      if (generated.format !== "assetprompter_mpd" || generated.type !== workflow.type) {
        console.log(
          `\n[오류] 선택한 Template type은 '${workflow.type}'이지만 클립보드 MPD type은 '${generated.type ?? "없음"}'입니다.`,
        );
        continue;
      }

      console.log(`\n현재 ${workflow.type} MPD Authoring Template 규격을 검사합니다.`);
      const validationStatus = runNodeScript(workflow.validator, [
        mpdSource,
        "--migrate",
        "--output",
        mpdOutput,
        "--template",
        workflow.templatePath,
      ]);
      if (validationStatus !== 0) {
        console.log("\n[오류] MPD가 현재 Authoring Template 규격 검사를 통과하지 못했습니다.");
        console.log("화면 오류를 확인한 뒤 결과를 다시 복사하거나 R로 MPD 생성을 다시 하세요.");
        continue;
      }
      return "completed";
    }

    if (retryMpdGeneration) {
      console.log("\n[재시도] MPD 생성 단계로 돌아갑니다.");
    }
  }
}

export async function runInteractive(workflow) {
  if (workflow.missing.length > 0) {
    throw new Error(
      `type '${workflow.type}'은 인식했지만 실행에 필요한 파일이 없습니다:\n- ${workflow.missing.join("\n- ")}`,
    );
  }

  mkdirSync(workflow.outputDirectory, { recursive: true });
  const mpdSource = join(workflow.outputDirectory, "MPD.source.yml");
  const mpdOutput = join(workflow.outputDirectory, "MPD.yml");
  const riInput = join(workflow.outputDirectory, "MPD.ri.yml");
  const riPromptOutput = join(workflow.outputDirectory, "RI.prompt.txt");
  const riOutput = join(workflow.outputDirectory, "RI.svg");
  const riRun = join(workflow.outputDirectory, "RI.run.json");
  const relaxedRiPrompt = join(workflow.outputDirectory, "RI.prompt.relaxed-1.txt");
  const reader = createInterface({ input: process.stdin, output: process.stdout });

  try {
    console.log(`\n[선택] ${workflow.type} / MPD Schema ${workflow.schemaVersion}`);
    console.log(`[작업 폴더] ${workflow.outputDirectory}`);

    while (true) {
      const mpdResult = await completeMpdPhase(workflow, reader, mpdSource, mpdOutput);
      if (mpdResult === "cancelled") {
        console.log("\n작업을 취소했습니다.");
        return 0;
      }

      console.log("\n검증을 통과한 MPD.yml을 저장했습니다.");
      console.log("모델 원문은 MPD.source.yml, 검사·변환 기록은 MPD.report.json에 남겼습니다.");
      console.log("\nRI 실행에 필요한 값만 MPD.ri.yml로 컴파일합니다.");
      if (runNodeScript(workflow.riCompiler, [mpdOutput, "--output", riInput]) !== 0) {
        throw new Error("RI 실행 입력을 만들지 못했습니다.");
      }
      if (workflow.riProviderRelaxation1) {
        const relaxedPrompt = renderRelaxedRiPrompt(
          readFileSync(workflow.riPrompt, "utf8"),
          readFileSync(riInput, "utf8"),
          readFileSync(workflow.riProviderRelaxation1, "utf8"),
          basename(workflow.riProviderRelaxation1),
        );
        writeFileSync(relaxedRiPrompt, relaxedPrompt, "utf8");
      }

      if (workflow.riMode === "source_assembly") {
        if (workflow.riAssembler) {
          console.log("\n[3/4] 검증된 MPD.ri.yml과 원본 Reference로 RI를 조립합니다.");
          if (runNodeScript(workflow.riAssembler, [
            riInput,
            "--output",
            riOutput,
            "--run-output",
            riRun,
            "--reference-root",
            dirname(here),
          ]) !== 0) {
            throw new Error("RI를 조립하지 못했습니다.");
          }
          console.log(`[RI] ${riOutput}`);
          console.log(`[Run] ${riRun}`);
        } else {
          console.log("\n[3/4] 원본 Reference를 채택하거나 원본 crop/Atlas를 조립하세요.");
          console.log(`[RI 조립 규격] ${workflow.riAssemblyTemplate}`);
          console.log(`[RI 조립 입력] ${riInput}`);
          console.log("조립 경로와 crop 좌표, 결과 해시와 승인 상태는 별도 RI Run에 기록하세요.");
          while (true) {
            const choice = await askChoice(reader, "조립과 기록을 마쳤으면 Y, 취소하려면 N, 경로를 다시 보려면 R을 입력하세요.");
            if (choice === "N") {
              console.log("\n작업을 취소했습니다.");
              return 0;
            }
            if (choice === "R") {
              console.log(`[RI 조립 규격] ${workflow.riAssemblyTemplate}`);
              console.log(`[RI 조립 입력] ${riInput}`);
              continue;
            }
            break;
          }
        }
      } else {
        copyRiPromptToClipboard(workflow.riPrompt, riInput, riPromptOutput);
        console.log("\n[3/4] 경량 RI 실행 입력을 포함한 RI 실행용 Template Prompt를 클립보드에 복사했습니다.");
        console.log(`[Prompt 저장] ${riPromptOutput}`);
        console.log("Reference와 Prompt를 해당 유형의 생성 모델, 조립 도구 또는 작업자에게 전달하세요.");
        let riCandidate = null;
        while (true) {
          const choices = workflow.riProviderRelaxation1 ? ["Y", "N", "R", "L"] : ["Y", "N", "R"];
          const stepThreeChoice = await askChoice(
            reader,
            workflow.riProviderRelaxation1
              ? "생성된 RI 이미지를 클립보드에 복사한 뒤 저장하려면 Y, 취소하려면 N, 정확 Prompt를 다시 복사하려면 R, 정확 입력이 5회 모두 실패한 뒤 한 단계 완화하려면 L을 입력하세요."
              : "생성된 RI 이미지를 클립보드에 복사한 뒤 저장하려면 Y, 취소하려면 N, Prompt를 다시 복사하려면 R을 입력하세요.",
            choices,
          );
          if (stepThreeChoice === "N") {
            console.log("\n작업을 취소했습니다.");
            return 0;
          }
          if (stepThreeChoice === "R") {
            copyRiPromptToClipboard(workflow.riPrompt, riInput, riPromptOutput);
            console.log("[재복사] RI 실행용 Template Prompt를 클립보드에 다시 복사했습니다.");
            continue;
          }
          if (stepThreeChoice === "L") {
            copyFileToClipboard(relaxedRiPrompt);
            console.log("[한 단계 완화] RI.prompt.relaxed-1.txt를 복사했습니다. 정확 입력 5회 실패 뒤에만 사용하세요.");
            continue;
          }
          if (stepThreeChoice === "Y") {
            const candidatePath = nextRiCandidatePath(workflow.outputDirectory);
            const clipboardStatus = saveClipboardImage(candidatePath);
            if (clipboardStatus !== 0) {
              console.log("\n[오류] 클립보드에서 RI 이미지를 찾거나 저장하지 못했습니다.");
              console.log("이미지 자체를 다시 복사한 뒤 Y를 누르세요. Prompt나 이미지 주소만 복사하면 저장되지 않습니다.");
              continue;
            }
            riCandidate = candidatePath;
            console.log(`[RI 후보 저장] ${riCandidate}`);
            break;
          }
        }

        console.log(`[확인할 RI 후보] ${riCandidate}`);
      }

      console.log("\n[4/4] 원본 Reference와 결과물을 나란히 놓고 결과물이 제대로 나왔는지 확인하세요.");
      const finalChoice = await askChoice(
        reader,
        "확인을 마쳤으면 Y, 취소하려면 N, 같은 Template으로 처음부터 다시 하려면 R을 입력하세요.",
      );
      if (finalChoice === "R") {
        console.log("\n[재시작] 같은 Template으로 처음부터 다시 시작합니다.");
        continue;
      }
      if (finalChoice === "N") console.log("\n작업을 취소했습니다.");
      else {
        console.log("\n작업을 완료했습니다.");
        if (openOutputDirectory(workflow.outputDirectory) !== 0) {
          console.log(`[주의] 작업 폴더를 자동으로 열지 못했습니다: ${workflow.outputDirectory}`);
        }
      }
      return 0;
    }
  } finally {
    reader.close();
  }
}

function parseVerificationArguments(args) {
  const templatePath = args[1];
  if (!templatePath || templatePath.startsWith("-")) {
    throw new Error("--verify 뒤에 MPD Authoring Template 경로가 필요합니다.");
  }

  const options = { templatePath, mpdPath: null, outputDirectory: null };
  for (let index = 2; index < args.length; index += 1) {
    const option = args[index];
    if (option !== "--mpd" && option !== "--output") {
      throw new Error(`알 수 없는 --verify 옵션입니다: ${option}`);
    }
    index += 1;
    if (!args[index]) throw new Error(`${option} 뒤에 경로가 필요합니다.`);
    if (option === "--mpd") options.mpdPath = args[index];
    else options.outputDirectory = args[index];
  }
  return options;
}

async function runCli(args) {
  if (args.length === 0) {
    const workflow = await askWorkflowFromConsole();
    return workflow ? runInteractive(workflow) : 0;
  }

  if (args[0] === "--verify") {
    const options = parseVerificationArguments(args);
    const workflow = resolveWorkflow(options.templatePath, here);
    const report = verifyWorkflow(workflow, options);
    console.log(`\n[PASS] ${workflow.type} MPD-RI 자동 검증을 통과했습니다.`);
    console.log(`[보고서] ${report.outputs.verificationReport}`);
    if (report.checks.ri_assembled) {
      console.log("RI는 Helper가 조립했으며 결과 이미지의 시각적 정확성은 검사하지 않았습니다.");
    } else {
      console.log("RI 이미지 생성·조립과 결과 이미지의 시각적 정확성은 검사하지 않았습니다.");
    }
    return 0;
  }

  const inspectOnly = args[0] === "--inspect";
  const templatePath = inspectOnly ? args[1] : args[0];
  if (!templatePath || args.length !== (inspectOnly ? 2 : 1)) {
    throw new Error(
      "사용법: node mpd-ri-helper.mjs [--inspect | --verify] <templates 안의 *-mpd-authoring-template.md>",
    );
  }
  const workflow = resolveWorkflow(templatePath, here);
  if (inspectOnly) {
    console.log(JSON.stringify(workflow, null, 2));
    return workflow.missing.length === 0 ? 0 : 2;
  }
  return runInteractive(workflow);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli(process.argv.slice(2))
    .then((status) => {
      process.exitCode = status;
    })
    .catch((error) => {
      console.error(`\n[오류] ${error.message}`);
      process.exitCode = 1;
    });
}
