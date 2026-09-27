#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const JS_YAML_VERSION = "5.4.2";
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

function setAtPath(root, path, value) {
  const parts = path.split(".");
  let current = root;
  for (const part of parts.slice(0, -1)) current = current[part];
  current[parts.at(-1)] = value;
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
  if (result.error) throw new Error(`${label}을 읽는 도구를 실행하지 못했습니다: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${label}을 YAML로 읽지 못했습니다: ${(result.stderr || result.stdout || "알 수 없는 오류").trim()}`);
  }
  return JSON.parse(result.stdout);
}

export function extractCanonicalYaml(promptText) {
  const lines = promptText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => /^format:\s*assetprompter_mpd\s*$/.test(line));
  if (start < 0) throw new Error("Prompt에서 Pose MPD YAML 골격을 찾지 못했습니다.");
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
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, defaultFromCanonical(child)]));
  }
  if (typeof value === "string" && /^\{[^{}]+\}$/.test(value)) return null;
  return clone(value);
}

function defaultFromExample(value) {
  if (Array.isArray(value)) return [];
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, defaultFromExample(child)]));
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
      if (!isPlainObject(item)) return item;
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

function inferSide(id) {
  if (id.startsWith("left_")) return "left";
  if (id.startsWith("right_")) return "right";
  return "center";
}

function inferStandardConnections(landmarks) {
  const ids = new Set(landmarks.map((landmark) => landmark.id));
  const connections = [];
  const add = (id, from, to) => {
    if (ids.has(from) && ids.has(to)) connections.push({ id, from_landmark_id: from, to_landmark_id: to });
  };
  add("head_axis", "head_top", "chin");
  for (const side of ["left", "right"]) {
    add(`${side}_upper_arm`, `${side}_shoulder`, `${side}_elbow`);
    add(`${side}_forearm`, `${side}_elbow`, `${side}_wrist`);
    add(`${side}_hand`, `${side}_wrist`, `${side}_hand_tip`);
    if (ids.has(`${side}_hip`)) {
      add(`${side}_pelvis`, "pelvis_center", `${side}_hip`);
      add(`${side}_thigh`, `${side}_hip`, `${side}_knee`);
    } else {
      add(`${side}_thigh`, "pelvis_center", `${side}_knee`);
    }
    add(`${side}_lower_leg`, `${side}_knee`, `${side}_ankle`);
    add(`${side}_foot`, `${side}_ankle`, `${side}_toe`);
  }
  const upperTorso = ids.has("neck_base") ? "neck_base" : ids.has("chin") ? "chin" : null;
  if (upperTorso && ids.has("ribcage_center")) add("upper_torso", upperTorso, "ribcage_center");
  if (ids.has("ribcage_center")) add("lower_torso", "ribcage_center", "pelvis_center");
  else if (upperTorso) add("torso", upperTorso, "pelvis_center");
  return connections;
}

function migrateLegacyPose(document, report) {
  if (Array.isArray(document.references)) {
    document.references.forEach((reference, index) => {
      if (isPlainObject(reference) && !hasOwn(reference, "image_number")) {
        reference.image_number = index + 1;
        report.added_paths.push(`references[${index}].image_number`);
      }
    });
  }
  if (!isPlainObject(document.pose)) return;
  const pose = document.pose;
  const firstReferenceId = document.references?.find((item) => typeof item?.id === "string")?.id ?? null;
  pose.frame ??= {
    coordinate_space: "pose_frame",
    source_reference_id: firstReferenceId,
    crop_box_normalized: { x: 0, y: 0, width: 1, height: 1 },
    ground_line_y: null,
  };
  report.added_paths.push("pose.frame");
  if (isPlainObject(pose.landmarks_normalized)) {
    pose.landmarks = Object.entries(pose.landmarks_normalized).map(([id, position]) => ({
      id,
      anatomical_side: inferSide(id),
      position: isPlainObject(position) ? clone(position) : { x: null, y: null },
      visibility: isPlainObject(position) && position.x != null && position.y != null ? "observed" : "unknown",
    }));
    delete pose.landmarks_normalized;
    report.converted_paths.push("pose.landmarks_normalized");
  }
  if (!Array.isArray(pose.connections)) {
    pose.connections = inferStandardConnections(pose.landmarks ?? []);
    report.converted_paths.push("pose.connections");
  }
  if (Array.isArray(pose.z_order)) {
    pose.depth_relations = pose.z_order.slice(0, -1).map((subject, index) => ({
      nearer_subject_id: subject,
      farther_subject_id: pose.z_order[index + 1],
    }));
    delete pose.z_order;
    report.converted_paths.push("pose.z_order");
  }
  if (Array.isArray(pose.ground_contacts)) {
    pose.ground_contacts = pose.ground_contacts.map((contact) => ({
      subject_id: contact?.subject ?? null,
      contact_landmark_ids: [],
      contact_type: contact?.contact ?? null,
      bears_weight: contact?.bearing_weight ?? null,
      weight_share: null,
    }));
    report.converted_paths.push("pose.ground_contacts");
  }
  const orientations = [];
  for (const [kind, values] of [["hand", pose.hand_orientation], ["foot", pose.foot_orientation]]) {
    if (!isPlainObject(values)) continue;
    for (const side of ["left", "right"]) {
      if (values[side] != null) orientations.push({ subject_id: `${side}_${kind}`, facing: values[side] });
    }
  }
  pose.orientations = orientations;
  delete pose.hand_orientation;
  delete pose.foot_orientation;
  delete pose.weight_bearing;
}

