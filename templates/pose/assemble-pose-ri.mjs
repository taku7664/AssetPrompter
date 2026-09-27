#!/usr/bin/env node

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseYamlText } from "./validate-pose-mpd.mjs";

const RI_INPUT_FORMAT = "assetprompter_pose_ri_input";
const ASSEMBLER_VERSION = "0.1";
const PANEL_HEIGHT = 1200;
const COLORS = { left: "#2476ff", right: "#e5484d", center: "#262b33" };

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex").toUpperCase();
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function readPngSize(bytes) {
  const signature = "89504e470d0a1a0a";
  if (bytes.length < 24 || bytes.subarray(0, 8).toString("hex") !== signature) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), mime: "image/png" };
}

function readJpegSize(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd8 || marker === 0xd9) continue;
    if (offset + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) break;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 7) break;
      return {
        width: bytes.readUInt16BE(offset + 5),
        height: bytes.readUInt16BE(offset + 3),
        mime: "image/jpeg",
      };
    }
    offset += length;
  }
  return null;
}

function readImageSize(bytes, path) {
  const metadata = readPngSize(bytes) ?? readJpegSize(bytes);
  if (!metadata || metadata.width <= 0 || metadata.height <= 0) {
    throw new Error(`PNG 또는 JPEG 크기를 읽을 수 없습니다: ${path}`);
  }
  return metadata;
}

function requireNumber(value, label) {
  if (!Number.isFinite(value)) throw new Error(`${label}은 유한한 수여야 합니다.`);
  return value;
}

function validateCrop(crop) {
  if (!crop || typeof crop !== "object") throw new Error("pose.frame.crop_box_normalized가 필요합니다.");
  const x = requireNumber(crop.x, "crop.x");
  const y = requireNumber(crop.y, "crop.y");
  const width = requireNumber(crop.width, "crop.width");
  const height = requireNumber(crop.height, "crop.height");
  if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1 || y + height > 1) {
    throw new Error("crop_box_normalized는 원본 0..1 범위 안에 있어야 합니다.");
  }
  return { x, y, width, height };
}

function orderConnections(connections, relations) {
  const byId = new Map(connections.map((connection) => [connection.id, connection]));
  const incoming = new Map(connections.map((connection) => [connection.id, 0]));
  const outgoing = new Map(connections.map((connection) => [connection.id, []]));
  for (const relation of relations ?? []) {
    const nearer = relation?.nearer_subject_id;
    const farther = relation?.farther_subject_id;
    if (!byId.has(nearer) || !byId.has(farther)) continue;
    outgoing.get(farther).push(nearer);
    incoming.set(nearer, incoming.get(nearer) + 1);
  }
  const queue = connections.filter((connection) => incoming.get(connection.id) === 0);
  const ordered = [];
  while (queue.length > 0) {
    const current = queue.shift();
    ordered.push(current);
    for (const next of outgoing.get(current.id)) {
      incoming.set(next, incoming.get(next) - 1);
      if (incoming.get(next) === 0) queue.push(byId.get(next));
    }
  }
  return ordered.length === connections.length ? ordered : connections;
}

function mapPoint(position, panelX, panelWidth) {
  return {
    x: panelX + requireNumber(position?.x, "landmark.position.x") * panelWidth,
    y: requireNumber(position?.y, "landmark.position.y") * PANEL_HEIGHT,
  };
}

