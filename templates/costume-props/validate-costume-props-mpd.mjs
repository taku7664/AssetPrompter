#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const JS_YAML_VERSION = "5.4.2";
const KINDS = ["count", "anatomical_side", "count_and_side", "layer_relation", "hidden_attachment", "mutually_exclusive_variant", "prop_relationship", "material", "color"];
const SIDES = ["left", "right", "bilateral", "center", "none", "unknown"];
const VIEWS = ["front", "three_quarter_front", "side", "three_quarter_back", "back", "detail", "sheet", "unknown"];
const STATES = ["observed", "user_provided", "inferred", "unknown"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function issue(code, path, message) {
  return { code, path, message };
}

function nonempty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function positiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

export function parseYamlText(text, label = "YAML") {
  const command = process.platform === "win32" ? "cmd.exe" : "npx";
  const args = process.platform === "win32"
    ? ["/d", "/s", "/c", `npx --yes js-yaml@${JS_YAML_VERSION}`]
    : ["--yes", `js-yaml@${JS_YAML_VERSION}`];
  const result = spawnSync(command, args, {
    input: text.replace(/^\uFEFF/, "").trim(),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw new Error(`${label}을 읽는 도구를 실행하지 못했습니다: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${label}을 YAML로 읽지 못했습니다: ${(result.stderr || result.stdout || "알 수 없는 오류").trim()}`);
  }
  return JSON.parse(result.stdout);
}

export function extractTemplateSchema(text, label = "Costume Authoring Template") {
  const pattern = /<!--\s*assetprompter-schema-(root|path:\s*([^\r\n]*?))\s*-->\s*```ya?ml\s*\n([\s\S]*?)\n```/gi;
  const blocks = [...text.replace(/\r\n/g, "\n").matchAll(pattern)];
  if (blocks.length !== 5 || blocks[0][1] !== "root") {
    throw new Error(`${label}에는 root와 네 배열 항목 Schema 블록이 필요합니다.`);
  }
  const parsed = parseYamlText(blocks.map((block) => block[3]).join("\n---\n"), label);
  const documents = Array.isArray(parsed) ? parsed : [parsed];
  const arrays = new Map();
  blocks.slice(1).forEach((block, index) => {
    const path = block[2]?.trim();
    const items = documents[index + 1];
    if (!path?.endsWith("[]") || !Array.isArray(items) || items.length !== 1 || !isObject(items[0])) {
      throw new Error(`${label}의 배열 항목 규격을 읽지 못했습니다: ${path ?? "빈 경로"}`);
    }
    arrays.set(path.slice(0, -2), items[0]);
  });
  if (!isObject(documents[0]) || arrays.size !== 4) throw new Error(`${label}의 Schema 구성이 잘못됐습니다.`);
  return { root: documents[0], arrays };
}

let cachedSchema;
function defaultSchema() {
  cachedSchema ??= extractTemplateSchema(readFileSync(join(here, "costume-props-mpd-authoring-template.md"), "utf8"));
  return cachedSchema;
}

function checkShape(value, example, path, errors) {
  if (!isObject(value)) {
    errors.push(issue("type_mismatch", path, "객체여야 합니다."));
    return;
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(example, key)) errors.push(issue("unknown_field", `${path}.${key}`, "현재 MPD Schema에 없는 필드입니다."));
  }
  for (const [key, shape] of Object.entries(example)) {
    if (!Object.hasOwn(value, key)) errors.push(issue("missing_field", `${path}.${key}`, "필드가 없습니다."));
    else if (isObject(shape)) checkShape(value[key], shape, `${path}.${key}`, errors);
    else if (Array.isArray(shape) && !Array.isArray(value[key])) {
      errors.push(issue("type_mismatch", `${path}.${key}`, "목록이어야 합니다."));
    }
  }
}

function atPath(root, path) {
  if (typeof path !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*|\[\d+\])*$/.test(path)) return undefined;
  const parts = path.match(/[^.[\]]+|\[\d+\]/g) ?? [];
  let value = root;
  for (const part of parts) {
    const key = part.startsWith("[") ? Number(part.slice(1, -1)) : part;
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

export function validateCostumeMpd(document, { schema = defaultSchema(), allowEmptyReferences = false } = {}) {
  const errors = [];
  const warnings = [];
  if (!isObject(document)) return { errors: [issue("root_type", "$", "MPD 최상위 값은 객체여야 합니다.")], warnings };
  checkShape(document, schema.root, "$", errors);
  for (const [path, example] of schema.arrays) {
    const items = atPath(document, path);
    if (!Array.isArray(items)) continue;
    items.forEach((item, index) => checkShape(item, example, `${path}[${index}]`, errors));
  }
  if (document.format !== "assetprompter_mpd") errors.push(issue("invalid_format", "format", "assetprompter_mpd여야 합니다."));
  if (document.type !== "costume_props") errors.push(issue("invalid_type", "type", "costume_props여야 합니다."));
  if (document.schema_version !== "0.6") errors.push(issue("schema_version_mismatch", "schema_version", "0.6이어야 합니다."));
  const templateSkeleton = allowEmptyReferences && JSON.stringify(document) === JSON.stringify(schema.root);
  if (!nonempty(document.id) && !(templateSkeleton && document.id === null)) {
    errors.push(issue("invalid_id", "id", "실제 MPD에는 고정 식별자가 필요합니다."));
  }
  if (!positiveInteger(document.version)) errors.push(issue("invalid_version", "version", "양의 정수여야 합니다."));
  if (!positiveInteger(document.mpd_number)) errors.push(issue("invalid_mpd_number", "mpd_number", "양의 정수여야 합니다."));
  if (document.name !== null && !nonempty(document.name)) errors.push(issue("invalid_name", "name", "문자열 또는 null이어야 합니다."));

  const references = Array.isArray(document.references) ? document.references : [];
  if (references.length === 0 && !templateSkeleton) errors.push(issue("missing_reference", "references", "원본 Reference가 한 장 이상 필요합니다."));
  const referenceIds = new Set();
  references.forEach((reference, index) => {
    if (!isObject(reference)) return;
    const base = `references[${index}]`;
    if (reference.image_number !== index + 1) errors.push(issue("image_number_order", `${base}.image_number`, "실제 첨부 순서대로 1부터 번호를 붙여야 합니다."));
    if (!nonempty(reference.id)) errors.push(issue("invalid_reference_id", `${base}.id`, "Reference ID가 필요합니다."));
    else if (referenceIds.has(reference.id)) errors.push(issue("duplicate_reference_id", `${base}.id`, "Reference ID가 중복됐습니다."));
    else referenceIds.add(reference.id);
    if (reference.path !== null && (
      !nonempty(reference.path)
      || isAbsolute(reference.path)
      || /^[A-Za-z]:[\\/]/.test(reference.path)
      || reference.path.split(/[\\/]/).includes("..")
    )) {
      errors.push(issue("invalid_reference_path", `${base}.path`, "프로젝트 상대 경로 또는 null이어야 합니다."));
    }
    if (reference.sha256 !== null && !(typeof reference.sha256 === "string" && /^[a-f0-9]{64}$/i.test(reference.sha256))) {
      errors.push(issue("invalid_sha256", `${base}.sha256`, "SHA-256은 64자리 16진수 또는 null이어야 합니다."));
    }
    if (reference.role !== "costume_visual_source") errors.push(issue("invalid_reference_role", `${base}.role`, "costume_visual_source여야 합니다."));
    if (!Array.isArray(reference.observed_views) || reference.observed_views.length === 0 || reference.observed_views.some((view) => !VIEWS.includes(view))) {
      errors.push(issue("invalid_view", `${base}.observed_views`, "허용된 관찰 시점 목록이어야 합니다."));
    }
    if (!Array.isArray(reference.use_for) || reference.use_for.length === 0 || reference.use_for.some((scope) => !nonempty(scope))) {
      errors.push(issue("invalid_use_for", `${base}.use_for`, "참조 용도 문자열 목록이어야 합니다."));
    }
  });

  const clarifications = Array.isArray(document.costume_set?.clarifications) ? document.costume_set.clarifications : [];
  clarifications.forEach((item, index) => {
    if (!isObject(item)) return;
    const base = `costume_set.clarifications[${index}]`;
    if (!KINDS.includes(item.kind)) errors.push(issue("invalid_kind", `${base}.kind`, "지원하지 않는 보완 정보 종류입니다."));
    if (!nonempty(item.target)) errors.push(issue("invalid_target", `${base}.target`, "대상 식별자가 필요합니다."));
    if (["count", "count_and_side"].includes(item.kind) && !positiveInteger(item.count)) errors.push(issue("count_required", `${base}.count`, "정확한 총개수가 필요합니다."));
    else if (item.count !== null && !positiveInteger(item.count)) errors.push(issue("invalid_count", `${base}.count`, "양의 정수 또는 null이어야 합니다."));
    if (item.anatomical_side !== null && !SIDES.includes(item.anatomical_side)) errors.push(issue("invalid_side", `${base}.anatomical_side`, "허용된 해부학적 좌우 값이어야 합니다."));
    if (["anatomical_side", "count_and_side"].includes(item.kind) && !SIDES.filter((side) => side !== "unknown").includes(item.anatomical_side)) {
      errors.push(issue("side_required", `${base}.anatomical_side`, "확정한 해부학적 좌우가 필요합니다. 모르면 unknowns에 남깁니다."));
    }
    if (item.count === 1 && item.anatomical_side === "bilateral") {
      errors.push(issue("count_side_conflict", base, "총개수 1과 양쪽 부품 표기가 충돌합니다."));
    }
    for (const field of ["related_target", "relationship"]) {
      if (item[field] !== null && !nonempty(item[field])) {
        errors.push(issue("invalid_relation_value", `${base}.${field}`, "관계 대상과 종류는 문자열 또는 null이어야 합니다."));
      }
    }
    if (["layer_relation", "hidden_attachment", "prop_relationship"].includes(item.kind)) {
      if (!nonempty(item.related_target) || !nonempty(item.relationship)) errors.push(issue("relation_required", base, "관계의 다른 대상과 관계 종류가 필요합니다."));
    }
    if (item.kind === "layer_relation" && !["over", "under", "inside", "outside"].includes(item.relationship)) {
      errors.push(issue("invalid_layer_relation", `${base}.relationship`, "레이어 관계는 over, under, inside, outside 중 하나여야 합니다."));
    }
    if (!Array.isArray(item.mutually_exclusive_with) || item.mutually_exclusive_with.some((value) => !nonempty(value))) {
      errors.push(issue("invalid_exclusions", `${base}.mutually_exclusive_with`, "변형 식별자 목록이어야 합니다."));
    }
    if (item.kind === "mutually_exclusive_variant" && item.mutually_exclusive_with?.length === 0) {
      errors.push(issue("exclusions_required", `${base}.mutually_exclusive_with`, "함께 쓰지 않는 변형 식별자가 필요합니다."));
    }
    for (const field of ["material", "color"]) {
      if (item[field] !== null && !nonempty(item[field])) errors.push(issue("invalid_value", `${base}.${field}`, "문자열 또는 null이어야 합니다."));
      if (item.kind === field && !nonempty(item[field])) errors.push(issue("value_required", `${base}.${field}`, "사용자가 확정한 값이 필요합니다."));
    }
  });

  const evidence = Array.isArray(document.evidence) ? document.evidence : [];
  evidence.forEach((entry, index) => {
    if (!isObject(entry)) return;
    const base = `evidence[${index}]`;
    if (!nonempty(entry.path) || !/^(?:id|name|mpd_number|references\[\d+\](?:\.[A-Za-z_][A-Za-z0-9_]*)?|costume_set\.clarifications\[\d+\](?:\.[A-Za-z_][A-Za-z0-9_]*)?)$/.test(entry.path) || atPath(document, entry.path) === undefined) {
      errors.push(issue("invalid_evidence_path", `${base}.path`, "실제 MPD 값이나 보완 정보 경로여야 합니다."));
    }
    if (!STATES.includes(entry.state)) errors.push(issue("invalid_evidence_state", `${base}.state`, "근거 상태가 잘못됐습니다."));
    if (!["high", "medium", "low"].includes(entry.confidence)) errors.push(issue("invalid_confidence", `${base}.confidence`, "신뢰도는 high, medium, low 중 하나여야 합니다."));
    if (!Array.isArray(entry.source_reference_ids)) errors.push(issue("invalid_evidence_sources", `${base}.source_reference_ids`, "Reference ID 목록이어야 합니다."));
    else {
      if (entry.state === "observed" && entry.source_reference_ids.length === 0) {
        errors.push(issue("observed_source_required", `${base}.source_reference_ids`, "관찰한 값에는 원본 Reference가 필요합니다."));
      }
      for (const id of entry.source_reference_ids) if (!referenceIds.has(id)) errors.push(issue("unknown_reference", `${base}.source_reference_ids`, `Reference '${id}'를 찾지 못했습니다.`));
    }
    if (entry.note !== null && !nonempty(entry.note)) errors.push(issue("invalid_note", `${base}.note`, "짧은 근거 또는 null이어야 합니다."));
  });
  clarifications.forEach((item, index) => {
    const path = `costume_set.clarifications[${index}]`;
    const sources = evidence.filter((entry) => typeof entry?.path === "string" && (entry.path === path || entry.path.startsWith(`${path}.`)));
    if (sources.length === 0) errors.push(issue("missing_evidence", path, "보완 정보에는 근거 항목이 필요합니다."));
    if (["hidden_attachment", "material", "color"].includes(item?.kind) && sources.some((entry) => entry.state !== "user_provided")) {
      errors.push(issue("user_source_required", path, "이 보완 정보는 사용자가 확정한 값으로만 기록합니다."));
    }
  });
  const unknowns = Array.isArray(document.unknowns) ? document.unknowns : [];
  unknowns.forEach((entry, index) => {
    if (!isObject(entry)) return;
    if (!nonempty(entry.target) || !nonempty(entry.reason)) errors.push(issue("invalid_unknown", `unknowns[${index}]`, "미확정 대상과 이유가 필요합니다."));
  });
  return { errors, warnings };
}

function yamlScalar(value) {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value) && value.length === 0) return "[]";
  if (isObject(value) && Object.keys(value).length === 0) return "{}";
  throw new Error("지원하지 않는 YAML 값입니다.");
}

