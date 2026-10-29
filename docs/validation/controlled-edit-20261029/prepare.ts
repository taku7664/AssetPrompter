import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { SceneStore } from '../../../server/scenes.ts';
import { CharacterStore } from '../../../server/characters.ts';
import { CostumeStore } from '../../../server/costumes.ts';
import { WeightedGuideStore } from '../../../server/weighted-guides.ts';
import { sceneSchema } from '../../../src/core/scene.ts';
import { characterProductionSchema } from '../../../src/core/character-production.ts';
import { costumeSchema } from '../../../src/core/costume.ts';
import { weightedGuideSchema } from '../../../src/core/weighted-guide.ts';
import { compileScene } from '../../../server/scene-compiler.ts';

const base = 'docs/validation/controlled-edit-20261029/';
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const selectedPath = 'docs/validation/guide-matrix-20261029/baseline/result.png';
const guidePath = 'docs/validation/pose-guide-20261029/guide.png';
const costumePath =
  'old/temp/helper/costume-props/cowgirl-samurai-20260927/source/reference-01.png';
if (
  hash(selectedPath) !==
  read('docs/validation/guide-matrix-20261029/selection.json').selected.sha256
)
  throw new Error('선택한 이미지가 다릅니다.');
const selected = hash(selectedPath) + '.png';
const guide = hash(guidePath) + '.png';
const costumeRef = hash(costumePath) + '.png';
const baseline = read('docs/validation/guide-matrix-20261029/baseline/input.json');
const stores = {
  scenes: new SceneStore(':memory:'),
  characters: new CharacterStore(':memory:'),
  costumes: new CostumeStore(':memory:'),
  guides: new WeightedGuideStore(':memory:'),
};
const poseGoal =
  '{{spread arms}}, full body. 양팔만 어깨 높이에서 수평으로 벌린 T자 자세로 바꿉니다. 양손 끝과 모자부터 신발까지 여유 있게 화면 안에 넣습니다. 보조 참조가 있으면 지정한 역할만 참고합니다.';
const posePreserve =
  '얼굴·표정·머리와 몸통·다리 방향, 가슴 크기와 아래쪽 외곽·허리 대비, 어깨·골반·다리 비례를 유지합니다. 화면에 맞춰 줄일 때 전신을 같은 배율로 줄입니다. 상의의 천 덮임·붉은 여밈·목선 매듭·회색 무늬·소매·코르셋·끈·장갑·청색 하의·양쪽 검과 홀스터·부츠·채색 화풍을 유지합니다. 팔을 벌리는 데 필요한 소매 접힘만 바꿉니다.';
try {
  stores.characters.save(
    characterProductionSchema.parse(read('docs/validation/scene-case-a/character.json')),
    0,
  );
  stores.costumes.save(
    costumeSchema.parse(read('docs/validation/scene-case-a/design-costume.json')),
    0,
  );
  for (const g of weightedGuideSchema.array().parse(baseline.guides)) stores.guides.save(g, 0);
  const scene = sceneSchema.parse(baseline.scene);
  stores.scenes.save(scene, 0);
  const files = new Set<string>([
    selected,
    guide,
    costumeRef,
    ...baseline.sources.map((s: { fileId: string }) => s.fileId),
  ]);
  const parent = stores.scenes.prepare(scene.id, 1, stores, files);
  if (
    parent.prompt !==
    readFileSync('docs/validation/guide-matrix-20261029/baseline/prompt.txt', 'utf8')
  )
    throw new Error('기존 실제 제출문 재현에 실패했습니다.');
  stores.scenes.submit(
    parent.id,
    {
      prompt: parent.prompt,
      fileIds: parent.images.map((i) => i.fileId),
      service: 'built-in image_gen',
      model: '',
      note: '기존 실제 실행 자료를 메모리 저장소에서 재현',
    },
    files,
  );
  stores.scenes.outcome(
    parent.id,
    { status: 'images', fileIds: [selected], note: '사용자가 편집 출발점으로 선택' },
    files,
  );
  for (const name of [
    'pose-control-1',
    'pose-control-2',
    'pose-guide-1',
    'pose-guide-2',
    'costume-control',
    'costume-reference',
  ]) {
    const draft = stores.scenes.branch(parent.id, selected);
    draft.name = name;
    const edit = draft.editBranch!;
    const refs = [selectedPath];
    if (name.startsWith('pose')) {
      draft.goal = poseGoal;
      edit.preserve = posePreserve;
      if (name.startsWith('pose-guide')) {
        edit.references.push({
          fileId: guide,
          role: '양팔 자세와 큰 체형 외곽만',
          ignore: '회색 채색·생략된 무늬·변경된 의상 세부',
        });
        refs.push(guidePath);
      }
    } else {
      draft.goal =
        '상의의 구조와 세부만 보정합니다. 흰색·회색 무늬 천으로 가슴을 덮고 붉은 대각선 겹쳐 여밈, 목선 양쪽의 붉은 매듭 한 쌍과 연결 끈, 양쪽 상완의 단순 갈색 띠를 표현합니다. 보조 참조가 있으면 정면·측면 상의의 여밈·매듭·무늬·소매를 따릅니다. 새 트임이나 추가 매듭을 만들지 않습니다.';
      edit.preserve =
        '선택 이미지의 얼굴·표정·흰 머리·모자·자세·가슴 크기와 아래쪽 외곽·허리 대비·전신 비례·화풍을 유지합니다. 상의 이외의 코르셋·허리끈·장갑·청색 하의·검·홀스터·부츠는 바꾸지 않습니다. 의상 참조 인물의 체형·얼굴·머리 장식을 가져오지 않습니다.';
      if (name === 'costume-reference') {
        edit.references.push({
          fileId: costumeRef,
          role: '정면·측면 상의의 여밈·매듭·무늬·소매·상완 띠',
          ignore: '다른 인물의 체형·얼굴·머리·장식·포즈와 상의 밖의 의상',
        });
        refs.push(costumePath);
      }
    }
    edit.confirmed = true;
    const output = compileScene(draft, stores, files);
    if (!output.ok) throw new Error(output.errors.join('\n'));
    mkdirSync(base + name, { recursive: true });
    writeFileSync(base + name + '/prompt.txt', output.prompt);
    writeFileSync(
      base + name + '/input.json',
      JSON.stringify(
        { draft, output, references: refs.map((path) => ({ path, sha256: hash(path) })) },
        null,
        2,
      ) + '\n',
    );
  }
  for (const prefix of ['pose-control', 'pose-guide'])
    if (
      readFileSync(base + prefix + '-1/prompt.txt', 'utf8') !==
      readFileSync(base + prefix + '-2/prompt.txt', 'utf8')
    )
      throw new Error('반복 입력 불일치');
  console.log(
    '6개 입력 생성. 변경·유지 지시 고정, 보조 첨부와 역할 목록만 비교 조건에 따라 다릅니다.',
  );
} finally {
  Object.values(stores).forEach((s) => s.close());
}
