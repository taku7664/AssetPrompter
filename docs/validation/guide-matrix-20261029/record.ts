import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const base = 'docs/validation/guide-matrix-20261029/';
const generated = 'C:/Users/박주형/.codex/generated_images/01a17ba1-e79a-7693-880e-8fec3ed881c3/';
const files = {
  baseline: 'exec-6e845034-5a5a-4c84-9741-1fa76c634052.png',
  repeat: 'exec-370879a3-9a3b-4bcc-9e27-eb393d5744be.png',
  style: 'exec-f77bbe6c-0940-4d60-aa46-973d34753862.png',
  pose: 'exec-1c5d5a7a-632a-4f7b-8f27-d65f9fbd8d5e.png',
  expression: 'exec-7a486c37-395b-4e03-9d30-37ee63d46b61.png',
};
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
for (const [variant, file] of Object.entries(files)) {
  const folder = base + variant + '/';
  copyFileSync(generated + file, folder + 'result.png');
  const input = JSON.parse(readFileSync(folder + 'input.json', 'utf8'));
  const manifest = {
    tool: 'built-in image_gen',
    calls: 1,
    model: null,
    seed: null,
    cost: null,
    references: input.sources,
    prompt: { path: folder + 'prompt.txt', sha256: hash(folder + 'prompt.txt') },
    result: {
      path: folder + 'result.png',
      sha256: hash(folder + 'result.png'),
      generatedPath: generated + file,
    },
    characters: input.compiled.characters,
    utf8Bytes: input.compiled.bytes,
    adopted: false,
    failedCandidatesReferenced: false,
    userDatabaseChanged: false,
  };
  writeFileSync(folder + 'run.json', JSON.stringify(manifest, null, 2) + '\n');
}
