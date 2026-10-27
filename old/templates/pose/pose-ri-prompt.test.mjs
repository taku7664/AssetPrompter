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

const here = dirname(fileURLToPath(import.meta.url));
const templatesRoot = dirname(here);
const repoRoot = dirname(templatesRoot);
const templatePath = join(here, "pose-mpd-authoring-template.md");
const helperPath = join(templatesRoot, "mpd-ri-helper.mjs");

const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

function makePoseMpd(referencePath) {
  const template = readFileSync(templatePath, "utf8");
  const source = structuredClone(extractTemplateSchema(template).root);
  source.id = "pose-helper-prompt-test";
  source.name = "display mannequin prompt test";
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

test("Pose Helper는 입체 디스플레이 마네킹 RI 생성 Prompt를 컴파일한다", (context) => {
  const fixture = mkdtempSync(join(tmpdir(), "assetprompter-pose-prompt-"));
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
  const promptPath = join(outputDirectory, "RI.prompt.txt");
  assert.equal(existsSync(promptPath), true, "RI.prompt.txt가 없습니다.");
  assert.equal(existsSync(join(outputDirectory, "RI.svg")), false);
  assert.equal(existsSync(join(outputDirectory, "RI.run.json")), false);

  const prompt = readFileSync(promptPath, "utf8");
  assert.match(prompt, /입체 디스플레이 마네킹/);
  assert.match(prompt, /머리부터 손발까지 연속된 부피/);
  assert.match(prompt, /사각 판 몸통/);
  assert.match(prompt, /평면 SVG 도식/);
  assert.match(prompt, /format: "assetprompter_pose_ri_input"/);
  assert.doesNotMatch(prompt, /\{여기에 RI 실행 입력 YAML 전체를 붙여 넣기\}/);
  assert.ok(
    prompt.indexOf("[자세와 카메라 우선순위]") < prompt.indexOf("[마네킹 외형]"),
    "자세와 카메라 조건이 마네킹 외형보다 먼저 와야 합니다.",
  );
  assert.match(prompt, /camera_direction, camera_height와 projection을 먼저 맞추세요/);
  assert.match(prompt, /Reference의 자세 실루엣과 관절 경로가 마네킹 표면보다 우선/);

  const report = JSON.parse(
    readFileSync(join(outputDirectory, "verification-report.json"), "utf8"),
  );
  assert.equal(report.status, "pass");
  assert.equal(report.ri_mode, "prompt");
  assert.equal(report.checks.ri_prompt_rendered, true);
  assert.equal(report.checks.visual_result_checked, false);
  assert.equal(report.outputs.riPrompt, promptPath);
});
