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
  stores.costumes.save(costumeSchema.parse(load('costume.json')), 0);
  const guides = weightedGuideSchema.array().parse(load('guides.json'));
  for (const guide of guides) stores.guides.save(guide, 0);
  const pose = guides.find((guide) => guide.kind === 'pose_composition')!;
  pose.supplement +=
    ' 얼굴·코·가슴·골반·두 무릎을 카메라 정면으로 향하게 하고 어깨와 골반의 좌우 높이를 맞춘다. 이미지 1의 턱을 든 사선 자세를 따르지 않는다.';
  stores.guides.save(pose, 1);
  const scene = sceneSchema.parse(load('scene.json'));
  scene.id = 'original-composition-a-retry';
  scene.name += ' · 자세·의상 보완';
  scene.guides.find((guide) => guide.guideId === pose.id)!.revision = 2;
  scene.originalAssets!.find((asset) => asset.kind === 'costume')!.references[0].ignore +=
    '·비녀·머리 뒤 은색 장식. 모자는 사용하되 머리 장식은 가져오지 않음';
  scene.goal +=
    '\n의상 상의는 이미지 2의 겹쳐 여민 목선과 가슴을 덮는 천의 연결을 그대로 유지한다. 이미지 1 갑옷의 가슴 중앙 개방부를 상의에 옮기지 않는다. 체형에 맞추더라도 새 가슴 트임·새 붉은 매듭을 만들지 않고 이미지 2의 기존 매듭 위치와 개수를 유지한다.';
  const output = compileScene(scene, stores, new Set(sources.map((source) => source.fileId)));
  if (!output.ok) throw new Error(output.errors.join('\n'));
  save('retry-scene.json', scene);
  save('retry-guides.json', guides);
  save('retry-compiled.json', output);
  writeFileSync(base + 'retry-prompt.txt', output.prompt);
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
