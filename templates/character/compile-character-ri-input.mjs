#!/usr/bin/env node

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { parseYamlText, serializeYaml } from "./validate-character-mpd.mjs";

const RI_INPUT_FORMAT = "assetprompter_character_ri_input";
const COMPILER_VERSION = "0.1";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function pruneEmpty(value) {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    const items = value
      .map((item) => pruneEmpty(item))
      .filter((item) => item !== undefined);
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

function tokenizeDataPath(path) {
  if (typeof path !== "string" || path.length === 0) return [];
  const tokens = [];
  const pattern = /([^.[\]]+)|\[(\d+)\]/g;
  let match;
  while ((match = pattern.exec(path)) !== null) {
    tokens.push(match[1] ?? Number(match[2]));
  }
  return tokens;
}

function dataPathExists(root, path) {
  const tokens = tokenizeDataPath(path);
  if (tokens.length === 0) return false;
  let current = root;
  for (const token of tokens) {
    if (Array.isArray(current) && Number.isInteger(token)) {
      if (token < 0 || token >= current.length) return false;
      current = current[token];
    } else if (isPlainObject(current) && typeof token === "string" && hasOwn(current, token)) {
      current = current[token];
    } else {
      return false;
    }
  }
  return current !== null && current !== undefined;
}

function uniqueStrings(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value) => typeof value === "string" && value.length > 0))];
}

function filterPriorityPaths(priorities, compiledRoot) {
  if (!isPlainObject(priorities)) return undefined;
  const filtered = {};
  for (const key of ["extreme_regions", "compensation_locks"]) {
    const paths = uniqueStrings(priorities[key]).filter((path) => dataPathExists(compiledRoot, path));
    if (paths.length > 0) filtered[key] = paths;
  }
  return pruneEmpty(filtered);
}

function attachPriorities(compiledRoot, priorities) {
  if (!priorities) return;
  const guide = compiledRoot.identity?.body?.proportion_guide;
  if (isPlainObject(guide)) guide.generation_priorities = priorities;
}

export function compileCharacterRiInput(source) {
  if (!isPlainObject(source)) {
    throw new Error("Character MPD의 최상위 값은 객체여야 합니다.");
  }
  if (source.format !== "assetprompter_mpd") {
    throw new Error("format은 assetprompter_mpd여야 합니다.");
  }
  if (source.type !== "character") {
    throw new Error("type은 character여야 합니다.");
  }

  const identitySource = structuredClone(source.identity ?? {});
  const guide = identitySource?.body?.proportion_guide;
  let originalPriorities;
  if (isPlainObject(guide)) {
    originalPriorities = structuredClone(guide.generation_priorities);
    delete guide.generation_priorities;
    delete guide.measurement_contexts;
    delete guide.acceptance;
  }

  const compiled = pruneEmpty({
    format: RI_INPUT_FORMAT,
    compiler_version: COMPILER_VERSION,
    source_mpd: {
      id: source.id,
      schema_version: source.schema_version,
      version: source.version,
      name: source.name,
    },
    reference_ids: uniqueStrings(source.references?.map((reference) => reference?.id)),
    identity: identitySource,
    output_status:
      Array.isArray(source.unknowns) && source.unknowns.length > 0 ? "preview_only" : undefined,
  });

  const priorities = filterPriorityPaths(originalPriorities, compiled);
  attachPriorities(compiled, priorities);
  return compiled;
}

function deriveOutputPath(inputPath) {
  const extension = extname(inputPath);
  return extension
    ? `${inputPath.slice(0, -extension.length)}.ri${extension}`
    : `${inputPath}.ri.yml`;
}

function parseArguments(args) {
  const options = { input: null, output: null, help: false };
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--help" || value === "-h") {
      options.help = true;
    } else if (value === "--output") {
      index += 1;
      if (!args[index]) throw new Error("--output 뒤에 경로가 필요합니다.");
      options.output = args[index];
    } else if (value.startsWith("-")) {
      throw new Error(`알 수 없는 옵션입니다: ${value}`);
    } else if (options.input === null) {
      options.input = value;
    } else {
      throw new Error(`입력 파일은 하나만 지정할 수 있습니다: ${value}`);
    }
  }
  if (!options.input && !options.help) throw new Error("Character MPD 입력 파일 경로가 필요합니다.");
  if (options.input) options.output ??= deriveOutputPath(options.input);
  return options;
}

export function runCli(args) {
  try {
    const options = parseArguments(args);
    if (options.help) {
      console.log("node compile-character-ri-input.mjs MPD.yml [--output MPD.ri.yml]");
      return 0;
    }
    const inputPath = resolve(options.input);
    const outputPath = resolve(options.output);
    if (!existsSync(inputPath)) throw new Error(`입력 파일을 찾지 못했습니다: ${inputPath}`);
    if (inputPath === outputPath) throw new Error("원본 MPD를 덮어쓸 수 없습니다.");

    const inputText = readFileSync(inputPath, "utf8");
    const source = parseYamlText(inputText, inputPath);
    const compiled = compileCharacterRiInput(source);
    const outputText = serializeYaml(compiled);
    writeFileSync(outputPath, outputText, "utf8");

    console.log(`[저장] RI 실행 입력을 저장했습니다: ${outputPath}`);
    console.log(`[경량화] ${Buffer.byteLength(inputText, "utf8")} bytes → ${Buffer.byteLength(outputText, "utf8")} bytes`);
    return 0;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    return 1;
  }
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = runCli(process.argv.slice(2));
