import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CharacterStore } from '../../../server/characters.ts';
import { CostumeStore } from '../../../server/costumes.ts';
import { SceneStore } from '../../../server/scenes.ts';
import { WeightedGuideStore } from '../../../server/weighted-guides.ts';
import { compileScene } from '../../../server/scene-compiler.ts';
import { characterProductionSchema } from '../../../src/core/character-production.ts';
import { costumeSchema } from '../../../src/core/costume.ts';
import { weightedGuideSchema } from '../../../src/core/weighted-guide.ts';
import { sceneSchema } from '../../../src/core/scene.ts';

const base = 'docs/validation/scene-case-a/';
const out = 'docs/validation/guide-matrix-20261029/';
const load = (name: string) => JSON.parse(readFileSync(base + name, 'utf8'));
const sources = load('sources.json') as { path: string; sha256: string; fileId: string }[];
for (const source of sources) {
  if (createHash('sha256').update(readFileSync(source.path)).digest('hex') !== source.sha256)
    throw new Error('원본 해시가 다릅니다.');
}
// 각 시험은 새 메모리 저장소를 사용해 다른 시험의 변경이 섞이지 않게 합니다.
for (const variant of ['baseline', 'repeat', 'style', 'pose', 'expression']) {
  const stores = {
    characters: new CharacterStore(':memory:'),
    costumes: new CostumeStore(':memory:'),
    guides: new WeightedGuideStore(':memory:'),
    scenes: new SceneStore(':memory:'),
  };
  try {
    stores.characters.save(characterProductionSchema.parse(load('character.json')), 0);
    stores.costumes.save(costumeSchema.parse(load('design-costume.json')), 0);
    const guides = weightedGuideSchema.array().parse(load('design-guides.json'));
    if (variant === 'style') {
      const guide = guides.find((g) => g.kind === 'style')!;
      guide.text = '{{watercolor}}, traditional media, detailed clothing';
      guide.supplement =
        '수채화의 종이 질감과 번지는 채색을 표현한다. 색과 의상 구조를 유지하고 인물의 신체 비례를 화풍에 맞춰 바꾸지 않는다.';
    }
    if (variant === 'pose') {
      const guide = guides.find((g) => g.kind === 'pose_composition')!;
      guide.text = '{{full body}}, {{front view}}, standing, {{spread arms}}, simple background';
      guide.supplement =
        '정면 전신 한 인물. 양팔을 어깨 높이에서 수평으로 벌린 T자 자세. 얼굴·가슴·골반·무릎은 정면, 머리부터 신발 끝까지 화면 안에 표시. 여러 패널로 나누지 않는다.';
    }
    if (variant === 'expression') {
      const guide = guides.find((g) => g.kind === 'expression')!;
      guide.text = '{{smile}}, closed mouth';
      guide.supplement =
        '입은 다문 채 양쪽 입꼬리가 올라간 분명한 미소. 눈을 뜨고 이미지 1의 얼굴 정체성과 머리 각도를 유지한다.';
    }
    for (const guide of guides) stores.guides.save(guide, 0);
    const scene = sceneSchema.parse(load('design-scene.json'));
    scene.id = 'guide-matrix';
    scene.name = '가이드 독립 비교';
    for (const asset of scene.originalAssets!) asset.revision = 1;
    for (const guide of scene.guides) guide.revision = 1;
    const compiled = compileScene(scene, stores, new Set(sources.map((s) => s.fileId)));
    if (!compiled.ok) throw new Error(compiled.errors.join('\n'));
    const folder = out + variant + '/';
    mkdirSync(folder, { recursive: true });
    writeFileSync(folder + 'prompt.txt', compiled.prompt);
    writeFileSync(
      folder + 'input.json',
      JSON.stringify({ scene, guides, sources, compiled }, null, 2) + '\n',
    );
    console.log(`${variant}: ${compiled.characters}자, ${compiled.bytes}바이트`);
  } finally {
    for (const store of Object.values(stores)) store.close();
  }
}
if (
  readFileSync(out + 'baseline/prompt.txt', 'utf8') !==
  readFileSync(out + 'repeat/prompt.txt', 'utf8')
)
  throw new Error('반복 비교군의 입력이 다릅니다.');
