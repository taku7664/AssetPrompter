#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const JS_YAML_VERSION = "5.4.2";
const CURRENT_SCHEMA_VERSION = "0.3";
const STYLE_SCOPES = new Set([
  "linework",
  "shape_simplification",
  "coloring",
  "shading",
  "palette",
  "material_rendering",
  "surface_texture",
]);
const here = dirname(fileURLToPath(import.meta.url));

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function clone(value) {
  return structuredClone(value);
}

function issue(code, path, message) {
  return { code, path, message };
}

function getAtPath(root, path) {
  let current = root;
  for (const part of path.split(".")) {
    if (!isPlainObject(current) || !hasOwn(current, part)) return { exists: false };
    current = current[part];
  }
  return { exists: true, value: current };
}

function compareVersions(left, right) {
  const parse = (value) => typeof value === "string" && /^\d+(?:\.\d+)*$/.test(value)
    ? value.split(".").map(Number)
    : null;
  const leftParts = parse(left);
  const rightParts = parse(right);
  if (!leftParts || !rightParts) return null;
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

export function stripOuterCodeFence(text) {
  const normalized = text.replace(/^\uFEFF/, "").trim();
  const match = normalized.match(/^```(?:yaml|yml)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/i);
  return match ? match[1] : normalized;
}

export function parseYamlText(text, label = "YAML") {
  const command = process.platform === "win32" ? "cmd.exe" : "npx";
  const args = process.platform === "win32"
    ? ["/d", "/s", "/c", `npx --yes js-yaml@${JS_YAML_VERSION}`]
    : ["--yes", `js-yaml@${JS_YAML_VERSION}`];
  const result = spawnSync(command, args, {
    input: stripOuterCodeFence(text),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) {
    throw new Error(`${label}을 읽는 도구를 실행하지 못했습니다: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "알 수 없는 오류").trim();
    throw new Error(`${label}을 YAML로 읽지 못했습니다: ${detail}`);
  }
  return JSON.parse(result.stdout);
}

