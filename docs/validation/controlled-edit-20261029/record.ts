import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const directory = 'docs/validation/controlled-edit-20261029';
const generated = 'C:/Users/박주형/.codex/generated_images/01a17ba1-e79a-7693-880e-8fec3ed881c3';
const results = {
  'pose-control-1': 'exec-2bb68163-0294-41b0-93a7-228bed4eaf39.png',
  'pose-control-2': 'exec-dd39428e-3a26-49cf-9e1f-5197a57aeb00.png',
  'pose-guide-1': 'exec-8d1c5c35-094e-43cf-a69b-40b45213ea7e.png',
  'pose-guide-2': 'exec-7fa7b900-562a-4fa7-8661-7c9b7305cfa9.png',
  'costume-control': 'exec-653826ad-338e-4b36-a8ad-93b5c2ea987e.png',
  'costume-reference': 'exec-5f3e7be0-cbab-4329-abe2-8313d0143f53.png',
};
const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
for (const [name, file] of Object.entries(results)) {
  const folder = join(directory, name);
  const input = JSON.parse(readFileSync(join(folder, 'input.json'), 'utf8'));
  for (const ref of input.references) {
    if (hash(readFileSync(ref.path)) !== ref.sha256) throw new Error('참조 변경: ' + ref.path);
  }
  copyFileSync(join(generated, file), join(folder, 'result.png'));
  writeFileSync(join(folder, 'run.json'), JSON.stringify({
    date: '2026-10-29', tool: 'image_gen.imagegen', compilerVersion: 'scene-edit-1',
    model: null, seed: null, cost: null, calls: 1,
    prompt: input.output.prompt, promptSha256: hash(input.output.prompt),
    references: input.references, generatedFile: join(generated, file),
    result: 'result.png', resultSha256: hash(readFileSync(join(folder, 'result.png'))),
    adopted: false, userStoreModified: false,
  }, null, 2) + '\n');
}
