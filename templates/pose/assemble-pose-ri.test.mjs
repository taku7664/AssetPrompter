import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  extractTemplateSchema,
  serializeYaml,
} from "./validate-pose-mpd.mjs";
import { compilePoseRiInput } from "./compile-pose-ri-input.mjs";
import { assemblePoseRi } from "./assemble-pose-ri.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const templatesRoot = dirname(here);
const repoRoot = dirname(templatesRoot);
const templatePath = join(here, "pose-mpd-authoring-template.md");
const helperPath = join(templatesRoot, "mpd-ri-helper.mjs");

// 1×1 opaque PNG. Geometry tests use normalized coordinates, so pixel count is irrelevant.
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

function makePoseMpd(referencePath) {
  const template = readFileSync(templatePath, "utf8");
  const source = structuredClone(extractTemplateSchema(template).root);
  source.id = "pose-helper-assembly-test";
  source.name = "helper assembly test";
  source.references = [{
    image_number: 1,
    id: "pose-ref-01",
    path: referencePath,
    sha256: createHash("sha256").update(PNG_BYTES).digest("hex").toUpperCase(),
    role: "pose_visual_source",
    copy_scope: ["pose_silhouette", "joint_layout", "orientation", "weight", "contact"],
    ignore_scope: ["character_identity", "hairstyle", "costume", "body_proportion", "expression", "style", "background"],
  }];
  source.pose.frame.source_reference_id = "pose-ref-01";
  source.pose.frame.crop_box_normalized = { x: 0, y: 0, width: 1, height: 1 };
  source.pose.frame.ground_line_y = 0.9;
  source.pose.landmarks = [
    { id: "head_top", anatomical_side: "center", position: { x: 0.55, y: 0.05 }, visibility: "observed" },
    { id: "chin", anatomical_side: "center", position: { x: 0.48, y: 0.16 }, visibility: "observed" },
    { id: "neck_base", anatomical_side: "center", position: { x: 0.5, y: 0.22 }, visibility: "observed" },
    { id: "right_shoulder", anatomical_side: "right", position: { x: 0.25, y: 0.25 }, visibility: "observed" },
    { id: "left_shoulder", anatomical_side: "left", position: { x: 0.75, y: 0.25 }, visibility: "observed" },
    { id: "right_elbow", anatomical_side: "right", position: { x: 0.2, y: 0.42 }, visibility: "observed" },
    { id: "left_elbow", anatomical_side: "left", position: { x: 0.8, y: 0.42 }, visibility: "observed" },
    { id: "right_wrist", anatomical_side: "right", position: { x: 0.2, y: 0.58 }, visibility: "observed" },
    { id: "left_wrist", anatomical_side: "left", position: { x: 0.8, y: 0.58 }, visibility: "observed" },
    { id: "pelvis_center", anatomical_side: "center", position: { x: 0.5, y: 0.52 }, visibility: "observed" },
    { id: "right_hip", anatomical_side: "right", position: { x: 0.38, y: 0.52 }, visibility: "observed" },
    { id: "left_hip", anatomical_side: "left", position: { x: 0.62, y: 0.52 }, visibility: "observed" },
    { id: "right_knee", anatomical_side: "right", position: { x: 0.4, y: 0.72 }, visibility: "observed" },
    { id: "left_knee", anatomical_side: "left", position: { x: 0.6, y: 0.72 }, visibility: "observed" },
    { id: "right_ankle", anatomical_side: "right", position: { x: 0.4, y: 0.91 }, visibility: "observed" },
    { id: "left_ankle", anatomical_side: "left", position: { x: 0.6, y: 0.91 }, visibility: "observed" },
  ];
  source.pose.connections = [
    { id: "shoulder_axis", from_landmark_id: "right_shoulder", to_landmark_id: "left_shoulder" },
    { id: "right_upper_arm", from_landmark_id: "right_shoulder", to_landmark_id: "right_elbow" },
    { id: "right_forearm", from_landmark_id: "right_elbow", to_landmark_id: "right_wrist" },
    { id: "left_upper_arm", from_landmark_id: "left_shoulder", to_landmark_id: "left_elbow" },
    { id: "left_forearm", from_landmark_id: "left_elbow", to_landmark_id: "left_wrist" },
    { id: "right_thigh", from_landmark_id: "right_hip", to_landmark_id: "right_knee" },
    { id: "right_lower_leg", from_landmark_id: "right_knee", to_landmark_id: "right_ankle" },
    { id: "left_thigh", from_landmark_id: "left_hip", to_landmark_id: "left_knee" },
    { id: "left_lower_leg", from_landmark_id: "left_knee", to_landmark_id: "left_ankle" },
  ];
  source.composition.canvas = { aspect_ratio: { width: 2, height: 3 }, orientation: "portrait" };
  source.composition.pose_subject_id = "subject_01";
  source.composition.subjects = [{
    id: "subject_01",
    role: "primary",
    bbox: { x: 0.25, y: 0.08, width: 0.5, height: 0.84 },
    center: { x: 0.5, y: 0.5 },
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    facing_direction: "forward",
    lead_room: null,
    headroom: 0.08,
    footroom: 0.08,
    overlap_order: 1,
  }];
  source.unknowns = [{ paths: ["pose.center_of_mass_normalized"], reason: "test unknown" }];
  return source;
}

