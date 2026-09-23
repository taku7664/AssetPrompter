#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const JS_YAML_VERSION = "5.4.2";
const here = dirname(fileURLToPath(import.meta.url));

const legacyRenames = [
  ["identity.body.proportion_guide.widths_in_skull_widths", "identity.body.proportion_guide.frontal_widths_in_skull_widths"],
  ["identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_width", "identity.body.proportion_guide.frontal_widths_in_skull_widths.waist_outer_width"],
  ["identity.body.proportion_guide.frontal_widths_in_skull_widths.hip_width", "identity.body.proportion_guide.frontal_widths_in_skull_widths.full_hip_outer_width"],
  ["identity.body.proportion_guide.frontal_widths_in_skull_widths.thigh_width", "identity.body.proportion_guide.frontal_widths_in_skull_widths.upper_thigh_width"],
  ["identity.body.proportion_guide.depths_in_skull_widths", "identity.body.proportion_guide.lateral_depths_in_skull_widths"],
  ["identity.body.proportion_guide.lateral_depths_in_skull_widths.torso_depth", "identity.body.proportion_guide.lateral_depths_in_skull_widths.ribcage_depth"],
  ["identity.body.proportion_guide.lateral_depths_in_skull_widths.hip_depth", "identity.body.proportion_guide.lateral_depths_in_skull_widths.pelvis_depth"],
];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return structuredClone(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function splitPath(path) {
  return Array.isArray(path) ? path : path.split(".");
}

function getAtPath(root, path) {
  let current = root;
  for (const part of splitPath(path)) {
    if ((!isPlainObject(current) && !Array.isArray(current)) || !hasOwn(current, part)) {
      return { exists: false, value: undefined };
    }
    current = current[part];
  }
  return { exists: true, value: current };
}

function setAtPath(root, path, value) {
  const parts = splitPath(path);
  let current = root;
  for (const part of parts.slice(0, -1)) {
    if (!isPlainObject(current[part])) {
      current[part] = {};
    }
    current = current[part];
  }
  current[parts.at(-1)] = value;
}

function deleteAtPath(root, path) {
  const parts = splitPath(path);
  const parent = getAtPath(root, parts.slice(0, -1));
  if (parent.exists && (isPlainObject(parent.value) || Array.isArray(parent.value))) {
    delete parent.value[parts.at(-1)];
  }
}

function issue(code, path, message) {
  return { code, path, message };
}

function compareVersions(left, right) {
  const parse = (value) => {
    if (typeof value !== "string" || !/^\d+(?:\.\d+)*$/.test(value)) return null;
    return value.split(".").map(Number);
  };
  const leftParts = parse(left);
  const rightParts = parse(right);
  if (!leftParts || !rightParts) return null;
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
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
  if (result.error) throw new Error(`${label}을 읽는 도구를 실행하지 못했습니다: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${label}을 YAML로 읽지 못했습니다: ${(result.stderr || result.stdout || "알 수 없는 오류").trim()}`);
  }
  try {
    return JSON.parse(result.stdout);
  } catch (error) {
    throw new Error(`${label}의 YAML 변환 결과를 읽지 못했습니다: ${error.message}`);
  }
}

