import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const base = 'docs/validation/guide-matrix-20261029/';
const generated = 'C:/Users/박주형/.codex/generated_images/01a17ba1-e79a-7693-880e-8fec3ed881c3/';
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const reference = {
  path: base + 'baseline/result.png',
  sha256: hash(base + 'baseline/result.png'),
};
writeFileSync(
  base + 'selection.json',
  JSON.stringify(
    {
      userReply: '이번 첫 이미지를 출발점으로 사용',
      selected: reference,
      purpose: '편집 출발점',
      allConditionsAccepted: false,
      branchesStartFromSameSelection: true,
    },
    null,
    2,
  ) + '\n',
);
for (const [variant, file] of Object.entries({
  style: 'exec-d5e48894-bb71-48b5-945d-9ad9e03d31f4.png',
  expression: 'exec-7f8c3709-2376-4730-b9d7-e7d81f90ea8f.png',
  pose: 'exec-44efc49c-c210-4aae-b694-9a8a3b0e98eb.png',
})) {
  const folder = base + 'edit-' + variant + '/';
  copyFileSync(generated + file, folder + 'result.png');
  const prompt = readFileSync(folder + 'prompt.txt', 'utf8');
  writeFileSync(
    folder + 'run.json',
    JSON.stringify(
      {
        tool: 'built-in image_gen',
        calls: 1,
        model: null,
        seed: null,
        cost: null,
        inputMethod: '직접 작성한 편집 요청; 앱 조립 출력 아님',
        references: [{ ...reference, role: '사용자가 선택한 편집 출발 이미지' }],
        prompt: { path: folder + 'prompt.txt', sha256: hash(folder + 'prompt.txt') },
        result: {
          path: folder + 'result.png',
          sha256: hash(folder + 'result.png'),
          generatedPath: generated + file,
        },
        characters: [...prompt].length,
        utf8Bytes: Buffer.byteLength(prompt),
        adopted: false,
        userDatabaseChanged: false,
        previousBranchResultReferenced: false,
      },
      null,
      2,
    ) + '\n',
  );
}