test("Pose Helper는 실제 MPD를 받으면 RI와 Run 기록까지 직접 조립한다", (context) => {
  const fixture = mkdtempSync(join(tmpdir(), "assetprompter-pose-assembly-"));
  context.after(() => rmSync(fixture, { recursive: true, force: true }));
  const referenceDirectory = join(fixture, "references");
  const outputDirectory = join(fixture, "output");
  mkdirSync(referenceDirectory);
  const referencePath = join(referenceDirectory, "pose.png");
  const mpdPath = join(fixture, "pose.yml");
  writeFileSync(referencePath, PNG_BYTES);
  writeFileSync(mpdPath, serializeYaml(makePoseMpd(referencePath)), "utf8");

  const result = spawnSync(
    process.execPath,
    [helperPath, "--verify", templatePath, "--mpd", mpdPath, "--output", outputDirectory],
    { cwd: repoRoot, encoding: "utf8" },
  );

  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const riPath = join(outputDirectory, "RI.svg");
  const runPath = join(outputDirectory, "RI.run.json");
  assert.equal(existsSync(riPath), true, "RI.svg가 없습니다.");
  assert.equal(existsSync(runPath), true, "RI.run.json이 없습니다.");

  const svg = readFileSync(riPath, "utf8");
  assert.match(svg, /id="composition-canvas"/);
  assert.match(svg, /id="neutral-mannequin"/);
  assert.match(svg, /id="mannequin-head"/);
  assert.match(svg, /id="mannequin-head"[^>]*transform="rotate\(/);
  assert.match(svg, /id="mannequin-neck"/);
  assert.doesNotMatch(svg, /id="pose-source"|id="numeric-skeleton"|data:image\/png;base64,/);
  assert.doesNotMatch(svg, /preview_only|helper assembly test|Jookpub|Wikimedia/);

  const run = JSON.parse(readFileSync(runPath, "utf8"));
  assert.equal(run.approval_state, "preview_only");
  assert.ok(run.coordinate_roundtrip_max_error <= 1e-12);
  assert.deepEqual(run.canvas.aspect_ratio, { width: 2, height: 3 });
  assert.equal(run.pose_subject.id, "subject_01");
  assert.equal(run.output.path, riPath);

  const report = JSON.parse(
    readFileSync(join(outputDirectory, "verification-report.json"), "utf8"),
  );
  assert.equal(report.status, "pass");
  assert.equal(report.ri_mode, "source_assembly");
  assert.equal(report.checks.ri_assembled, true);
  assert.equal(report.checks.visual_result_checked, false);
  assert.equal(report.outputs.riOutput, riPath);
  assert.equal(report.outputs.riRun, runPath);
});

test("Pose 조립기는 원본 Reference의 SHA-256이 다르면 중단한다", (context) => {
  const fixture = mkdtempSync(join(tmpdir(), "assetprompter-pose-hash-"));
  context.after(() => rmSync(fixture, { recursive: true, force: true }));
  const referencePath = join(fixture, "pose.png");
  writeFileSync(referencePath, PNG_BYTES);
  const input = compilePoseRiInput(makePoseMpd(referencePath));
  input.references[0].sha256 = "0".repeat(64);

  assert.throws(
    () => assemblePoseRi(input, { outputPath: join(fixture, "RI.svg") }),
    /Reference SHA-256이 다릅니다/,
  );
  assert.equal(existsSync(join(fixture, "RI.svg")), false);
});