export function extractCanonicalYaml(promptText) {
  const lines = promptText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => /^format:\s*assetprompter_mpd\s*$/.test(line));
  if (start < 0) throw new Error("Prompt에서 Character MPD YAML 골격을 찾지 못했습니다.");
  const remaining = lines.slice(start);
  const end = remaining.findIndex((line, index) => index > 0 && /^```\s*$/.test(line));
  return `${(end < 0 ? remaining : remaining.slice(0, end)).join("\n").trim()}\n`;
}

function defaultFromExample(value) {
  if (Array.isArray(value)) return [];
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, defaultFromExample(child)]));
  }
  return null;
}

function defaultFromCanonical(value) {
  if (Array.isArray(value)) return [];
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, defaultFromCanonical(child)]));
  }
  if (typeof value === "string" && /^\{[^{}]+\}$/.test(value)) return null;
  return clone(value);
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

function collectArrayItemSchemas(value, path, arrayItems) {
  if (Array.isArray(value)) {
    if (value.length > 0) {
      arrayItems.set(path, mergeExampleShapes(arrayItems.get(path), value[0]));
    }
    return;
  }
  if (!isPlainObject(value)) return;
  for (const [key, child] of Object.entries(value)) {
    collectArrayItemSchemas(child, path ? `${path}.${key}` : key, arrayItems);
  }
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
  if (!Array.isArray(documents) || documents.length !== blocks.length) {
    throw new Error(`${label}의 Schema YAML 블록 수가 맞지 않습니다.`);
  }
  let root = null;
  const arrayItems = new Map();
  blocks.forEach((block, index) => {
    const value = documents[index];
    if (block.kind === "root") {
      if (root !== null) throw new Error(`${label}에 Schema root가 두 개 이상 있습니다.`);
      root = value;
      return;
    }
    if (!block.path) throw new Error(`${label}에 경로가 빈 Schema path가 있습니다.`);
    if (block.path.endsWith("[]")) {
      if (!Array.isArray(value) || value.length === 0) {
        throw new Error(`${label}의 ${block.path} 블록은 항목이 든 목록이어야 합니다.`);
      }
      const path = block.path.slice(0, -2);
      arrayItems.set(path, mergeExampleShapes(arrayItems.get(path), value[0]));
      collectArrayItemSchemas(value[0], block.path, arrayItems);
      return;
    }
    const leaf = block.path.split(".").at(-1);
    const fragment = isPlainObject(value) && hasOwn(value, leaf) ? value[leaf] : value;
    collectArrayItemSchemas(fragment, block.path, arrayItems);
  });
  if (!isPlainObject(root)) throw new Error(`${label}의 Schema root는 객체여야 합니다.`);
  return { root, arrayItems };
}

function resolveSchema(schemaOrRoot) {
  if (isPlainObject(schemaOrRoot?.root)) return schemaOrRoot;
  return { root: schemaOrRoot, arrayItems: new Map() };
}

function isMeasurementShape(value) {
  return isPlainObject(value)
    && hasOwn(value, "target")
    && hasOwn(value, "min")
    && hasOwn(value, "max")
    && Object.keys(value).length === 3;
}

function moveLegacyPath(document, from, to, report) {
  const source = getAtPath(document, from);
  if (!source.exists) return;
  if (getAtPath(document, to).exists) {
    report.warnings.push(issue("rename_conflict", from, `${to}가 이미 있어서 이전 필드를 보존했습니다.`));
    return;
  }
  setAtPath(document, to, source.value);
  deleteAtPath(document, from);
  report.renamed_paths.push({ from, to });
}

function convertLegacyMeasurements(document, canonical, report, path = []) {
  if (isMeasurementShape(canonical)) {
    const current = getAtPath(document, path);
    if (!current.exists || isPlainObject(current.value)) return;
    if (current.value === null || (typeof current.value === "number" && Number.isFinite(current.value))) {
      setAtPath(document, path, { target: current.value, min: null, max: null });
      report.converted_paths.push(path.join("."));
    } else {
      report.warnings.push(issue("measurement_conversion_skipped", path.join("."), "숫자나 null이 아니어서 변환하지 않았습니다."));
    }
    return;
  }
  if (!isPlainObject(canonical)) return;
  for (const [key, child] of Object.entries(canonical)) {
    convertLegacyMeasurements(document, child, report, [...path, key]);
  }
}

function migrateLaterality(value) {
  if (Array.isArray(value)) {
    const unique = [...new Set(value)];
    if (unique.length === 2 && unique.includes("left") && unique.includes("right")) return "bilateral";
    if (unique.length === 1 && ["left", "right"].includes(unique[0])) return unique[0];
    return "unknown";
  }
  return ["left", "right", "bilateral"].includes(value) ? value : "unknown";
}

function migrateConnection(value) {
  return {
    direct_anatomical_attachment: "attached",
    attached: "attached",
    floating: "floating",
    unknown: "unknown",
  }[value] ?? "unknown";
}

function rewriteDistinctPartPath(value) {
  if (typeof value !== "string") return value;
  const aliases = { type: "category", laterality: "anatomical_side", connection: "connection_to_body", attachment_site: "attachment_anchors" };
  return value.replace(
    /(identity\.body\.distinct_parts\[\d+\])\.(type|laterality|connection|attachment_site)(?=$|[.\[])/g,
    (_match, prefix, field) => `${prefix}.${aliases[field]}`,
  );
}

function migrateLegacyDistinctParts(document, report) {
  const parts = getAtPath(document, "identity.body.distinct_parts");
  if (!parts.exists || !Array.isArray(parts.value)) return;
  const references = new Map(
    (Array.isArray(document.references) ? document.references : [])
      .filter((item) => isPlainObject(item) && typeof item.id === "string")
      .map((item) => [item.id, item]),
  );
  const evidence = Array.isArray(document.evidence) ? document.evidence : [];
  parts.value.forEach((part, index) => {
    if (!isPlainObject(part)) return;
    const rename = (from, to, transform = (value) => value) => {
      if (!hasOwn(part, from)) return;
      if (!hasOwn(part, to)) part[to] = transform(part[from]);
      delete part[from];
      report.renamed_paths.push({ from: `identity.body.distinct_parts[${index}].${from}`, to: `identity.body.distinct_parts[${index}].${to}` });
    };
    rename("type", "category");
    rename("laterality", "anatomical_side", migrateLaterality);
    rename("connection", "connection_to_body", migrateConnection);
    rename("attachment_site", "attachment_anchors", (value) => value == null ? [] : [value]);
    if (!hasOwn(part, "relation_to_base")) {
      part.relation_to_base = part.replaces == null ? "additional" : "replacement";
      report.added_paths.push(`identity.body.distinct_parts[${index}].relation_to_base`);
    }
    if (part.replaces == null) {
      part.replaces = [];
      report.converted_paths.push(`identity.body.distinct_parts[${index}].replaces`);
    } else if (!Array.isArray(part.replaces)) {
      part.replaces = [part.replaces];
      report.converted_paths.push(`identity.body.distinct_parts[${index}].replaces`);
    }
    const itemPath = `identity.body.distinct_parts[${index}]`;
    const sourceIds = [...new Set(evidence
      .filter((entry) => isPlainObject(entry) && entry.path === itemPath && Array.isArray(entry.source_reference_ids))
      .flatMap((entry) => entry.source_reference_ids))];
    if (!hasOwn(part, "visual_source_ids")) {
      part.visual_source_ids = sourceIds;
      report.added_paths.push(`${itemPath}.visual_source_ids`);
    }
    if (!hasOwn(part, "observed_views")) {
      part.observed_views = [...new Set(part.visual_source_ids.flatMap((id) => references.get(id)?.observed_views ?? []))];
      report.added_paths.push(`${itemPath}.observed_views`);
    }
  });
  evidence.forEach((entry, index) => {
    if (!isPlainObject(entry) || typeof entry.path !== "string") return;
    const rewritten = rewriteDistinctPartPath(entry.path);
    if (rewritten !== entry.path) {
      entry.path = rewritten;
      report.converted_paths.push(`evidence[${index}].path`);
    }
  });
  if (Array.isArray(document.unknowns)) {
    document.unknowns.forEach((entry, index) => {
      if (!isPlainObject(entry) || !Array.isArray(entry.paths)) return;
      entry.paths = entry.paths.map((value, pathIndex) => {
        const rewritten = rewriteDistinctPartPath(value);
        if (rewritten !== value) report.converted_paths.push(`unknowns[${index}].paths[${pathIndex}]`);
        return rewritten;
      });
    });
  }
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
    value.forEach((item, index) => stripUnknownFields(item, itemSchema, schema, report, [`${pathText}[${index}]`]));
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
      if (hasOwn(source, key)) output[key] = mergeCanonicalShape(canonicalValue, source[key], report, childPath);
      else {
        output[key] = defaultFromCanonical(canonicalValue);
        report.added_paths.push(childPath.join("."));
      }
    }
    return output;
  }
  if (Array.isArray(canonical) && !Array.isArray(source)) report.type_conflicts.push(path.join(".") || "$");
  return clone(source);
}

function applyArrayItemDefaults(document, schema, report) {
  for (const [path, itemSchema] of schema.arrayItems) {
    const current = getAtPath(document, path);
    if (!current.exists || !Array.isArray(current.value)) continue;
    const items = current.value.map((item, index) => {
      if (!isPlainObject(item) || !isPlainObject(itemSchema)) return item;
      const output = clone(item);
      for (const [key, value] of Object.entries(itemSchema)) {
        if (!hasOwn(output, key)) {
          output[key] = defaultFromExample(value);
          report.added_paths.push(`${path}[${index}].${key}`);
        }
      }
      return output;
    });
    setAtPath(document, path, items);
  }
}

export function migrateCharacterMpd(source, schemaOrRoot) {
  const schema = resolveSchema(schemaOrRoot);
  const canonical = schema.root;
  const report = {
    source_schema_version: source?.schema_version ?? null,
    target_schema_version: canonical?.schema_version ?? null,
    added_paths: [],
    removed_paths: [],
    removed_fields: [],
    renamed_paths: [],
    converted_paths: [],
    type_conflicts: [],
    warnings: [],
    errors: [],
  };
  if (!isPlainObject(source) || !isPlainObject(canonical)) {
    report.errors.push(issue("root_type", "$", "MPD와 현재 Schema는 객체여야 합니다."));
    return { document: clone(source), report };
  }
  const document = clone(source);
  if (typeof document.schema_version === "number" && Number.isFinite(document.schema_version)) {
    document.schema_version = String(document.schema_version);
    report.converted_paths.push("schema_version");
  }
  const comparison = document.schema_version == null ? -1 : compareVersions(document.schema_version, canonical.schema_version);
  if (comparison === null) {
    report.errors.push(issue("unsupported_schema_version", "schema_version", "Schema 버전을 비교할 수 없습니다."));
    return { document, report };
  }
  if (comparison > 0) {
    report.errors.push(issue("future_schema_version", "schema_version", `현재 도구보다 높은 버전 '${document.schema_version}'은 낮추지 않았습니다.`));
    return { document, report };
  }
  if (comparison < 0) {
    for (const [from, to] of legacyRenames) moveLegacyPath(document, from, to, report);
    convertLegacyMeasurements(document, canonical, report);
    document.schema_version = canonical.schema_version;
    report.converted_paths.push("schema_version");
  }
  migrateLegacyDistinctParts(document, report);
  stripUnknownFields(document, canonical, schema, report);
  const merged = mergeCanonicalShape(canonical, document, report);
  applyArrayItemDefaults(merged, schema, report);
  return { document: merged, report };
}

function addValidationIssue(collection, code, path, message) {
  collection.push(issue(code, path, message));
}

function validateStructure(document, canonical, errors, path = []) {
  const label = path.join(".") || "$";
  if (isPlainObject(canonical)) {
    if (!isPlainObject(document)) {
      addValidationIssue(errors, "type_mismatch", label, "객체여야 합니다.");
      return;
    }
    for (const [key, child] of Object.entries(canonical)) {
      if (!hasOwn(document, key)) addValidationIssue(errors, "missing_field", [...path, key].join("."), "필드가 없습니다.");
      else validateStructure(document[key], child, errors, [...path, key]);
    }
  } else if (Array.isArray(canonical) && !Array.isArray(document)) {
    addValidationIssue(errors, "type_mismatch", label, "목록이어야 합니다.");
  } else if (
    canonical !== null
    && document !== null
    && !Array.isArray(canonical)
    && !isPlainObject(canonical)
    && typeof document !== typeof canonical
  ) {
    addValidationIssue(errors, "type_mismatch", label, `${typeof canonical} 값이어야 합니다.`);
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

function validateMeasurementFields(document, canonical, errors, path = []) {
  if (isMeasurementShape(canonical)) {
    if (!isPlainObject(document)) return;
    const label = path.join(".");
    for (const key of ["target", "min", "max"]) {
      const value = document[key];
      if (value !== null && (typeof value !== "number" || !Number.isFinite(value))) {
        addValidationIssue(errors, "invalid_number", `${label}.${key}`, "유한한 숫자나 null이어야 합니다.");
      }
    }
    const hasTarget = document.target !== null;
    const hasMin = document.min !== null;
    const hasMax = document.max !== null;
    if (hasTarget && (hasMin || hasMax)) addValidationIssue(errors, "target_range_conflict", label, "target과 min/max를 동시에 채울 수 없습니다.");
    if (!hasTarget && hasMin !== hasMax) addValidationIssue(errors, "incomplete_range", label, "min과 max를 함께 채워야 합니다.");
    if (!hasTarget && hasMin && hasMax && document.min > document.max) addValidationIssue(errors, "reversed_range", label, "min은 max보다 클 수 없습니다.");
    return;
  }
  if (!isPlainObject(document) || !isPlainObject(canonical)) return;
  for (const [key, child] of Object.entries(canonical)) {
    if (hasOwn(document, key)) validateMeasurementFields(document[key], child, errors, [...path, key]);
  }
}

function measurementInterval(value) {
  if (!isMeasurementShape(value)) return null;
  if (typeof value.target === "number" && Number.isFinite(value.target)) {
    return { min: value.target, max: value.target };
  }
  if (
    typeof value.min === "number"
    && Number.isFinite(value.min)
    && typeof value.max === "number"
    && Number.isFinite(value.max)
  ) {
    return { min: value.min, max: value.max };
  }
  return null;
}

function validatePriorityPaths(document, errors) {
  const prioritiesPath = "identity.body.proportion_guide.generation_priorities";
  const priorities = getAtPath(document, prioritiesPath);
  if (!priorities.exists || !isPlainObject(priorities.value)) return;

  for (const key of ["extreme_regions", "compensation_locks"]) {
    const paths = priorities.value[key];
    if (!Array.isArray(paths)) continue;
    paths.forEach((path, index) => {
      const itemPath = `${prioritiesPath}.${key}[${index}]`;
      if (typeof path !== "string" || path.length === 0) {
        addValidationIssue(errors, "invalid_priority_path", itemPath, "값이 있는 수치 경로 문자열이어야 합니다.");
        return;
      }
      const target = getAtPath(document, path);
      if (!target.exists) {
        addValidationIssue(errors, "priority_path_missing", itemPath, `현재 MPD에 없는 경로입니다: ${path}`);
        return;
      }
      if (measurementInterval(target.value) === null) {
        addValidationIssue(errors, "priority_without_value", itemPath, `값이나 범위가 없는 경로는 생성 우선순위나 보상 잠금으로 사용할 수 없습니다: ${path}`);
      }
    });
  }
}

function collectPopulatedMeasurements(value, path, output) {
  if (isMeasurementShape(value)) {
    if (measurementInterval(value) !== null) output.push(path);
    return;
  }
  if (!isPlainObject(value)) return;
  for (const [key, child] of Object.entries(value)) {
    collectPopulatedMeasurements(child, `${path}.${key}`, output);
  }
}

function validateMeasurementEvidence(document, errors) {
  const guidePath = "identity.body.proportion_guide";
  const guide = getAtPath(document, guidePath);
  if (!guide.exists || !isPlainObject(guide.value)) return;
  const measurements = [];
  collectPopulatedMeasurements(guide.value, guidePath, measurements);
  const normalizationConstants = new Set([
    `${guidePath}.landmarks_normalized.skull_crown`,
    `${guidePath}.landmarks_normalized.sole`,
    `${guidePath}.frontal_widths_in_skull_widths.head_width`,
  ]);
  const evidenceEntries = Array.isArray(document.evidence) ? document.evidence : [];

  for (const path of measurements) {
    if (normalizationConstants.has(path)) continue;
    const entries = evidenceEntries.filter((entry) => isPlainObject(entry) && entry.path === path);
    if (entries.length === 0) {
      addValidationIssue(errors, "measurement_evidence_missing", path, "측정값이나 범위에는 같은 경로를 가리키는 evidence가 필요합니다.");
      continue;
    }
    if (entries.every((entry) => entry.state === "unmeasurable")) {
      addValidationIssue(errors, "unmeasurable_with_value", path, "unmeasurable로 기록한 경로에는 측정값이나 범위를 함께 둘 수 없습니다.");
    }
  }
}

function validateEvidenceStates(document, errors) {
  const allowed = new Set(["measured", "user_provided", "inferred", "unmeasurable"]);
  if (!Array.isArray(document.evidence)) return;
  document.evidence.forEach((entry, index) => {
    if (!isPlainObject(entry) || allowed.has(entry.state)) return;
    addValidationIssue(
      errors,
      "invalid_evidence_state",
      `evidence[${index}].state`,
      "measured, user_provided, inferred, unmeasurable 중 하나여야 합니다.",
    );
  });
}

function validateMeasurementContextCompatibility(document, errors) {
  const guide = getAtPath(document, "identity.body.proportion_guide");
  if (!guide.exists || !isPlainObject(guide.value)) return;
  const contexts = new Map(
    (Array.isArray(guide.value.measurement_contexts) ? guide.value.measurement_contexts : [])
      .filter((context) => isPlainObject(context) && typeof context.id === "string")
      .map((context) => [context.id, context]),
  );
  const referenceViews = new Map(
    (Array.isArray(document.references) ? document.references : [])
      .filter((reference) => isPlainObject(reference) && typeof reference.id === "string")
      .map((reference) => [reference.id, Array.isArray(reference.observed_views) ? reference.observed_views : []]),
  );
  const evidenceEntries = Array.isArray(document.evidence) ? document.evidence : [];

  const groups = [
    {
      key: "frontal_widths_in_skull_widths",
      allowedViews: new Set(["front", "multiple"]),
      requiredObservedView: "front",
      viewMessage: "정면 너비는 front 또는 정면을 포함한 multiple 측정 환경이 필요합니다.",
    },
    {
      key: "lateral_depths_in_skull_widths",
      allowedViews: new Set(["side", "multiple"]),
      requiredObservedView: "side",
      viewMessage: "측면 깊이와 돌출량은 side 또는 측면을 포함한 multiple 측정 환경이 필요합니다.",
    },
  ];

  for (const group of groups) {
    const measurements = guide.value[group.key];
    if (!isPlainObject(measurements)) continue;
    for (const [name, value] of Object.entries(measurements)) {
      if (measurementInterval(value) === null) continue;
      const path = `identity.body.proportion_guide.${group.key}.${name}`;
      const pathEvidence = evidenceEntries.filter(
        (entry) => isPlainObject(entry) && entry.path === path && entry.state !== "unmeasurable",
      );
      for (const entry of pathEvidence) {
        if (entry.measurement_context_id === null || entry.measurement_context_id === undefined) {
          if (Array.isArray(entry.source_reference_ids) && entry.source_reference_ids.length > 0) {
            addValidationIssue(errors, "measurement_context_required", path, "Reference에서 얻은 측정값은 measurement_context_id를 생략할 수 없습니다.");
          }
          continue;
        }
        const context = contexts.get(entry.measurement_context_id);
        if (!context) {
          addValidationIssue(errors, "measurement_context_missing", path, `근거가 가리키는 측정 환경을 찾지 못했습니다: ${entry.measurement_context_id}`);
          continue;
        }
        let viewMatches = group.allowedViews.has(context.view);
        if (context.view === "multiple") {
          const observedViews = new Set(
            (Array.isArray(context.source_reference_ids) ? context.source_reference_ids : [])
              .flatMap((referenceId) => referenceViews.get(referenceId) ?? []),
          );
          viewMatches = observedViews.has(group.requiredObservedView);
        }
        if (!viewMatches) {
          addValidationIssue(errors, "measurement_view_mismatch", path, group.viewMessage);
        }
        if (!["orthographic", "near_orthographic"].includes(context.projection)) {
          addValidationIssue(errors, "measurement_projection_mismatch", path, "정투영 또는 정투영에 가까운 측정 환경이 필요합니다.");
        }
        if (context.contour_basis === "clothed_silhouette") {
          addValidationIssue(errors, "contour_basis_mismatch", path, "의상 외곽은 해부학적 너비나 깊이 수치로 승격할 수 없습니다. 사용자가 목표 외곽으로 확정한 경우에만 별도 user_target 근거를 사용하세요.");
        }
      }
    }
  }
}

function validateDerivedRatios(document, errors) {
  const definitions = [
    ["bust_to_waist_width_ratio", "bust_outer_width", "waist_outer_width"],
    ["hip_to_waist_width_ratio", "full_hip_outer_width", "waist_outer_width"],
    ["shoulder_to_hip_width_ratio", "shoulder_breadth", "full_hip_outer_width"],
    ["upper_thigh_to_calf_width_ratio", "upper_thigh_width", "calf_width"],
  ];
  const base = "identity.body.proportion_guide";
  const tolerance = 0.01;

  for (const [ratioName, numeratorName, denominatorName] of definitions) {
    const ratioPath = `${base}.derived_ratios.${ratioName}`;
    const numeratorPath = `${base}.frontal_widths_in_skull_widths.${numeratorName}`;
    const denominatorPath = `${base}.frontal_widths_in_skull_widths.${denominatorName}`;
    const ratio = measurementInterval(getAtPath(document, ratioPath).value);
    const numerator = measurementInterval(getAtPath(document, numeratorPath).value);
    const denominator = measurementInterval(getAtPath(document, denominatorPath).value);
    if (!ratio) continue;
    const ratioEvidence = Array.isArray(document.evidence)
      ? document.evidence.filter((entry) => isPlainObject(entry) && entry.path === ratioPath)
      : [];
    if (ratioEvidence.some((entry) => entry.state === "user_provided")) continue;
    if (!numerator || !denominator) {
      addValidationIssue(
        errors,
        "derived_ratio_sources_missing",
        ratioPath,
        `사용자가 비율 자체를 지정하지 않았다면 ${numeratorPath}와 ${denominatorPath}의 값에서 계산해야 합니다.`,
      );
      continue;
    }
    if (denominator.min <= 0 || denominator.max <= 0) continue;

    const expected = {
      min: numerator.min / denominator.max,
      max: numerator.max / denominator.min,
    };
    if (
      Math.abs(ratio.min - expected.min) > tolerance
      || Math.abs(ratio.max - expected.max) > tolerance
    ) {
      addValidationIssue(
        errors,
        "derived_ratio_mismatch",
        ratioPath,
        `원본 치수 범위에서 계산한 가능한 비율 범위 ${expected.min.toFixed(4)}–${expected.max.toFixed(4)}와 일치해야 합니다.`,
      );
    }
  }
}

function collectUnknownFields(value, schemaValue, schema, warnings, path = []) {
  if (isPlainObject(value) && isPlainObject(schemaValue)) {
    for (const key of Object.keys(value)) {
      const childPath = [...path, key];
      if (!hasOwn(schemaValue, key)) warnings.push(issue("unknown_field", childPath.join("."), "현재 Template Schema에는 없는 필드입니다."));
      else collectUnknownFields(value[key], schemaValue[key], schema, warnings, childPath);
    }
    return;
  }
  if (Array.isArray(value)) {
    const pathText = path.join(".");
    const itemSchema = schema.arrayItems.get(pathText);
    if (!itemSchema) return;
    value.forEach((item, index) => collectUnknownFields(item, itemSchema, schema, warnings, [`${pathText}[${index}]`]));
  }
}

export function validateCharacterMpd(document, schemaOrRoot) {
  const schema = resolveSchema(schemaOrRoot);
  const canonical = schema.root;
  const errors = [];
  const warnings = [];
  if (!isPlainObject(document)) return { errors: [issue("root_type", "$", "Character MPD의 최상위 값은 객체여야 합니다.")], warnings };
  validateStructure(document, canonical, errors);
  if (document.format !== canonical.format) addValidationIssue(errors, "invalid_format", "format", `'${canonical.format}'이어야 합니다.`);
  if (document.type !== canonical.type) addValidationIssue(errors, "invalid_type", "type", `'${canonical.type}'이어야 합니다.`);
  if (document.schema_version !== canonical.schema_version) addValidationIssue(errors, "schema_version_mismatch", "schema_version", `현재 버전 '${canonical.schema_version}'이어야 합니다.`);
  if (document.version !== undefined && (!Number.isInteger(document.version) || document.version < 1)) addValidationIssue(errors, "invalid_version", "version", "1 이상의 정수여야 합니다.");
  validateMeasurementFields(document, canonical, errors);
  validateArrayItems(document, schema, errors);
  validatePriorityPaths(document, errors);
  validateMeasurementEvidence(document, errors);
  validateEvidenceStates(document, errors);
  validateMeasurementContextCompatibility(document, errors);
  validateDerivedRatios(document, errors);
  collectUnknownFields(document, canonical, schema, errors);
  return { errors, warnings };
}

function yamlKey(key) {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) ? key : JSON.stringify(key);
}

function isInlineValue(value) {
  return value === null || typeof value !== "object" || (Array.isArray(value) && value.length === 0) || (isPlainObject(value) && Object.keys(value).length === 0);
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
    return value.flatMap((item) => isInlineValue(item) ? [`${padding}- ${inlineYaml(item)}`] : [`${padding}-`, ...serializeLines(item, indent + 2)]);
  }
  if (isPlainObject(value)) {
    return Object.entries(value).flatMap(([key, child]) => isInlineValue(child) ? [`${padding}${yamlKey(key)}: ${inlineYaml(child)}`] : [`${padding}${yamlKey(key)}:`, ...serializeLines(child, indent + 2)]);
  }
  return [`${padding}${inlineYaml(value)}`];
}

export function serializeYaml(value) {
  return `${serializeLines(value, 0).join("\n")}\n`;
}

function deriveMigratedPath(inputPath) {
  const extension = extname(inputPath);
  return extension ? `${inputPath.slice(0, -extension.length)}.migrated${extension}` : `${inputPath}.migrated.yml`;
}

function deriveReportPath(outputPath) {
  const extension = extname(outputPath);
  return extension
    ? `${outputPath.slice(0, -extension.length)}.report.json`
    : `${outputPath}.report.json`;
}

function parseArguments(args) {
  const options = { input: null, template: join(here, "character-mpd-authoring-template.md"), output: null, migrate: false, help: false };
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
  if (options.migrate) options.output ??= deriveMigratedPath(options.input);
  return options;
}

function printIssues(kind, items) {
  for (const item of items) console.log(`[${kind}] ${item.path}: ${item.message} (${item.code})`);
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    if (options.help) {
      console.log("node validate-character-mpd.mjs [MPD.yml] --check | --migrate [--output 결과.yml]");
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
      migration = migrateCharacterMpd(source, schema);
      document = migration.document;
      const outputPath = resolve(options.output);
      if (outputPath === inputPath) throw new Error("원본 덮어쓰기는 지원하지 않습니다.");
      writeFileSync(outputPath, serializeYaml(document), "utf8");
      const reportPath = deriveReportPath(outputPath);
      writeFileSync(reportPath, `${JSON.stringify(migration.report, null, 2)}\n`, "utf8");
      console.log(`[저장] ${outputPath}`);
      console.log(`[보고서] 제거한 필드의 원래 값을 저장했습니다: ${reportPath}`);
      console.log(`[변경] 추가 ${migration.report.added_paths.length}, 제거 ${migration.report.removed_paths.length}, 이름 변경 ${migration.report.renamed_paths.length}, 형식 변환 ${migration.report.converted_paths.length}`);
    }
    const validation = validateCharacterMpd(document, schema);
    const migrationErrors = migration?.report.errors ?? [];
    const migrationWarnings = migration?.report.warnings ?? [];
    printIssues("오류", [...migrationErrors, ...validation.errors]);
    printIssues("경고", [...migrationWarnings, ...validation.warnings]);
    const errorCount = migrationErrors.length + validation.errors.length;
    if (errorCount > 0) {
      console.log(`[FAIL] 오류 ${errorCount}개가 남았습니다.`);
      return 1;
    }
    console.log(`[PASS] 형식 검증을 통과했습니다. 경고 ${migrationWarnings.length + validation.warnings.length}개가 있습니다.`);
    console.log("이 검사는 형식, 시점과 수치의 내부 일관성을 확인하지만 이미지의 시각적 정확성은 확인하지 않습니다.");
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 2;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