function renderSkeleton(input, panelX, panelWidth) {
  const landmarks = new Map((input.pose.landmarks ?? []).map((item) => [item.id, item]));
  if (landmarks.size === 0) throw new Error("그릴 landmark가 없습니다.");
  const connections = orderConnections(input.pose.connections ?? [], input.pose.depth_relations ?? []);
  const lineWidth = Math.max(3, panelWidth * 0.012);
  const pointRadius = Math.max(4, panelWidth * 0.014);
  const lines = connections.map((connection) => {
    const from = landmarks.get(connection.from_landmark_id);
    const to = landmarks.get(connection.to_landmark_id);
    if (!from || !to) throw new Error(`연결선 '${connection.id}'의 관절을 찾지 못했습니다.`);
    const start = mapPoint(from.position, panelX, panelWidth);
    const end = mapPoint(to.position, panelX, panelWidth);
    const side = from.anatomical_side === to.anatomical_side ? from.anatomical_side : "center";
    return `<line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="${COLORS[side] ?? COLORS.center}" stroke-width="${lineWidth}" stroke-linecap="round"/>`;
  }).join("");
  const points = [...landmarks.values()].map((landmark) => {
    const point = mapPoint(landmark.position, panelX, panelWidth);
    const color = COLORS[landmark.anatomical_side] ?? COLORS.center;
    return `<circle cx="${point.x}" cy="${point.y}" r="${pointRadius}" fill="#fff" stroke="${color}" stroke-width="${Math.max(2, lineWidth * 0.5)}"/>`;
  }).join("");
  const groundY = input.pose.frame.ground_line_y;
  const ground = Number.isFinite(groundY)
    ? `<line x1="${panelX}" y1="${groundY * PANEL_HEIGHT}" x2="${panelX + panelWidth}" y2="${groundY * PANEL_HEIGHT}" stroke="#0f9d68" stroke-width="${Math.max(2, lineWidth * 0.45)}" stroke-dasharray="${lineWidth * 1.8} ${lineWidth * 1.4}"/>`
    : "";
  const contacts = (input.pose.ground_contacts ?? []).flatMap((contact) =>
    (contact.contact_landmark_ids ?? []).map((id, pointIndex) => ({ id, contact, pointIndex })),
  ).map(({ id, contact, pointIndex }) => {
    const landmark = landmarks.get(id);
    if (!landmark) return "";
    const point = mapPoint(landmark.position, panelX, panelWidth);
    const dash = contact.contact_type === "unknown" ? ` stroke-dasharray="${lineWidth} ${lineWidth}"` : "";
    const fill = contact.bears_weight === true ? "#0f9d68" : "none";
    const weight = pointIndex === 0 && Number.isFinite(contact.weight_share)
      ? `<text x="${point.x + pointRadius * 2.2}" y="${point.y - pointRadius * 1.2}" font-family="sans-serif" font-size="${pointRadius * 1.3}" fill="#0f7a52">${Math.round(contact.weight_share * 100)}%</text>`
      : "";
    return `<circle cx="${point.x}" cy="${point.y}" r="${pointRadius * 1.9}" fill="${fill}" fill-opacity="0.22" stroke="#0f9d68" stroke-width="${Math.max(2, lineWidth * 0.45)}"${dash}/>${weight}`;
  }).join("");
  const center = input.pose.center_of_mass_normalized;
  const centerOfMass = Number.isFinite(center?.x) && Number.isFinite(center?.y)
    ? (() => {
      const point = mapPoint(center, panelX, panelWidth);
      const size = pointRadius * 1.4;
      return `<path d="M ${point.x - size} ${point.y} H ${point.x + size} M ${point.x} ${point.y - size} V ${point.y + size}" stroke="#a855f7" stroke-width="${Math.max(2, lineWidth * 0.55)}"/>`;
    })()
    : "";
  const legendY = Math.max(18, pointRadius * 2.2);
  const legend = `<g aria-label="anatomical-side-legend"><circle cx="${panelX + panelWidth - pointRadius * 7.5}" cy="${legendY}" r="${pointRadius * 0.7}" fill="${COLORS.right}"/><text x="${panelX + panelWidth - pointRadius * 6.2}" y="${legendY + pointRadius * 0.45}" font-family="sans-serif" font-size="${pointRadius * 1.4}" fill="#262b33">R</text><circle cx="${panelX + panelWidth - pointRadius * 3.3}" cy="${legendY}" r="${pointRadius * 0.7}" fill="${COLORS.left}"/><text x="${panelX + panelWidth - pointRadius * 2}" y="${legendY + pointRadius * 0.45}" font-family="sans-serif" font-size="${pointRadius * 1.4}" fill="#262b33">L</text></g>`;
  return `${lines}${points}${ground}${contacts}${centerOfMass}${legend}`;
}