export function migratePoseMpd(source, schema) {
  const canonical = schema.root;
  const report = {
    source_schema_version: source?.schema_version ?? null,
    target_schema_version: canonical?.schema_version ?? null,
    added_paths: [],
    removed_paths: [],
    removed_fields: [],
    converted_paths: [],
    type_conflicts: [],
    errors: [],
    warnings: [],
  };
  if (!isPlainObject(source)) {
    report.errors.push(issue("root_type", "$", "Pose MPD의 최상위 값은 객체여야 합니다."));
    return { document: clone(source), report };
  }
  const document = clone(source);
  const compositionWasMissing = !isPlainObject(document.composition);
  if (typeof document.schema_version === "number") {
    document.schema_version = String(document.schema_version);
    report.converted_paths.push("schema_version");
  }
  const comparison = document.schema_version == null
    ? -1
    : compareVersions(document.schema_version, canonical.schema_version);
  if (comparison === null) {
    report.errors.push(issue("unsupported_schema_version", "schema_version", "Schema 버전을 비교할 수 없습니다."));
    return { document, report };
  }
  if (comparison > 0) {
    report.errors.push(issue("future_schema_version", "schema_version", `현재 도구보다 높은 버전 '${document.schema_version}'은 낮추지 않았습니다.`));
    return { document, report };
  }
  if (comparison < 0) {
    migrateLegacyPose(document, report);
    document.schema_version = canonical.schema_version;
    report.converted_paths.push("schema_version");
  }
  if (compositionWasMissing) {
    document.composition = clone(canonical.composition);
    report.added_paths.push("composition");
  }
  stripUnknownFields(document, canonical, schema, report);
  const merged = mergeCanonicalShape(canonical, document, report);
  applyArrayItemDefaults(merged, schema, report);
  if (comparison < 0 && compositionWasMissing) {
    merged.unknowns ??= [];
    merged.unknowns.push({
      paths: ["composition"],
      reason: "Pose 0.3에는 최종 화면 구도가 없으므로 Pose 0.4로 옮긴 기본 구도를 검토해야 함",
    });
    report.added_paths.push("unknowns[composition migration]");
  }
  return { document: merged, report };
}

function validateStructure(document, canonical, errors, path = []) {
  const label = path.join(".") || "$";
  if (isPlainObject(canonical)) {
    if (!isPlainObject(document)) {
      errors.push(issue("type_mismatch", label, "객체여야 합니다."));
      return;
    }
    for (const [key, child] of Object.entries(canonical)) {
      if (!hasOwn(document, key)) errors.push(issue("missing_field", [...path, key].join("."), "필드가 없습니다."));
      else validateStructure(document[key], child, errors, [...path, key]);
    }
  } else if (Array.isArray(canonical) && !Array.isArray(document)) {
    errors.push(issue("type_mismatch", label, "목록이어야 합니다."));
  }
}

function collectUnknownFields(value, schemaValue, schema, errors, path = []) {
  if (isPlainObject(value) && isPlainObject(schemaValue)) {
    for (const key of Object.keys(value)) {
      const childPath = [...path, key];
      if (!hasOwn(schemaValue, key)) errors.push(issue("unknown_field", childPath.join("."), "현재 Template Schema에는 없는 필드입니다."));
      else collectUnknownFields(value[key], schemaValue[key], schema, errors, childPath);
    }
    return;
  }
  if (Array.isArray(value)) {
    const pathText = path.join(".");
    const itemSchema = schema.arrayItems.get(pathText);
    if (!itemSchema) return;
    value.forEach((item, index) => {
      validateStructure(item, itemSchema, errors, [`${pathText}[${index}]`]);
      collectUnknownFields(item, itemSchema, schema, errors, [`${pathText}[${index}]`]);
    });
  }
}

function isUnitNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function validatePoint(point, path, errors, required) {
  if (!isPlainObject(point)) return;
  const bothNull = point.x == null && point.y == null;
  const bothNumbers = isUnitNumber(point.x) && isUnitNumber(point.y);
  if (required && bothNull) {
    errors.push(issue("visibility_coordinate_conflict", path, "관찰하거나 사용자가 지정한 관절에는 x와 y가 모두 필요합니다."));
  } else if (required && !bothNumbers) {
    errors.push(issue("coordinate_out_of_bounds", path, "x와 y는 모두 0부터 1 사이여야 합니다."));
  } else if (!required && !bothNull) {
    errors.push(issue("visibility_coordinate_conflict", path, "가려졌거나 확인하지 못한 관절의 좌표는 둘 다 null이어야 합니다."));
  } else if (!bothNull && !bothNumbers) {
    errors.push(issue("coordinate_out_of_bounds", path, "x와 y는 모두 0부터 1 사이여야 합니다."));
  }
}

function duplicates(values) {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

function hasDirectedCycle(relations) {
  const graph = new Map();
  for (const relation of relations) {
    if (typeof relation?.nearer_subject_id !== "string" || typeof relation?.farther_subject_id !== "string") continue;
    if (!graph.has(relation.nearer_subject_id)) graph.set(relation.nearer_subject_id, []);
    graph.get(relation.nearer_subject_id).push(relation.farther_subject_id);
  }
  const visiting = new Set();
  const visited = new Set();
  const visit = (node) => {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of graph.get(node) ?? []) if (visit(next)) return true;
    visiting.delete(node);
    visited.add(node);
    return false;
  };
  return [...graph.keys()].some(visit);
}

function validateEnum(value, allowed, code, path, errors) {
  if (!allowed.includes(value)) {
    errors.push(issue(code, path, `허용값은 ${allowed.join(", ")}입니다.`));
  }
}

