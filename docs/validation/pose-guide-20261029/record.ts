import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const base = 'docs/validation/pose-guide-20261029/';
const generated = 'C:/Users/박주형/.codex/generated_images/01a17ba1-e79a-7693-880e-8fec3ed881c3/';
const source = 'docs/validation/guide-matrix-20261029/baseline/result.png';
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
if (hash(source) !== '35d9947b97453c5544705bb00a62e437946305bbec460a79866d3b0cd6a2797c')
  throw new Error('사용자가 고른 출발 이미지와 다릅니다.');
const trials = [
  {
    name: 'guide',
    file: 'exec-a27d0b2d-3e5c-4ce1-8ec7-987a0105574e.png',
    prompt: 'guide-prompt.txt',
    references: [source],
  },
  {
    name: 'guided',
    file: 'exec-4459501b-ebf8-4621-9a94-1601d2ee2cdd.png',
    prompt: 'guided-prompt.txt',
    references: [source, base + 'guide.png'],
  },
  {
    name: 'repeat',
    file: 'exec-f2969b57-7032-4ed7-83e1-80eb6c409c74.png',
    prompt: 'guided-prompt.txt',
    references: [source, base + 'guide.png'],
  },
];
for (const trial of trials) {
  const result = base + trial.name + '.png';
  copyFileSync(generated + trial.file, result);
  const promptPath = base + trial.prompt;
  const prompt = readFileSync(promptPath, 'utf8');
  writeFileSync(
    base + trial.name + '-run.json',
    JSON.stringify(
      {
        tool: 'built-in image_gen',
        calls: 1,
        model: null,
        seed: null,
        cost: null,
        inputMethod: '직접 작성한 요청; 앱 조립기나 ControlNet 실행 아님',
        references: trial.references.map((path, index) => ({
          path,
          sha256: hash(path),
          role: index === 0 ? '사용자 선택 출발 이미지' : '검수한 목표 자세 보조 선화',
        })),
        prompt: {
          path: promptPath,
          sha256: hash(promptPath),
          characters: [...prompt].length,
          bytes: Buffer.byteLength(prompt),
        },
        result: { path: result, sha256: hash(result), generatedPath: generated + trial.file },
        previousAttemptUsed: false,
        adoptedAsFinal: false,
        userDatabaseChanged: false,
      },
      null,
      2,
    ) + '\n',
  );
}
