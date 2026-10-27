import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CharacterStore } from '../../../server/characters.ts';
import { CostumeStore } from '../../../server/costumes.ts';
import { WeightedGuideStore } from '../../../server/weighted-guides.ts';
import { SceneStore } from '../../../server/scenes.ts';
import { compileScene } from '../../../server/scene-compiler.ts';
import { characterProductionSchema } from '../../../src/core/character-production.ts';
import { costumeSchema } from '../../../src/core/costume.ts';
import { sceneSchema } from '../../../src/core/scene.ts';
import { weightedGuideSchema } from '../../../src/core/weighted-guide.ts';

const base = 'docs/validation/scene-case-a/';
const load = (name: string): unknown => JSON.parse(readFileSync(base + name, 'utf8'));
const save = (name: string, value: unknown) =>
  writeFileSync(base + name, JSON.stringify(value, null, 2) + '\n');
const sources = load('sources.json') as { path: string; sha256: string; fileId: string }[];
for (const source of sources) {
  if (createHash('sha256').update(readFileSync(source.path)).digest('hex') !== source.sha256)
    throw new Error('원본이 기존 시험과 다릅니다.');
}
const stores = {
  characters: new CharacterStore(':memory:'),
  costumes: new CostumeStore(':memory:'),
  guides: new WeightedGuideStore(':memory:'),
  scenes: new SceneStore(':memory:'),
};
try {
  stores.characters.save(characterProductionSchema.parse(load('character.json')), 0);
  const costume = costumeSchema.parse(load('costume.json'));
  stores.costumes.save(costume, 0);
  const designs = [
    [
      'top-closure',
      '앞섶의 붉은 가장자리 선이 대각선으로 이어지는 겹쳐 여밈을 유지',
      '정면 상의의 목선부터 코르셋 위까지 이어지는 앞섶',
    ],
    [
      'top-coverage',
      '목선 아래의 가슴 좌우와 중앙은 흰색·회색 무늬 천으로 덮여 있음. 원래 없는 구멍이나 트임을 추가하지 않음',
      '정면·측면 상의의 가슴을 덮는 천',
    ],
    [
      'neck-knots',
      '목선 양쪽의 붉은 매듭 한 쌍과 그 사이 연결 끈을 유지. 가슴 위에 새 매듭을 추가하지 않음',
      '정면 목선의 좌우 매듭과 가로 연결 끈',
    ],
  ];
  for (const [id, value, region] of designs)
    costume.constraints.push({
      id,
      targetId: 'top',
      value: { kind: 'design', value },
      source: 'observed',
      evidence: [{ referenceId: costume.references[0].id, region }],
      accepted: false,
      included: true,
      required: true,
    });
  stores.costumes.save(costume, 1);
  const guides = weightedGuideSchema.array().parse(load('guides.json'));
  for (const guide of guides) stores.guides.save(guide, 0);
  const pose = guides.find((guide) => guide.kind === 'pose_composition')!;
  pose.supplement +=
    ' 얼굴·코·가슴·골반·두 무릎을 카메라 정면으로 향하게 하고 어깨와 골반의 좌우 높이를 맞춘다. 이미지 1의 턱을 든 사선 자세를 따르지 않는다.';
  stores.guides.save(pose, 1);
  const scene = sceneSchema.parse(load('scene.json'));
  scene.id = 'original-composition-a-design';
  scene.name += ' · 의상 구조 조건';
  scene.guides.find((guide) => guide.guideId === pose.id)!.revision = 2;
  scene.originalAssets!.find((asset) => asset.kind === 'costume')!.references[0].ignore +=
    '·비녀·머리 뒤 은색 장식. 모자는 사용하되 머리 장식은 가져오지 않음';
  scene.originalAssets!.find((asset) => asset.kind === 'costume')!.revision = 2;
  save('design-costume.json', costume);
  const output = compileScene(scene, stores, new Set(sources.map((source) => source.fileId)));
  if (!output.ok) throw new Error(output.errors.join('\n'));
  save('design-scene.json', scene);
  save('design-guides.json', guides);
  save('design-compiled.json', output);
  writeFileSync(base + 'design-prompt.txt', output.prompt);
  console.log(
    JSON.stringify({
      characters: output.characters,
      bytes: output.bytes,
      images: output.images.length,
    }),
  );
} finally {
  for (const store of Object.values(stores)) store.close();
}