export function extractCanonicalYaml(promptText) {
  const lines = promptText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => /^format:\s*assetprompter_mpd\s*$/.test(line));
  if (start < 0) throw new Error("Prompt에서 Style MPD YAML 골격을 찾지 못했습니다.");
  const remaining = lines.slice(start);
  const end = remaining.findIndex((line, index) => index > 0 && /^```\s*$/.test(line));
  return `${(end < 0 ? remaining : remaining.slice(0, end)).join("\n").trim()}\n`;
}

function mergeExampleShapes(left, right) {
  if (left === undefined) return clone(right);
  if (!isPlainObject(left) || !isPlainObject(right)) return clone(left);
  const output = clone(left);
  for (const [key, value] of Object.entries(right)) {
    output[key] = hasOwn(output, key) ? mergeExampleShapes(output[key], value) : clone(value);
  }
  return output;
}

export function extractTemplateSchema(templateText, label = "Authoring Template") {
  const normalized = templateText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const pattern = /<!--\s*assetprompter-schema-(root|path:\s*([^\r\n]*?))\s*-->\s*```ya?ml\s*\n([\s\S]*?)\n```/gi;
  const blocks = [...normalized.matchAll(pattern)].map((match) => ({
    kind: match[1].toLowerCase().startsWith("root") ? "root" : "path",
    path: match[2]?.trim() ?? null,
    yaml: match[3].trim(),
  }));
  if (!blocks.some((block) => block.kind === "root")) {
    throw new Error(`${label}에서 assetprompter-schema-root 블록을 찾지 못했습니다.`);
  }
  const parsed = parseYamlText(blocks.map((block) => block.yaml).join("\n---\n"), label);
  const documents = blocks.length === 1 ? [parsed] : parsed;
  let root = null;
  const arrayItems = new Map();
  blocks.forEach((block, index) => {
    const value = documents[index];
    if (block.kind === "root") {
      root = value;
      return;
    }
    if (!block.path?.endsWith("[]") || !Array.isArray(value) || value.length === 0) {
      throw new Error(`${label}의 ${block.path ?? "빈 경로"} 블록은 항목이 든 목록이어야 합니다.`);
    }
    const path = block.path.slice(0, -2);
    arrayItems.set(path, mergeExampleShapes(arrayItems.get(path), value[0]));
  });
  if (!isPlainObject(root)) throw new Error(`${label}의 Schema root는 객체여야 합니다.`);
  return { root, arrayItems };
}

function defaultFromCanonical(value) {
  if (Array.isArray(value)) return [];
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, defaultFromCanonical(child)]),
    );
  }
  if (typeof value === "string" && /^\{[^{}]+\}$/.test(value)) return null;
  return clone(value);
}

function defaultFromExample(value) {
  if (Array.isArray(value)) return [];
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, defaultFromExample(child)]),
    );
  }
  return null;
}

function recordRemoval(report, path, value) {
  report.removed_paths.push(path);
  report.removed_fields.push({ path, value: clone(value) });
}

function stripUnknownFields(value, schemaValue, schema, report, path = []) {
  if (isPlainObject(value) && isPlainObject(schemaValue)) {
    for (const key of Object.keys(value)) {
      const childPath = [...path, key];
      if (!hasOwn(schemaValue, key)) {
        recordRemoval(report, childPath.join("."), value[key]);
        delete value[key];
      } else {
        stripUnknownFields(value[key], schemaValue[key], schema, report, childPath);
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    const pathText = path.join(".");
    const itemSchema = schema.arrayItems.get(pathText);
    if (!itemSchema) return;
    value.forEach((item, index) => {
      stripUnknownFields(item, itemSchema, schema, report, [`${pathText}[${index}]`]);
    });
  }
}

function mergeCanonicalShape(canonical, source, report, path = []) {
  if (isPlainObject(canonical)) {
    if (!isPlainObject(source)) {
      report.type_conflicts.push(path.join(".") || "$");
      return clone(source);
    }
    const output = {};
    for (const [key, canonicalValue] of Object.entries(canonical)) {
      const childPath = [...path, key];
      if (hasOwn(source, key)) {
        output[key] = mergeCanonicalShape(canonicalValue, source[key], report, childPath);
      } else {
        output[key] = defaultFromCanonical(canonicalValue);
        report.added_paths.push(childPath.join("."));
      }
    }
    return output;
  }
  if (Array.isArray(canonical) && !Array.isArray(source)) {
    report.type_conflicts.push(path.join(".") || "$");
  }
  return clone(source);
}

function applyArrayItemDefaults(document, schema, report) {
  for (const [path, itemSchema] of schema.arrayItems) {
    const current = getAtPath(document, path);
    if (!current.exists || !Array.isArray(current.value)) continue;
    current.value.forEach((item, index) => {
      if (!isPlainObject(item)) return;
      for (const [key, value] of Object.entries(itemSchema)) {
        if (!hasOwn(item, key)) {
          item[key] = defaultFromExample(value);
          report.added_paths.push(`${path}[${index}].${key}`);
        }
      }
    });
  }
}

function prepareLegacyStyle(document, report) {
  if (!Array.isArray(document.references)) return;
  document.references.forEach((reference, index) => {
    if (!isPlainObject(reference)) return;
    if (!hasOwn(reference, "image_number")) {
      reference.image_number = index + 1;
      report.added_paths.push(`references[${index}].image_number`);
    }
    if (!hasOwn(reference, "crop_box_normalized")) {
      reference.crop_box_normalized = { x: 0, y: 0, width: 1, height: 1 };
      report.added_paths.push(`references[${index}].crop_box_normalized`);
    }
  });
}

export function migrateStyleMpd(source, schemaOrRoot) {
  const schema = schemaOrRoot?.root ? schemaOrRoot : { root: schemaOrRoot, arrayItems: new Map() };
  const report = {
    from_schema_version: source?.schema_version ?? null,
    to_schema_version: CURRENT_SCHEMA_VERSION,
    added_paths: [],
    removed_paths: [],
    removed_fields: [],
    type_conflicts: [],
    errors: [],
  };
  if (!isPlainObject(source)) {
    report.errors.push(issue("invalid_root", "$", "Style MPD의 최상위 값은 객체여야 합니다."));
    return { document: source, report };
  }
  const versionOrder = compareVersions(source.schema_version, CURRENT_SCHEMA_VERSION);
  if (versionOrder === null) {
    report.errors.push(issue("invalid_schema_version", "schema_version", "숫자와 점으로 된 문자열이어야 합니다."));
  } else if (versionOrder > 0) {
    report.errors.push(issue("newer_schema_version", "schema_version", "현재 Validator보다 높은 버전은 낮추지 않습니다."));
    return { document: clone(source), report };
  }

  const document = clone(source);
  prepareLegacyStyle(document, report);
  stripUnknownFields(document, schema.root, schema, report);
  const migrated = mergeCanonicalShape(schema.root, document, report);
  applyArrayItemDefaults(migrated, schema, report);
  if (versionOrder !== null && versionOrder <= 0) migrated.schema_version = CURRENT_SCHEMA_VERSION;
  for (const path of report.type_conflicts) {
    report.errors.push(issue("type_conflict", path, "현재 Template 구조와 타입이 달라 자동으로 바꾸지 않았습니다."));
  }
  return { document: migrated, report };
}

function validateStructure(document, canonical, errors, path = []) {
  if (isPlainObject(canonical)) {
    if (!isPlainObject(document)) {
      errors.push(issue("type_mismatch", path.join(".") || "$", "객체여야 합니다."));
      return;
    }
    for (const [key, canonicalValue] of Object.entries(canonical)) {
      const childPath = [...path, key];
      if (!hasOwn(document, key)) {
        errors.push(issue("missing_field", childPath.join("."), "필수 필드가 없습니다."));
      } else {
        validateStructure(document[key], canonicalValue, errors, childPath);
      }
    }
    return;
  }
  if (Array.isArray(canonical) && !Array.isArray(document)) {
    errors.push(issue("type_mismatch", path.join("."), "목록이어야 합니다."));
  }
}

function validateArrayItems(document, schema, errors) {
  for (const [path, itemSchema] of schema.arrayItems) {
    const current = getAtPath(document, path);
    if (!current.exists || !Array.isArray(current.value)) continue;
    current.value.forEach((item, index) => {
      validateStructure(item, itemSchema, errors, [`${path}[${index}]`]);
    });
  }
}

function duplicates(values) {
  const seen = new Set();
  const repeated = new Set();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return [...repeated];
}

function isValidCrop(crop) {
  if (!isPlainObject(crop)) return false;
  const { x, y, width, height } = crop;
  return [x, y, width, height].every(Number.isFinite)
    && x >= 0 && y >= 0 && width > 0 && height > 0
    && x + width <= 1 && y + height <= 1;
}

function validateScopeList(values, path, errors) {
  if (!Array.isArray(values)) return;
  for (const scope of values) {
    if (!STYLE_SCOPES.has(scope)) {
      errors.push(issue("unsupported_style_scope", path, `지원하지 않는 Style 범위입니다: ${scope}`));
    }
  }
  for (const scope of duplicates(values)) {
    errors.push(issue("duplicate_style_scope", path, `Style 범위 '${scope}'가 중복됩니다.`));
  }
}

export function validateStyleMpd(document, schemaOrRoot) {
  const schema = schemaOrRoot?.root ? schemaOrRoot : { root: schemaOrRoot, arrayItems: new Map() };
  const errors = [];
  const warnings = [];
  validateStructure(document, schema.root, errors);
  validateArrayItems(document, schema, errors);
  if (!isPlainObject(document)) return { errors, warnings };

  if (document.format !== "assetprompter_mpd") {
    errors.push(issue("invalid_format", "format", "assetprompter_mpd여야 합니다."));
  }
  if (document.type !== "style") errors.push(issue("invalid_type", "type", "style이어야 합니다."));
  if (typeof document.schema_version !== "string") {
    errors.push(issue("invalid_schema_version", "schema_version", "문자열이어야 합니다."));
  } else {
    const versionOrder = compareVersions(document.schema_version, CURRENT_SCHEMA_VERSION);
    if (versionOrder === null) {
      errors.push(issue("invalid_schema_version", "schema_version", "숫자와 점으로 된 문자열이어야 합니다."));
    } else if (versionOrder > 0) {
      errors.push(issue("newer_schema_version", "schema_version", "현재 Validator보다 높은 버전입니다."));
    }
  }
  if (!Number.isInteger(document.version) || document.version < 1) {
    errors.push(issue("invalid_version", "version", "1 이상의 정수여야 합니다."));
  }

  const references = Array.isArray(document.references) ? document.references : [];
  const imageNumbers = references.map((item) => item?.image_number);
  const referenceIds = references.map((item) => item?.id).filter((value) => typeof value === "string");
  const priorities = references.map((item) => item?.priority);
  for (const value of duplicates(imageNumbers)) {
    errors.push(issue("duplicate_image_number", "references", `image_number '${value}'가 중복됩니다.`));
  }
  const sortedImageNumbers = [...imageNumbers].sort((left, right) => left - right);
  const expectedImageNumbers = references.map((_, index) => index + 1);
  if (references.length > 0 && JSON.stringify(sortedImageNumbers) !== JSON.stringify(expectedImageNumbers)) {
    errors.push(issue("non_contiguous_image_numbers", "references", "image_number는 1부터 빠짐없이 이어져야 합니다."));
  }
  references.forEach((reference, index) => {
    if (reference?.image_number !== index + 1) {
      errors.push(issue("reference_order", `references[${index}].image_number`, "실제 목록 순서와 image_number가 같아야 합니다."));
    }
  });
  for (const id of duplicates(referenceIds)) {
    errors.push(issue("duplicate_reference_id", "references", `Reference ID '${id}'가 중복됩니다.`));
  }
  for (const priority of duplicates(priorities)) {
    errors.push(issue("duplicate_priority", "references", `priority '${priority}'가 중복됩니다.`));
  }

  const assignedScopes = new Set();
  references.forEach((reference, index) => {
    const path = `references[${index}]`;
    if (!Number.isInteger(reference?.image_number) || reference.image_number < 1) {
      errors.push(issue("invalid_image_number", `${path}.image_number`, "1 이상의 정수여야 합니다."));
    }
    if (typeof reference?.id !== "string" || reference.id.length === 0) {
      errors.push(issue("invalid_reference_id", `${path}.id`, "비어 있지 않은 문자열이어야 합니다."));
    }
    if (reference?.role !== "style_visual_source") {
      errors.push(issue("invalid_reference_role", `${path}.role`, "style_visual_source여야 합니다."));
    }
    if (reference?.path !== null
      && (typeof reference?.path !== "string" || reference.path.length === 0)) {
      errors.push(issue("invalid_reference_path", `${path}.path`, "비어 있지 않은 문자열 또는 null이어야 합니다."));
    }
    if (reference?.sha256 !== null
      && (typeof reference?.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(reference.sha256))) {
      errors.push(issue("invalid_sha256", `${path}.sha256`, "64자리 SHA-256 또는 null이어야 합니다."));
    }
    if (reference?.usage_scope !== null
      && (typeof reference?.usage_scope !== "string" || reference.usage_scope.length === 0)) {
      errors.push(issue("invalid_usage_scope", `${path}.usage_scope`, "문자열 또는 null이어야 합니다."));
    }
    if (!isValidCrop(reference?.crop_box_normalized)) {
      errors.push(issue("crop_out_of_bounds", `${path}.crop_box_normalized`, "crop은 원본 안의 0부터 1 사이 영역이어야 합니다."));
    }
    if (!Array.isArray(reference?.copy_scope) || reference.copy_scope.length === 0) {
      errors.push(issue("empty_copy_scope", `${path}.copy_scope`, "적어도 한 Style 범위를 가져야 합니다."));
    }
    validateScopeList(reference?.copy_scope, `${path}.copy_scope`, errors);
    for (const scope of reference?.copy_scope ?? []) assignedScopes.add(scope);
    if (!Number.isInteger(reference?.priority) || reference.priority < 1) {
      errors.push(issue("invalid_priority", `${path}.priority`, "1 이상의 정수여야 합니다."));
    }
  });

  const application = document.application;
  if (application?.merge_policy !== "scoped") {
    errors.push(issue("invalid_merge_policy", "application.merge_policy", "scoped여야 합니다."));
  }
  const required = application?.required_consistency ?? [];
  const optional = application?.optional_scopes ?? [];
  validateScopeList(required, "application.required_consistency", errors);
  validateScopeList(optional, "application.optional_scopes", errors);
  const overlap = required.filter((scope) => optional.includes(scope));
  if (overlap.length > 0) {
    errors.push(issue("overlapping_application_scope", "application", `필수와 선택 범위가 겹칩니다: ${overlap.join(", ")}`));
  }
  for (const scope of [...required, ...optional]) {
    if (STYLE_SCOPES.has(scope) && !assignedScopes.has(scope)) {
      errors.push(issue("unassigned_application_scope", "application", `Reference가 담당하지 않는 범위입니다: ${scope}`));
    }
  }

  const sourceIds = new Set(referenceIds);
  for (const [index, entry] of (document.evidence ?? []).entries()) {
    if (!["observed", "user_provided", "unmeasurable"].includes(entry?.state)) {
      errors.push(issue("invalid_evidence_state", `evidence[${index}].state`, "허용하지 않는 근거 상태입니다."));
    }
    if (!["high", "medium", "low"].includes(entry?.confidence)) {
      errors.push(issue("invalid_confidence", `evidence[${index}].confidence`, "high, medium, low 중 하나여야 합니다."));
    }
    for (const id of entry?.source_reference_ids ?? []) {
      if (!sourceIds.has(id)) {
        errors.push(issue("unknown_reference", `evidence[${index}].source_reference_ids`, `Reference ID '${id}'를 찾지 못했습니다.`));
      }
    }
  }
  for (const [index, entry] of (document.unknowns ?? []).entries()) {
    if (!Array.isArray(entry?.paths) || entry.paths.length === 0) {
      errors.push(issue("empty_unknown_paths", `unknowns[${index}].paths`, "적어도 한 YAML 경로가 필요합니다."));
    }
    if (typeof entry?.reason !== "string" || entry.reason.trim().length === 0) {
      errors.push(issue("invalid_unknown_reason", `unknowns[${index}].reason`, "확인하지 못한 이유가 필요합니다."));
    }
  }
  return { errors, warnings };
}

function yamlKey(key) {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) ? key : JSON.stringify(key);
}

function isInlineValue(value) {
  return value === null || typeof value !== "object"
    || (Array.isArray(value) && value.length === 0)
    || (isPlainObject(value) && Object.keys(value).length === 0);
}

function inlineYaml(value) {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value) && value.length === 0) return "[]";
  if (isPlainObject(value) && Object.keys(value).length === 0) return "{}";
  throw new Error(`지원하지 않는 YAML 값 형식입니다: ${typeof value}`);
}

function serializeLines(value, indent) {
  const padding = " ".repeat(indent);
  if (Array.isArray(value)) {
    return value.flatMap((item) => isInlineValue(item)
      ? [`${padding}- ${inlineYaml(item)}`]
      : [`${padding}-`, ...serializeLines(item, indent + 2)]);
  }
  if (isPlainObject(value)) {
    return Object.entries(value).flatMap(([key, child]) => isInlineValue(child)
      ? [`${padding}${yamlKey(key)}: ${inlineYaml(child)}`]
      : [`${padding}${yamlKey(key)}:`, ...serializeLines(child, indent + 2)]);
  }
  return [`${padding}${inlineYaml(value)}`];
}

export function serializeYaml(value) {
  return `${serializeLines(value, 0).join("\n")}\n`;
}

function deriveOutputPath(inputPath) {
  const extension = extname(inputPath);
  return extension
    ? `${inputPath.slice(0, -extension.length)}.migrated${extension}`
    : `${inputPath}.migrated.yml`;
}

function deriveReportPath(outputPath) {
  const extension = extname(outputPath);
  return extension
    ? `${outputPath.slice(0, -extension.length)}.report.json`
    : `${outputPath}.report.json`;
}

function parseArguments(args) {
  const options = {
    input: null,
    template: join(here, "style-mpd-authoring-template.md"),
    output: null,
    migrate: false,
    help: false,
  };
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--help" || value === "-h") options.help = true;
    else if (value === "--migrate") options.migrate = true;
    else if (value === "--check") options.migrate = false;
    else if (value === "--output" || value === "--template") {
      const key = value === "--output" ? "output" : "template";
      index += 1;
      if (!args[index]) throw new Error(`${value} 뒤에 경로가 필요합니다.`);
      options[key] = args[index];
    } else if (value.startsWith("-")) throw new Error(`알 수 없는 옵션입니다: ${value}`);
    else if (options.input === null) options.input = value;
    else throw new Error(`입력 파일은 하나만 지정할 수 있습니다: ${value}`);
  }
  options.input ??= join(here, "MPD.yml");
  if (options.output && !options.migrate) throw new Error("--output은 --migrate와 함께 사용해야 합니다.");
  if (options.migrate) options.output ??= deriveOutputPath(options.input);
  return options;
}

function printIssues(kind, items) {
  for (const item of items) console.log(`[${kind}] ${item.path}: ${item.message} (${item.code})`);
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    if (options.help) {
      console.log("node validate-style-mpd.mjs [MPD.yml] --check | --migrate [--output 결과.yml]");
      return 0;
    }
    const inputPath = resolve(options.input);
    const templatePath = resolve(options.template);
    if (!existsSync(inputPath)) throw new Error(`입력 파일을 찾지 못했습니다: ${inputPath}`);
    if (!existsSync(templatePath)) throw new Error(`Authoring Template을 찾지 못했습니다: ${templatePath}`);
    const schema = extractTemplateSchema(readFileSync(templatePath, "utf8"), templatePath);
    const source = parseYamlText(readFileSync(inputPath, "utf8"), inputPath);
    let document = source;
    let migration = null;
    if (options.migrate) {
      migration = migrateStyleMpd(source, schema);
      document = migration.document;
      const outputPath = resolve(options.output);
      if (outputPath === inputPath) throw new Error("원본 덮어쓰기는 지원하지 않습니다.");
      writeFileSync(outputPath, serializeYaml(document), "utf8");
      writeFileSync(deriveReportPath(outputPath), `${JSON.stringify(migration.report, null, 2)}\n`, "utf8");
      console.log(`[저장] ${outputPath}`);
    }
    const validation = validateStyleMpd(document, schema);
    const migrationErrors = migration?.report.errors ?? [];
    printIssues("오류", [...migrationErrors, ...validation.errors]);
    printIssues("경고", validation.warnings);
    if (migrationErrors.length + validation.errors.length > 0) {
      console.log(`[FAIL] 오류 ${migrationErrors.length + validation.errors.length}개가 남았습니다.`);
      return 1;
    }
    console.log(`[PASS] 형식 검증을 통과했습니다. 경고 ${validation.warnings.length}개가 있습니다.`);
    console.log("이 검사는 형식과 범위 관계만 확인하며 Reference의 시각적 적합성이나 사용 권리는 확인하지 않습니다.");
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 2;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
