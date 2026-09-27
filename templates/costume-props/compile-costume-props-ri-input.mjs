#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseYamlText, serializeYaml, validateCostumeMpd } from "./validate-costume-props-mpd.mjs";

export function compileCostumeRiAssemblyInput(document, { allowEmptyReferences = false } = {}) {
  const validation = validateCostumeMpd(document, { allowEmptyReferences });
  if (validation.errors.length > 0) {
    throw new Error(`Costume MPD가 규격을 통과하지 못했습니다: ${validation.errors.map((entry) => `${entry.path} (${entry.code})`).join(", ")}`);
  }
  return {
    format: "assetprompter_costume_ri_assembly_input",
    compiler_version: "0.1",
    source_mpd: {
      id: document.id,
      schema_version: document.schema_version,
      version: document.version,
      mpd_number: document.mpd_number,
      name: document.name,
    },
    references: document.references.map(({ image_number, id, path, sha256, observed_views, use_for }) => ({
      image_number, id, path, sha256, observed_views, use_for,
    })),
    clarifications: structuredClone(document.costume_set.clarifications),
    evidence: document.evidence.map(({ path, state, source_reference_ids }) => ({ path, state, source_reference_ids })),
    unknowns: structuredClone(document.unknowns),
    assembly_path: null,
    crops: [],
  };
}

function parseArguments(args) {
  const options = { input: null, output: null, allowEmptyTemplate: false, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--help" || value === "-h") options.help = true;
    else if (value === "--allow-empty-template") options.allowEmptyTemplate = true;
    else if (value === "--output") {
      index += 1;
      if (!args[index]) throw new Error("--output 뒤에 경로가 필요합니다.");
      options.output = args[index];
    } else if (value.startsWith("-")) throw new Error(`알 수 없는 옵션입니다: ${value}`);
    else if (!options.input) options.input = value;
    else throw new Error("입력 파일은 하나만 지정할 수 있습니다.");
  }
  if (!options.input && !options.help) throw new Error("Costume MPD 파일 경로가 필요합니다.");
  if (options.input && !options.output) {
    const extension = extname(options.input);
    options.output = extension ? `${options.input.slice(0, -extension.length)}.ri${extension}` : `${options.input}.ri.yml`;
  }
  return options;
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    if (options.help) {
      console.log("node compile-costume-props-ri-input.mjs MPD.yml [--output MPD.ri.yml]");
      return 0;
    }
    const inputPath = resolve(options.input);
    const outputPath = resolve(options.output);
    if (!existsSync(inputPath)) throw new Error(`MPD 파일을 찾지 못했습니다: ${inputPath}`);
    if (inputPath === outputPath) throw new Error("MPD 원본을 덮어쓸 수 없습니다.");
    const document = parseYamlText(readFileSync(inputPath, "utf8"), inputPath);
    const compiled = compileCostumeRiAssemblyInput(document, { allowEmptyReferences: options.allowEmptyTemplate });
    writeFileSync(outputPath, serializeYaml(compiled), "utf8");
    console.log(`[저장] Costume RI 조립 입력: ${outputPath}`);
    console.log("원본 시트 채택 또는 원본 crop/Atlas 조립 경로는 아직 선택하지 않았습니다.");
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = runCli(process.argv.slice(2));
}
