#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseYamlText, serializeYaml } from "./validate-style-mpd.mjs";

const RI_INPUT_FORMAT = "assetprompter_style_ri_input";
const COMPILER_VERSION = "0.1";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pruneEmpty(value) {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const items = value.map(pruneEmpty).filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value)
      .map(([key, child]) => [key, pruneEmpty(child)])
      .filter(([, child]) => child !== undefined);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

function sortReferences(references) {
  if (!Array.isArray(references)) return [];
  return [...references]
    .filter((reference) => isPlainObject(reference) && typeof reference.id === "string")
    .sort((left, right) => left.image_number - right.image_number)
    .map((reference) => ({
      image_number: reference.image_number,
      id: reference.id,
      path: reference.path,
      sha256: reference.sha256,
      usage_scope: reference.usage_scope,
      crop_box_normalized: reference.crop_box_normalized,
      copy_scope: reference.copy_scope,
      priority: reference.priority,
    }));
}

export function compileStyleRiInput(source) {
  if (!isPlainObject(source)) throw new Error("Style MPD의 최상위 값은 객체여야 합니다.");
  if (source.format !== "assetprompter_mpd") throw new Error("format은 assetprompter_mpd여야 합니다.");
  if (source.type !== "style") throw new Error("type은 style이어야 합니다.");

  const references = sortReferences(source.references);
  return pruneEmpty({
    format: RI_INPUT_FORMAT,
    compiler_version: COMPILER_VERSION,
    source_mpd: {
      id: source.id,
      schema_version: source.schema_version,
      version: source.version,
      name: source.name,
    },
    reference_ids: references.map((reference) => reference.id),
    references,
    application: structuredClone(source.application ?? {}),
    output_status: Array.isArray(source.unknowns) && source.unknowns.length > 0
      ? "preview_only"
      : undefined,
  });
}

function deriveOutputPath(inputPath) {
  const extension = extname(inputPath);
  return extension ? `${inputPath.slice(0, -extension.length)}.ri${extension}` : `${inputPath}.ri.yml`;
}

function parseArguments(args) {
  const options = { input: null, output: null, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--help" || value === "-h") options.help = true;
    else if (value === "--output") {
      index += 1;
      if (!args[index]) throw new Error("--output 뒤에 경로가 필요합니다.");
      options.output = args[index];
    } else if (value.startsWith("-")) throw new Error(`알 수 없는 옵션입니다: ${value}`);
    else if (options.input === null) options.input = value;
    else throw new Error(`입력 파일은 하나만 지정할 수 있습니다: ${value}`);
  }
  if (!options.input && !options.help) throw new Error("Style MPD 입력 파일 경로가 필요합니다.");
  if (options.input) options.output ??= deriveOutputPath(options.input);
  return options;
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    if (options.help) {
      console.log("node compile-style-ri-input.mjs MPD.yml [--output MPD.ri.yml]");
      return 0;
    }
    const inputPath = resolve(options.input);
    const outputPath = resolve(options.output);
    if (!existsSync(inputPath)) throw new Error(`입력 파일을 찾지 못했습니다: ${inputPath}`);
    if (inputPath === outputPath) throw new Error("원본 MPD를 덮어쓸 수 없습니다.");
    const inputText = readFileSync(inputPath, "utf8");
    const outputText = serializeYaml(compileStyleRiInput(parseYamlText(inputText, inputPath)));
    writeFileSync(outputPath, outputText, "utf8");
    console.log(`[저장] RI 조립 입력을 저장했습니다: ${outputPath}`);
    console.log(`[경량화] ${Buffer.byteLength(inputText, "utf8")} bytes → ${Buffer.byteLength(outputText, "utf8")} bytes`);
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 1;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