function yamlLines(value, indent = 0) {
  const pad = " ".repeat(indent);
  if (Array.isArray(value)) return value.flatMap((item) => {
    if (item === null || typeof item !== "object" || Object.keys(item).length === 0) return [`${pad}- ${yamlScalar(item)}`];
    return [`${pad}-`, ...yamlLines(item, indent + 2)];
  });
  if (isObject(value)) return Object.entries(value).flatMap(([key, child]) => {
    const label = /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) ? key : JSON.stringify(key);
    if (child === null || typeof child !== "object" || Object.keys(child).length === 0) return [`${pad}${label}: ${yamlScalar(child)}`];
    return [`${pad}${label}:`, ...yamlLines(child, indent + 2)];
  });
  return [`${pad}${yamlScalar(value)}`];
}

export function serializeYaml(value) {
  return `${yamlLines(value).join("\n")}\n`;
}

function parseArguments(args) {
  const options = { input: null, output: null, template: join(here, "costume-props-mpd-authoring-template.md"), migrate: false, allowEmptyTemplate: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--help" || value === "-h") options.help = true;
    else if (value === "--migrate") options.migrate = true;
    else if (value === "--check") options.migrate = false;
    else if (value === "--allow-empty-template") options.allowEmptyTemplate = true;
    else if (value === "--output" || value === "--template") {
      index += 1;
      if (!args[index]) throw new Error(`${value} 뒤에 경로가 필요합니다.`);
      options[value === "--output" ? "output" : "template"] = args[index];
    } else if (value.startsWith("-")) throw new Error(`알 수 없는 옵션입니다: ${value}`);
    else if (!options.input) options.input = value;
    else throw new Error("입력 파일은 하나만 지정할 수 있습니다.");
  }
  if (!options.input && !options.help) throw new Error("Costume MPD 파일 경로가 필요합니다.");
  if (options.output && !options.migrate) throw new Error("--output은 --migrate와 함께 사용해야 합니다.");
  if (options.input && options.migrate && !options.output) {
    const extension = extname(options.input);
    options.output = extension ? `${options.input.slice(0, -extension.length)}.migrated${extension}` : `${options.input}.migrated.yml`;
  }
  return options;
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    if (options.help) {
      console.log("node validate-costume-props-mpd.mjs MPD.yml --check | --migrate [--output 결과.yml]");
      return 0;
    }
    const inputPath = resolve(options.input);
    const templatePath = resolve(options.template);
    if (!existsSync(inputPath)) throw new Error(`MPD 파일을 찾지 못했습니다: ${inputPath}`);
    if (!existsSync(templatePath)) throw new Error(`Template 파일을 찾지 못했습니다: ${templatePath}`);
    const schema = extractTemplateSchema(readFileSync(templatePath, "utf8"), templatePath);
    const document = parseYamlText(readFileSync(inputPath, "utf8"), inputPath);
    const validation = validateCostumeMpd(document, { schema, allowEmptyReferences: options.allowEmptyTemplate });
    if (options.migrate) {
      const outputPath = resolve(options.output);
      if (outputPath === inputPath) throw new Error("MPD 원본을 덮어쓸 수 없습니다.");
      const extension = extname(outputPath);
      const reportPath = `${extension ? outputPath.slice(0, -extension.length) : outputPath}.report.json`;
      writeFileSync(reportPath, `${JSON.stringify({ source_schema_version: document?.schema_version ?? null, target_schema_version: "0.6", added_paths: [], removed_paths: [], converted_paths: [], errors: validation.errors }, null, 2)}\n`, "utf8");
      if (validation.errors.length === 0) writeFileSync(outputPath, serializeYaml(document), "utf8");
    }
    for (const error of validation.errors) console.error(`[오류] ${error.path}: ${error.message} (${error.code})`);
    if (validation.errors.length > 0) return 1;
    console.log("[PASS] Costume & Props MPD 0.6 형식과 구조 관계를 검사했습니다.");
    console.log("Reference 이미지의 내용과 RI 채택 적합성은 검사하지 않았습니다.");
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = runCli(process.argv.slice(2));
}
