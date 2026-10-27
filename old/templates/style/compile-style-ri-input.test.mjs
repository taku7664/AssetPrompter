import assert from "node:assert/strict";
import test from "node:test";

import { compileStyleRiInput } from "./compile-style-ri-input.mjs";

test("전체 Style MPD에서 RI 조립에 필요한 값과 Reference 순서만 컴파일한다", () => {
  const source = {
    format: "assetprompter_mpd",
    schema_version: "0.3",
    id: "style-01",
    type: "style",
    version: 2,
    name: "oil rendering",
    references: [
      {
        image_number: 2,
        id: "texture",
        path: "texture.png",
        sha256: "def",
        role: "style_visual_source",
        usage_scope: "internal_validation",
        crop_box_normalized: { x: 0.1, y: 0.2, width: 0.8, height: 0.7 },
        copy_scope: ["material_rendering", "surface_texture"],
        priority: 2,
      },
      {
        image_number: 1,
        id: "color",
        path: "color.png",
        sha256: "abc",
        role: "style_visual_source",
        usage_scope: "internal_validation",
        crop_box_normalized: { x: 0, y: 0, width: 1, height: 1 },
        copy_scope: ["coloring", "shading"],
        priority: 1,
      },
    ],
    application: {
      merge_policy: "scoped",
      required_consistency: ["coloring", "shading"],
      optional_scopes: ["surface_texture"],
    },
    evidence: [{ path: "references[0].copy_scope", state: "observed", source_reference_ids: ["texture"], confidence: "high", note: null }],
    unknowns: [{ paths: ["references[1].sha256"], reason: "not recorded" }],
  };

  const output = compileStyleRiInput(source);
  assert.equal(output.format, "assetprompter_style_ri_input");
  assert.equal(output.compiler_version, "0.1");
  assert.deepEqual(output.reference_ids, ["color", "texture"]);
  assert.deepEqual(output.references.map((item) => item.id), ["color", "texture"]);
  assert.equal("role" in output.references[0], false);
  assert.equal("evidence" in output, false);
  assert.equal("unknowns" in output, false);
  assert.equal(output.output_status, "preview_only");
});

test("미확정 항목이 없으면 Preview 상태를 만들지 않는다", () => {
  const output = compileStyleRiInput({
    format: "assetprompter_mpd",
    schema_version: "0.3",
    id: "style-01",
    type: "style",
    version: 1,
    name: "style",
    references: [],
    application: { merge_policy: "scoped", required_consistency: [], optional_scopes: [] },
    unknowns: [],
  });

  assert.equal("output_status" in output, false);
});

test("Style MPD가 아니면 거부한다", () => {
  assert.throws(
    () => compileStyleRiInput({ format: "assetprompter_mpd", type: "character" }),
    /type은 style이어야 합니다/,
  );
});
