#!/usr/bin/env node

// 폐기됨: Pose RI 0.6은 Helper가 만든 생성 Prompt로 입체 디스플레이 마네킹을 만듭니다.
// 이 0.2 SVG 조립기는 결정 이력 확인용이며 새 RI 산출에 사용하면 안 됩니다.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseYamlText } from "./validate-pose-mpd.mjs";

const RI_INPUT_FORMAT = "assetprompter_pose_ri_input";
const ASSEMBLER_VERSION = "0.2";
const LONG_EDGE = 1200;
const MANNEQUIN_FILL = "#c7cbd2";
const MANNEQUIN_EDGE = "#737984";
const GUIDE = "#8b94a3";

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
  if (bytes.length < 24 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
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

function canvasSize(aspect) {
  const width = requireNumber(aspect?.width, "composition.canvas.aspect_ratio.width");
  const height = requireNumber(aspect?.height, "composition.canvas.aspect_ratio.height");
  if (width <= 0 || height <= 0) throw new Error("캔버스 종횡비는 0보다 커야 합니다.");
  return width >= height
    ? { width: LONG_EDGE, height: LONG_EDGE * height / width }
    : { width: LONG_EDGE * width / height, height: LONG_EDGE };
}

function mapBbox(bbox, canvas) {
  return {
    x: bbox.x * canvas.width,
    y: bbox.y * canvas.height,
    width: bbox.width * canvas.width,
    height: bbox.height * canvas.height,
  };
}

function mapPosePoint(position, box) {
  return {
    x: box.x + requireNumber(position?.x, "landmark.position.x") * box.width,
    y: box.y + requireNumber(position?.y, "landmark.position.y") * box.height,
  };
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

function connectionWidth(id, box) {
  if (/torso|clavicle|shoulder|pelvis/.test(id)) return box.width * 0.13;
  if (/thigh/.test(id)) return box.width * 0.105;
  if (/lower_leg/.test(id)) return box.width * 0.085;
  if (/upper_arm/.test(id)) return box.width * 0.075;
  if (/forearm/.test(id)) return box.width * 0.062;
  if (/hand|foot|heel/.test(id)) return box.width * 0.055;
  return box.width * 0.07;
}

function point(landmarks, id, box) {
  const landmark = landmarks.get(id);
  return landmark ? mapPosePoint(landmark.position, box) : null;
}

function renderTorso(landmarks, box) {
  const rightShoulder = point(landmarks, "right_shoulder", box);
  const leftShoulder = point(landmarks, "left_shoulder", box);
  const rightHip = point(landmarks, "right_hip", box);
  const leftHip = point(landmarks, "left_hip", box);
  if (!(rightShoulder && leftShoulder && rightHip && leftHip)) return "";
  const points = [rightShoulder, leftShoulder, leftHip, rightHip]
    .map((item) => `${item.x},${item.y}`)
    .join(" ");
  return `<polygon id="mannequin-torso" points="${points}" fill="${MANNEQUIN_FILL}" stroke="${MANNEQUIN_EDGE}" stroke-width="${Math.max(1.5, box.width * 0.006)}" stroke-linejoin="round"/>`;
}

function renderHead(landmarks, box) {
  const top = point(landmarks, "head_top", box);
  const chin = point(landmarks, "chin", box);
  if (!(top && chin)) return "";
  const shoulderRight = point(landmarks, "right_shoulder", box);
  const shoulderLeft = point(landmarks, "left_shoulder", box);
  const shoulderSpan = shoulderRight && shoulderLeft
    ? Math.abs(shoulderLeft.x - shoulderRight.x)
    : box.width * 0.35;
  const cx = (top.x + chin.x) / 2;
  const cy = (top.y + chin.y) / 2;
  const ry = Math.max(Math.abs(chin.y - top.y) / 2, box.height * 0.035);
  const rx = Math.max(shoulderSpan * 0.22, box.width * 0.065);
  const angle = Math.atan2(chin.y - top.y, chin.x - top.x) * 180 / Math.PI - 90;
  return `<ellipse id="mannequin-head" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${angle} ${cx} ${cy})" fill="${MANNEQUIN_FILL}" stroke="${MANNEQUIN_EDGE}" stroke-width="${Math.max(1.5, box.width * 0.006)}"/>`;
}

function renderNeck(landmarks, box) {
  const chin = point(landmarks, "chin", box);
  const neckBase = point(landmarks, "neck_base", box);
  if (!(chin && neckBase)) return "";
  const width = Math.max(8, box.width * 0.08);
  const outlineWidth = Math.max(1.25, width * 0.06);
  return `<g id="mannequin-neck"><line x1="${chin.x}" y1="${chin.y}" x2="${neckBase.x}" y2="${neckBase.y}" stroke="${MANNEQUIN_EDGE}" stroke-width="${width + outlineWidth * 2}" stroke-linecap="round"/><line x1="${chin.x}" y1="${chin.y}" x2="${neckBase.x}" y2="${neckBase.y}" stroke="${MANNEQUIN_FILL}" stroke-width="${width}" stroke-linecap="round"/></g>`;
}

function renderExtremities(landmarks, box) {
  const ids = ["right_hand_tip", "left_hand_tip", "right_toe", "left_toe"];
  return ids.map((id) => {
    const value = point(landmarks, id, box);
    if (!value) return "";
    const isFoot = id.endsWith("toe");
    return `<ellipse class="mannequin-extremity" cx="${value.x}" cy="${value.y}" rx="${box.width * (isFoot ? 0.055 : 0.035)}" ry="${box.height * (isFoot ? 0.018 : 0.025)}" fill="${MANNEQUIN_FILL}" stroke="${MANNEQUIN_EDGE}" stroke-width="${Math.max(1, box.width * 0.004)}"/>`;
  }).join("");
}

function renderMannequin(input, box) {
  const landmarks = new Map((input.pose.landmarks ?? []).map((item) => [item.id, item]));
  if (landmarks.size === 0) throw new Error("마네킹을 만들 landmark가 없습니다.");
  const connections = orderConnections(input.pose.connections ?? [], input.pose.depth_relations ?? []);
  const limbs = connections
    .filter((connection) => connection.id !== "head_axis")
    .map((connection) => {
      const from = landmarks.get(connection.from_landmark_id);
      const to = landmarks.get(connection.to_landmark_id);
      if (!from || !to) throw new Error(`연결선 '${connection.id}'의 관절을 찾지 못했습니다.`);
      const start = mapPosePoint(from.position, box);
      const end = mapPosePoint(to.position, box);
      const width = Math.max(5, connectionWidth(connection.id, box));
      const outlineWidth = Math.max(1.25, width * 0.06);
      return `<line class="mannequin-limb-outline" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="${MANNEQUIN_EDGE}" stroke-width="${width + outlineWidth * 2}" stroke-linecap="round"/><line class="mannequin-limb" data-segment="${escapeXml(connection.id)}" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="${MANNEQUIN_FILL}" stroke-width="${width}" stroke-linecap="round"/>`;
    }).join("");
  const joints = [...landmarks.values()]
    .filter((landmark) => !["head_top", "chin"].includes(landmark.id))
    .map((landmark) => {
      const value = mapPosePoint(landmark.position, box);
      const radius = Math.max(3, box.width * 0.022);
      return `<circle class="mannequin-joint" cx="${value.x}" cy="${value.y}" r="${radius}" fill="${MANNEQUIN_FILL}"/>`;
    }).join("");
  const contacts = (input.pose.ground_contacts ?? []).flatMap((contact) => contact.contact_landmark_ids ?? [])
    .map((id) => point(landmarks, id, box))
    .filter(Boolean);
  const shadow = contacts.length > 0
    ? (() => {
      const xs = contacts.map((item) => item.x);
      const ys = contacts.map((item) => item.y);
      return `<ellipse class="ground-shadow" cx="${(Math.min(...xs) + Math.max(...xs)) / 2}" cy="${Math.max(...ys) + box.height * 0.012}" rx="${Math.max(box.width * 0.12, (Math.max(...xs) - Math.min(...xs)) / 2 + box.width * 0.04)}" ry="${box.height * 0.012}" fill="#30343a" opacity="0.18"/>`;
    })()
    : "";
  return `<g id="neutral-mannequin">${shadow}${limbs}${renderNeck(landmarks, box)}${renderTorso(landmarks, box)}${joints}${renderHead(landmarks, box)}${renderExtremities(landmarks, box)}</g>`;
}

function renderComposition(input, canvas, poseSubject) {
  const thirdLines = [1 / 3, 2 / 3].map((ratio) =>
    `<line x1="${canvas.width * ratio}" y1="0" x2="${canvas.width * ratio}" y2="${canvas.height}"/><line x1="0" y1="${canvas.height * ratio}" x2="${canvas.width}" y2="${canvas.height * ratio}"/>`,
  ).join("");
  const horizon = input.composition.horizon?.visible === true
    ? `<line id="horizon" x1="0" y1="${input.composition.horizon.y * canvas.height}" x2="${canvas.width}" y2="${input.composition.horizon.y * canvas.height}" stroke="#718096" stroke-width="2" stroke-dasharray="12 10"/>`
    : "";
  const subjects = [...(input.composition.subjects ?? [])]
    .sort((left, right) => left.overlap_order - right.overlap_order)
    .map((subject) => {
      const box = mapBbox(subject.bbox, canvas);
      if (subject.id === poseSubject.id) {
        return `<g id="pose-subject"><rect class="subject-bbox" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="none" stroke="${GUIDE}" stroke-width="2" stroke-dasharray="10 8" opacity="0.65"/>${renderMannequin(input, box)}</g>`;
      }
      return `<g class="layout-subject"><rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="${Math.min(box.width, box.height) * 0.08}" fill="#aeb5c0" opacity="0.22" stroke="${GUIDE}" stroke-width="2"/><text x="${box.x + 8}" y="${box.y + 22}" font-family="sans-serif" font-size="16" fill="#646b76">${escapeXml(subject.id)}</text></g>`;
    }).join("");
  const anchors = (input.composition.anchors ?? []).map((anchor) => {
    const x = anchor.x * canvas.width;
    const y = anchor.y * canvas.height;
    return `<g class="composition-anchor"><circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#b45309" stroke-width="2"/><path d="M ${x - 11} ${y} H ${x + 11} M ${x} ${y - 11} V ${y + 11}" stroke="#b45309" stroke-width="2"/></g>`;
  }).join("");
  return `<g id="composition-canvas"><rect width="${canvas.width}" height="${canvas.height}" fill="#f7f7f5"/><g id="thirds" stroke="#d7dbe1" stroke-width="1" opacity="0.7">${thirdLines}</g>${horizon}${subjects}${anchors}<rect x="1" y="1" width="${canvas.width - 2}" height="${canvas.height - 2}" fill="none" stroke="#59606b" stroke-width="2"/></g>`;
}

export function assemblePoseRi(input, {
  outputPath,
  runPath = null,
  referenceRoot = process.cwd(),
} = {}) {
  if (input?.format !== RI_INPUT_FORMAT) throw new Error(`format은 ${RI_INPUT_FORMAT}이어야 합니다.`);
  if (!outputPath) throw new Error("RI SVG 출력 경로가 필요합니다.");
  runPath ??= deriveRunPath(outputPath);
  const sourceReferenceId = input.pose?.frame?.source_reference_id;
  const reference = (input.references ?? []).find((item) => item.id === sourceReferenceId);
  if (!reference) throw new Error(`source_reference_id '${sourceReferenceId}'를 찾지 못했습니다.`);
  if (typeof reference.path !== "string" || reference.path.length === 0) {
    throw new Error(`Reference '${reference.id}'의 path가 필요합니다.`);
  }
  const referencePath = isAbsolute(reference.path) ? resolve(reference.path) : resolve(referenceRoot, reference.path);
  if (!existsSync(referencePath)) throw new Error(`원본 Reference를 찾지 못했습니다: ${referencePath}`);
  const imageBytes = readFileSync(referencePath);
  const sourceHash = sha256(imageBytes);
  if (reference.sha256 && sourceHash !== String(reference.sha256).toUpperCase()) {
    throw new Error(`Reference SHA-256이 다릅니다: ${reference.id}`);
  }
  const image = readImageSize(imageBytes, referencePath);
  const canvas = canvasSize(input.composition?.canvas?.aspect_ratio);
  const poseSubject = (input.composition?.subjects ?? [])
    .find((subject) => subject.id === input.composition.pose_subject_id);
  if (!poseSubject) throw new Error("composition.pose_subject_id가 가리키는 피사체를 찾지 못했습니다.");
  const poseBox = mapBbox(poseSubject.bbox, canvas);
  const compositionSvg = renderComposition(input, canvas, poseSubject);
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(canvas.width)}" height="${Math.round(canvas.height)}" viewBox="0 0 ${canvas.width} ${canvas.height}">${compositionSvg}</svg>\n`;
  writeFileSync(outputPath, svg, "utf8");

  const checks = (input.pose.landmarks ?? []).map((landmark) => {
    const rendered = mapPosePoint(landmark.position, poseBox);
    const recovered = {
      x: (rendered.x - poseBox.x) / poseBox.width,
      y: (rendered.y - poseBox.y) / poseBox.height,
    };
    return Math.max(
      Math.abs(recovered.x - landmark.position.x),
      Math.abs(recovered.y - landmark.position.y),
    );
  });
  const coordinateRoundtripMaxError = checks.length > 0 ? Math.max(...checks) : 0;
  const outputHash = sha256(readFileSync(outputPath));
  const run = {
    format: "assetprompter_pose_composition_ri_run",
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
      crop_box_normalized: input.pose.frame.crop_box_normalized,
    },
    canvas: {
      aspect_ratio: input.composition.canvas.aspect_ratio,
      output_width: canvas.width,
      output_height: canvas.height,
    },
    pose_subject: { id: poseSubject.id, bbox: poseSubject.bbox, output_bbox: poseBox },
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
    console.log(`[저장] Pose·Composition 마네킹 RI를 조립했습니다: ${result.outputPath}`);
    console.log(`[기록] Pose·Composition RI Run을 저장했습니다: ${result.runPath}`);
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 1;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
