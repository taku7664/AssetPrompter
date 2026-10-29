import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const base = 'docs/validation/detail-edit-20261029/';
const generated = 'C:/Users/박주형/.codex/generated_images/01a17ba1-e79a-7693-880e-8fec3ed881c3/';
const names = {
  'broad-full': 'exec-722e8251-eab8-483f-88e5-69643e6365d0.png',
  'narrow-full': 'exec-0ba7adf8-798a-4628-992b-747ff330e8de.png',
  'narrow-detail': 'exec-a760afb2-e86d-49fd-be35-58be84ac3253.png',
};
const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
for (const [name, file] of Object.entries(names)) {
  const input = JSON.parse(readFileSync(base + name + '/input.json', 'utf8'));
  for (const ref of input.references) if (hash(readFileSync(ref.path)) !== ref.sha256) throw new Error('참조 해시 불일치');
  copyFileSync(generated + file, base + name + '/result.png');
  writeFileSync(base + name + '/run.json', JSON.stringify({
    date: '2026-10-29', tool: 'image_gen.imagegen', compilerVersion: 'scene-edit-2',
    model: null, seed: null, cost: null, calls: 1,
    prompt: input.output.prompt, promptSha256: hash(input.output.prompt),
    references: input.references, generatedFile: generated + file,
    result: 'result.png', resultSha256: hash(readFileSync(base + name + '/result.png')),
    adopted: false, userStoreModified: false,
  }, null, 2) + '\n');
}