export function validatePoseMpd(document, schema) {
  const canonical = schema.root;
  const errors = [];
  const warnings = [];
  if (!isPlainObject(document)) return { errors: [issue("root_type", "$", "Pose MPD의 최상위 값은 객체여야 합니다.")], warnings };
  validateStructure(document, canonical, errors);
  collectUnknownFields(document, canonical, schema, errors);
  if (document.format !== canonical.format) errors.push(issue("invalid_format", "format", `'${canonical.format}'이어야 합니다.`));
  if (document.type !== canonical.type) errors.push(issue("invalid_type", "type", `'${canonical.type}'여야 합니다.`));
  if (document.schema_version !== canonical.schema_version) errors.push(issue("schema_version_mismatch", "schema_version", `현재 버전 '${canonical.schema_version}'이어야 합니다.`));
  if (!Number.isInteger(document.version) || document.version < 1) errors.push(issue("invalid_version", "version", "1 이상의 정수여야 합니다."));

  const references = Array.isArray(document.references) ? document.references : [];
  const referenceIds = references.map((item) => item?.id).filter((value) => typeof value === "string");
  for (const id of new Set(duplicates(referenceIds))) errors.push(issue("duplicate_reference_id", "references", `Reference ID '${id}'가 중복됩니다.`));
  const imageNumbers = references.map((item) => item?.image_number);
  for (const number of new Set(duplicates(imageNumbers))) errors.push(issue("duplicate_image_number", "references", `이미지 번호 '${number}'가 중복됩니다.`));
  const sortedImageNumbers = imageNumbers.filter(Number.isInteger).sort((a, b) => a - b);
  if (sortedImageNumbers.some((number, index) => number !== index + 1) || sortedImageNumbers.length !== imageNumbers.length) {
    errors.push(issue("non_contiguous_image_numbers", "references", "이미지 번호는 1부터 빠짐없이 이어져야 합니다."));
  }

  const frame = document.pose?.frame;
  validateEnum(frame?.coordinate_space, ["pose_frame"], "invalid_coordinate_space", "pose.frame.coordinate_space", errors);
  if (frame?.source_reference_id != null && !referenceIds.includes(frame.source_reference_id)) {
    errors.push(issue("unknown_reference", "pose.frame.source_reference_id", "references에 없는 ID입니다."));
  }
  const crop = frame?.crop_box_normalized;
  if (isPlainObject(crop)) {
    const valid = isUnitNumber(crop.x) && isUnitNumber(crop.y)
      && typeof crop.width === "number" && crop.width > 0 && crop.width <= 1
      && typeof crop.height === "number" && crop.height > 0 && crop.height <= 1
      && crop.x + crop.width <= 1 + Number.EPSILON
      && crop.y + crop.height <= 1 + Number.EPSILON;
    if (!valid) errors.push(issue("crop_out_of_bounds", "pose.frame.crop_box_normalized", "crop은 원본 안의 0부터 1 사이 영역이어야 합니다."));
  }
  if (frame?.ground_line_y != null && !isUnitNumber(frame.ground_line_y)) {
    errors.push(issue("coordinate_out_of_bounds", "pose.frame.ground_line_y", "0부터 1 사이여야 합니다."));
  }
  if (document.pose?.center_of_mass_normalized) {
    const center = document.pose.center_of_mass_normalized;
    const bothNull = center.x == null && center.y == null;
    if (!bothNull && !(isUnitNumber(center.x) && isUnitNumber(center.y))) {
      errors.push(issue("coordinate_out_of_bounds", "pose.center_of_mass_normalized", "x와 y는 둘 다 null이거나 0부터 1 사이여야 합니다."));
    }
  }

  const landmarks = Array.isArray(document.pose?.landmarks) ? document.pose.landmarks : [];
  const landmarkIds = landmarks.map((item) => item?.id).filter((value) => typeof value === "string");
  for (const id of new Set(duplicates(landmarkIds))) errors.push(issue("duplicate_landmark_id", "pose.landmarks", `관절 ID '${id}'가 중복됩니다.`));
  landmarks.forEach((landmark, index) => {
    validateEnum(
      landmark?.anatomical_side,
      ["left", "right", "center", "none", "unknown"],
      "invalid_anatomical_side",
      `pose.landmarks[${index}].anatomical_side`,
      errors,
    );
    validateEnum(
      landmark?.visibility,
      ["observed", "user_provided", "occluded", "out_of_frame", "unknown"],
      "invalid_visibility",
      `pose.landmarks[${index}].visibility`,
      errors,
    );
    const required = landmark?.visibility === "observed" || landmark?.visibility === "user_provided";
    validatePoint(landmark?.position, `pose.landmarks[${index}].position`, errors, required);
  });

  const connections = Array.isArray(document.pose?.connections) ? document.pose.connections : [];
  const connectionIds = connections.map((item) => item?.id).filter((value) => typeof value === "string");
  for (const id of new Set(duplicates(connectionIds))) errors.push(issue("duplicate_connection_id", "pose.connections", `연결선 ID '${id}'가 중복됩니다.`));
  connections.forEach((connection, index) => {
    for (const field of ["from_landmark_id", "to_landmark_id"]) {
      if (!landmarkIds.includes(connection?.[field])) {
        errors.push(issue("unknown_landmark", `pose.connections[${index}].${field}`, "pose.landmarks에 없는 ID입니다."));
      }
    }
  });

  const depthRelations = Array.isArray(document.pose?.depth_relations) ? document.pose.depth_relations : [];
  if (hasDirectedCycle(depthRelations)) errors.push(issue("depth_cycle", "pose.depth_relations", "앞뒤 관계에 순환이 있습니다."));

  const contacts = Array.isArray(document.pose?.ground_contacts) ? document.pose.ground_contacts : [];
  contacts.forEach((contact, index) => {
    validateEnum(
      contact?.contact_type,
      ["full_sole", "heel", "toe", "point", "surface", "unknown"],
      "invalid_contact_type",
      `pose.ground_contacts[${index}].contact_type`,
      errors,
    );
    if (![true, false, null].includes(contact?.bears_weight)) {
      errors.push(issue("invalid_bears_weight", `pose.ground_contacts[${index}].bears_weight`, "true, false 또는 null이어야 합니다."));
    }
    for (const id of contact?.contact_landmark_ids ?? []) {
      if (!landmarkIds.includes(id)) errors.push(issue("unknown_landmark", `pose.ground_contacts[${index}].contact_landmark_ids`, `관절 ID '${id}'를 찾지 못했습니다.`));
    }
    if (contact?.weight_share != null && !isUnitNumber(contact.weight_share)) {
      errors.push(issue("invalid_weight_share", `pose.ground_contacts[${index}].weight_share`, "0부터 1 사이이거나 null이어야 합니다."));
    }
    if (contact?.bears_weight === false && contact?.weight_share != null && contact.weight_share !== 0) {
      errors.push(issue("non_bearing_weight_share", `pose.ground_contacts[${index}].weight_share`, "하중을 받지 않는 접점은 0 또는 null이어야 합니다."));
    }
  });
  const bearing = contacts.filter((contact) => contact?.bears_weight === true);
  if (bearing.length > 0 && bearing.every((contact) => typeof contact.weight_share === "number")) {
    const sum = bearing.reduce((total, contact) => total + contact.weight_share, 0);
    if (Math.abs(sum - 1) > 1e-9) errors.push(issue("weight_share_sum", "pose.ground_contacts", "하중 접점의 weight_share 합은 1이어야 합니다."));
  }

  for (const [index, orientation] of (document.pose?.orientations ?? []).entries()) {
    validateEnum(
      orientation?.facing,
      ["forward", "backward", "inward", "outward", "up", "down", "toward_camera", "away_from_camera", "unknown"],
      "invalid_orientation",
      `pose.orientations[${index}].facing`,
      errors,
    );
  }

  const composition = document.composition;
  const aspect = composition?.canvas?.aspect_ratio;
  if (!(typeof aspect?.width === "number" && aspect.width > 0
    && typeof aspect?.height === "number" && aspect.height > 0)) {
    errors.push(issue("invalid_canvas_aspect_ratio", "composition.canvas.aspect_ratio", "width와 height는 0보다 커야 합니다."));
  }
  validateEnum(
    composition?.canvas?.orientation,
    ["portrait", "landscape", "square", "custom", "unknown"],
    "invalid_canvas_orientation",
    "composition.canvas.orientation",
    errors,
  );

  const subjects = Array.isArray(composition?.subjects) ? composition.subjects : [];
  const subjectIds = subjects.map((item) => item?.id).filter((value) => typeof value === "string");
  for (const id of new Set(duplicates(subjectIds))) {
    errors.push(issue("duplicate_composition_subject_id", "composition.subjects", `피사체 ID '${id}'가 중복됩니다.`));
  }
  if (!subjectIds.includes(composition?.pose_subject_id)) {
    errors.push(issue("unknown_pose_subject", "composition.pose_subject_id", "composition.subjects에 있는 ID를 가리켜야 합니다."));
  }
  subjects.forEach((subject, index) => {
    validateEnum(
      subject?.role,
      ["primary", "secondary", "background"],
      "invalid_composition_subject_role",
      `composition.subjects[${index}].role`,
      errors,
    );
    const bbox = subject?.bbox;
    const validBbox = isPlainObject(bbox)
      && isUnitNumber(bbox.x) && isUnitNumber(bbox.y)
      && typeof bbox.width === "number" && bbox.width > 0 && bbox.width <= 1
      && typeof bbox.height === "number" && bbox.height > 0 && bbox.height <= 1
      && bbox.x + bbox.width <= 1 + Number.EPSILON
      && bbox.y + bbox.height <= 1 + Number.EPSILON;
    if (!validBbox) {
      errors.push(issue("composition_bbox_out_of_bounds", `composition.subjects[${index}].bbox`, "bbox는 최종 화면 0부터 1 사이에 있어야 합니다."));
    }
    const center = subject?.center;
    if (!(isPlainObject(center) && isUnitNumber(center.x) && isUnitNumber(center.y))) {
      errors.push(issue("composition_center_out_of_bounds", `composition.subjects[${index}].center`, "center는 최종 화면 0부터 1 사이여야 합니다."));
    } else if (validBbox) {
      const expectedX = bbox.x + bbox.width / 2;
      const expectedY = bbox.y + bbox.height / 2;
      if (Math.abs(center.x - expectedX) > 0.005 || Math.abs(center.y - expectedY) > 0.005) {
        errors.push(issue("composition_center_mismatch", `composition.subjects[${index}].center`, "bbox 중심과 x, y 각각 0.005 이내로 맞아야 합니다."));
      }
    }
    for (const side of ["top", "right", "bottom", "left"]) {
      if (!isUnitNumber(subject?.crop?.[side])) {
        errors.push(issue("invalid_composition_crop", `composition.subjects[${index}].crop.${side}`, "0부터 1 사이여야 합니다."));
      }
    }
    validateEnum(
      subject?.facing_direction,
      ["forward", "backward", "left", "right", "toward_camera", "away_from_camera", "unknown"],
      "invalid_facing_direction",
      `composition.subjects[${index}].facing_direction`,
      errors,
    );
    for (const field of ["lead_room", "headroom", "footroom"]) {
      if (subject?.[field] != null && !isUnitNumber(subject[field])) {
        errors.push(issue("invalid_composition_spacing", `composition.subjects[${index}].${field}`, "0부터 1 사이이거나 null이어야 합니다."));
      }
    }
    if (!Number.isInteger(subject?.overlap_order) || subject.overlap_order < 1) {
      errors.push(issue("invalid_overlap_order", `composition.subjects[${index}].overlap_order`, "1 이상의 정수여야 합니다."));
    }
  });

  const horizon = composition?.horizon;
  if (![true, false, null].includes(horizon?.visible)) {
    errors.push(issue("invalid_horizon_visibility", "composition.horizon.visible", "true, false 또는 null이어야 합니다."));
  }
  if (horizon?.visible === true && !isUnitNumber(horizon.y)) {
    errors.push(issue("invalid_horizon_y", "composition.horizon.y", "보이는 지평선의 y는 0부터 1 사이여야 합니다."));
  }
  if (horizon?.visible === false && horizon.y != null) {
    errors.push(issue("hidden_horizon_has_y", "composition.horizon.y", "보이지 않는 지평선의 y는 null이어야 합니다."));
  }
  if (typeof horizon?.tilt_degrees !== "number" || !Number.isFinite(horizon.tilt_degrees)) {
    errors.push(issue("invalid_horizon_tilt", "composition.horizon.tilt_degrees", "유한한 숫자여야 합니다."));
  }

  const anchors = Array.isArray(composition?.anchors) ? composition.anchors : [];
  const anchorIds = anchors.map((item) => item?.id).filter((value) => typeof value === "string");
  for (const id of new Set(duplicates(anchorIds))) {
    errors.push(issue("duplicate_anchor_id", "composition.anchors", `기준점 ID '${id}'가 중복됩니다.`));
  }
  anchors.forEach((anchor, index) => {
    if (!isUnitNumber(anchor?.x) || !isUnitNumber(anchor?.y)) {
      errors.push(issue("anchor_out_of_bounds", `composition.anchors[${index}]`, "x와 y는 최종 화면 0부터 1 사이여야 합니다."));
    }
  });

  const sourceIds = new Set(referenceIds);
  for (const [index, entry] of (document.evidence ?? []).entries()) {
    for (const id of entry?.source_reference_ids ?? []) {
      if (!sourceIds.has(id)) errors.push(issue("unknown_reference", `evidence[${index}].source_reference_ids`, `Reference ID '${id}'를 찾지 못했습니다.`));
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
  return extension ? `${inputPath.slice(0, -extension.length)}.migrated${extension}` : `${inputPath}.migrated.yml`;
}

function deriveReportPath(outputPath) {
  const extension = extname(outputPath);
  return extension ? `${outputPath.slice(0, -extension.length)}.report.json` : `${outputPath}.report.json`;
}

function parseArguments(args) {
  const options = { input: null, template: join(here, "pose-mpd-authoring-template.md"), output: null, migrate: false, help: false };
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
      console.log("node validate-pose-mpd.mjs [MPD.yml] --check | --migrate [--output 결과.yml]");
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
      migration = migratePoseMpd(source, schema);
      document = migration.document;
      const outputPath = resolve(options.output);
      if (outputPath === inputPath) throw new Error("원본 덮어쓰기는 지원하지 않습니다.");
      writeFileSync(outputPath, serializeYaml(document), "utf8");
      writeFileSync(deriveReportPath(outputPath), `${JSON.stringify(migration.report, null, 2)}\n`, "utf8");
      console.log(`[저장] ${outputPath}`);
    }
    const validation = validatePoseMpd(document, schema);
    const migrationErrors = migration?.report.errors ?? [];
    printIssues("오류", [...migrationErrors, ...validation.errors]);
    printIssues("경고", validation.warnings);
    if (migrationErrors.length + validation.errors.length > 0) {
      console.log(`[FAIL] 오류 ${migrationErrors.length + validation.errors.length}개가 남았습니다.`);
      return 1;
    }
    console.log(`[PASS] 형식 검증을 통과했습니다. 경고 ${validation.warnings.length}개가 있습니다.`);
    console.log("이 검사는 형식과 수치 관계만 확인하며 Reference와의 시각적 일치는 확인하지 않습니다.");
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 2;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