export function assemblePoseRi(input, {
  outputPath,
  runPath = null,
  referenceRoot = process.cwd(),
} = {}) {
  if (input?.format !== RI_INPUT_FORMAT) throw new Error(`format은 ${RI_INPUT_FORMAT}이어야 합니다.`);
  if (!outputPath) throw new Error("RI SVG 출력 경로가 필요합니다.");
  runPath ??= deriveRunPath(outputPath);
  const crop = validateCrop(input.pose?.frame?.crop_box_normalized);
  const sourceReferenceId = input.pose?.frame?.source_reference_id;
  const reference = (input.references ?? []).find((item) => item.id === sourceReferenceId);
  if (!reference) throw new Error(`source_reference_id '${sourceReferenceId}'를 찾지 못했습니다.`);
  if (typeof reference.path !== "string" || reference.path.length === 0) {
    throw new Error(`Reference '${reference.id}'의 path가 필요합니다.`);
  }
  const referencePath = isAbsolute(reference.path)
    ? resolve(reference.path)
    : resolve(referenceRoot, reference.path);
  if (!existsSync(referencePath)) throw new Error(`원본 Reference를 찾지 못했습니다: ${referencePath}`);
  const imageBytes = readFileSync(referencePath);
  const sourceHash = sha256(imageBytes);
  if (reference.sha256 && sourceHash !== String(reference.sha256).toUpperCase()) {
    throw new Error(`Reference SHA-256이 다릅니다: ${reference.id}`);
  }
  const image = readImageSize(imageBytes, referencePath);
  const cropPixels = {
    x: crop.x * image.width,
    y: crop.y * image.height,
    width: crop.width * image.width,
    height: crop.height * image.height,
  };
  const scale = PANEL_HEIGHT / cropPixels.height;
  const panelWidth = cropPixels.width * scale;
  const canvasWidth = panelWidth * 2;
  const imageX = -cropPixels.x * scale;
  const imageY = -cropPixels.y * scale;
  const dataUri = `data:${image.mime};base64,${imageBytes.toString("base64")}`;
  const skeleton = renderSkeleton(input, panelWidth, panelWidth);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(canvasWidth)}" height="${PANEL_HEIGHT}" viewBox="0 0 ${canvasWidth} ${PANEL_HEIGHT}"><defs><clipPath id="source-crop"><rect width="${panelWidth}" height="${PANEL_HEIGHT}"/></clipPath></defs><g id="pose-source" clip-path="url(#source-crop)"><image href="${escapeXml(dataUri)}" x="${imageX}" y="${imageY}" width="${image.width * scale}" height="${image.height * scale}" preserveAspectRatio="none"/></g><g id="numeric-skeleton"><rect x="${panelWidth}" width="${panelWidth}" height="${PANEL_HEIGHT}" fill="#f8f9fb"/><line x1="${panelWidth}" y1="0" x2="${panelWidth}" y2="${PANEL_HEIGHT}" stroke="#c7ccd4" stroke-width="2"/>${skeleton}</g></svg>\n`;
  writeFileSync(outputPath, svg, "utf8");

  const checks = (input.pose.landmarks ?? []).map((landmark) => {
    const rendered = mapPoint(landmark.position, panelWidth, panelWidth);
    const recovered = {
      x: (rendered.x - panelWidth) / panelWidth,
      y: rendered.y / PANEL_HEIGHT,
    };
    return Math.max(
      Math.abs(recovered.x - landmark.position.x),
      Math.abs(recovered.y - landmark.position.y),
    );
  });
  const coordinateRoundtripMaxError = checks.length > 0 ? Math.max(...checks) : 0;
  const outputHash = sha256(readFileSync(outputPath));
  const run = {
    format: "assetprompter_pose_ri_run",
    version: 1,
    assembler_version: ASSEMBLER_VERSION,
    source_mpd: input.source_mpd,
    compiler_version: input.compiler_version,
    approval_state: input.output_status === "preview_only" ? "preview_only" : "review_required",
    source: {
      reference_id: reference.id,
      path: referencePath,
      sha256: sourceHash,
      dimensions: { width: image.width, height: image.height },
      crop_box_normalized: crop,
      crop_pixels: cropPixels,
    },
    panels: {
      pose_source: { x: 0, y: 0, width: panelWidth, height: PANEL_HEIGHT },
      numeric_skeleton: { x: panelWidth, y: 0, width: panelWidth, height: PANEL_HEIGHT },
    },
    coordinate_roundtrip_max_error: coordinateRoundtripMaxError,
    output: { path: resolve(outputPath), sha256: outputHash },
    visual_result_checked: false,
  };
  writeFileSync(runPath, `${JSON.stringify(run, null, 2)}\n`, "utf8");
  return { outputPath: resolve(outputPath), runPath: resolve(runPath), run };
}

function deriveRunPath(outputPath) {
  return extname(outputPath).toLowerCase() === ".svg"
    ? `${outputPath.slice(0, -4)}.run.json`
    : `${outputPath}.run.json`;
}

function parseArguments(args) {
  const options = { input: null, output: null, runOutput: null, referenceRoot: process.cwd() };
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (["--output", "--run-output", "--reference-root"].includes(value)) {
      index += 1;
      if (!args[index]) throw new Error(`${value} 뒤에 경로가 필요합니다.`);
      if (value === "--output") options.output = args[index];
      else if (value === "--run-output") options.runOutput = args[index];
      else options.referenceRoot = args[index];
    } else if (value.startsWith("-")) throw new Error(`알 수 없는 옵션입니다: ${value}`);
    else if (options.input === null) options.input = value;
    else throw new Error(`입력 파일은 하나만 지정할 수 있습니다: ${value}`);
  }
  if (!options.input) throw new Error("Pose RI 입력 파일 경로가 필요합니다.");
  if (!options.output) throw new Error("--output 뒤에 RI SVG 경로가 필요합니다.");
  options.runOutput ??= deriveRunPath(options.output);
  return options;
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    const inputPath = resolve(options.input);
    const outputPath = resolve(options.output);
    const runPath = resolve(options.runOutput);
    const input = parseYamlText(readFileSync(inputPath, "utf8"), inputPath);
    const result = assemblePoseRi(input, {
      outputPath,
      runPath,
      referenceRoot: resolve(options.referenceRoot),
    });
    console.log(`[저장] Pose RI를 조립했습니다: ${result.outputPath}`);
    console.log(`[기록] Pose RI Run을 저장했습니다: ${result.runPath}`);
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 1;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
