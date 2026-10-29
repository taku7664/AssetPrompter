import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compileSceneEdit } from '../../../server/scene-edit.ts';
import type { SceneRun } from '../../../src/core/scene-runs.ts';

const base = 'docs/validation/detail-edit-20261029/';
const prior = JSON.parse(
  readFileSync('docs/validation/controlled-edit-20261029/costume-reference/input.json', 'utf8'),
);
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const selectedPath = prior.references[0].path;
const fullPath = prior.references[1].path;
if (
  hash(selectedPath) !== prior.references[0].sha256 ||
  hash(fullPath) !== prior.references[1].sha256
)
  throw new Error('원본 해시 불일치');
// 파일의 실제 결과 소속과 이전 목표만 복원하며 사용자 저장소에는 기록하지 않습니다.
const parent = {
  submission: { fileIds: [] },
  outcome: { status: 'images', fileIds: [prior.draft.editBranch.candidateFileId] },
  reviewTargets: prior.output.reviewTargets.filter((t: { id: string }) =>
    t.id.startsWith('origin-'),
  ),
} as unknown as SceneRun;
for (const name of ['broad-full', 'narrow-full', 'narrow-detail']) {
  const draft = structuredClone(prior.draft);
  draft.name = name;
  draft.goal =
    name === 'broad-full'
      ? prior.draft.goal
      : '양쪽 상완의 소매 위에 단순 갈색 띠만 추가합니다. 보조 참조에서 띠의 색·폭·위치를 참고하세요. 금속 버클·장식·새 매듭은 추가하지 않습니다. 띠를 추가하는 데 필요한 부분만 바꾸세요.';
  draft.editBranch.preserve = [
    '가슴의 폭과 아래쪽 외곽, 허리 대비와 전신 비례를 유지합니다.',
    '얼굴·표정·흰 머리·모자·자세·화풍을 유지합니다.',
    '요청한 변경 이외의 상의 무늬·붉은 여밈·목선 매듭·천 덮임·소매 외곽을 유지합니다.',
    '코르셋·허리끈·장갑·청색 하의·검·홀스터·부츠는 바꾸지 않습니다.',
  ].join('\n');
  const auxiliary = name === 'narrow-detail' ? base + 'sleeve-detail.png' : fullPath;
  draft.editBranch.references = [
    {
      fileId: hash(auxiliary) + '.png',
      role:
        name === 'broad-full'
          ? prior.draft.editBranch.references[0].role
          : '소매 위의 단순 갈색 상완 띠의 색·폭·위치만',
      ignore: '참조 인물의 체형·얼굴·머리·포즈와 요청하지 않은 의상 세부·배경',
    },
  ];
  const references = [selectedPath, auxiliary].map((path) => ({ path, sha256: hash(path) }));
  const output = compileSceneEdit(draft, parent, new Set(references.map((r) => r.sha256 + '.png')));
  if (!output.ok) throw new Error(output.errors.join('\n'));
  mkdirSync(base + name, { recursive: true });
  writeFileSync(
    base + name + '/input.json',
    JSON.stringify({ draft, output, references }, null, 2) + '\n',
  );
  writeFileSync(base + name + '/prompt.txt', output.prompt);
}
