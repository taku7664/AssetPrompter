import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CharacterStore } from '../../../server/characters.ts';
import { CostumeStore } from '../../../server/costumes.ts';
import { WeightedGuideStore } from '../../../server/weighted-guides.ts';
import { SceneStore } from '../../../server/scenes.ts';
import { compileScene } from '../../../server/scene-compiler.ts';
import { newCharacterProduction } from '../../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../../src/core/character.ts';
import { costumeSchema } from '../../../src/core/costume.ts';
import { sceneSchema } from '../../../src/core/scene.ts';
import { weightedGuideSchema } from '../../../src/core/weighted-guide.ts';

// 사용자 데이터에 시험 자료를 섞지 않도록 모든 저장소를 메모리에 만듭니다.
const base = 'docs/validation/scene-case-a/';
const save = (name: string, value: unknown) =>
  writeFileSync(base + name, JSON.stringify(value, null, 2) + '\n');
const sources = [
  'old/temp/character-e2e-ceaccf8e/reference.jpg',
  'old/temp/helper/costume-props/cowgirl-samurai-20260927/source/reference-01.png',
].map((path) => {
  const sha256 = createHash('sha256').update(readFileSync(path)).digest('hex');
  return { path, sha256, fileId: sha256 + (path.endsWith('.jpg') ? '.jpg' : '.png') };
});
const stores = {
  characters: new CharacterStore(':memory:'),
  costumes: new CostumeStore(':memory:'),
  guides: new WeightedGuideStore(':memory:'),
  scenes: new SceneStore(':memory:'),
};
try {
  const character = newCharacterProduction({
    schemaVersion: 1,
    id: 'case-a-character',
    name: '원본 캐릭터 A',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [
      {
        id: 'original',
        fileId: sources[0].fileId,
        role: '얼굴·흰 머리·피부와 원본에서 보이는 상체 비례',
        ignore: '갑옷·무기·복장·포즈',
      },
    ],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  const costume = costumeSchema.parse(
    JSON.parse(readFileSync('docs/validation/costume-case-a/draft.json', 'utf8')),
  );
  costume.references[0].fileId = sources[1].fileId;
  stores.characters.save(character, 0);
  stores.costumes.save(costume, 0);
  // 아래 값은 이번 시험 조건이며 사용자 프리셋이나 전체 기본값이 아닙니다.
  const guides = [
    {
      id: 'pose',
      kind: 'pose_composition',
      text: '{{full body}}, {{front view}}, standing, arms at sides, simple background',
      supplement:
        '머리부터 신발 끝까지 한 인물을 한 화면에 표시. 양팔은 몸통에서 약간 벌려 의상을 가리지 않음. 패널이나 여러 시점으로 나누지 않음.',
    },
    {
      id: 'style',
      kind: 'style',
      text: 'illustration, detailed clothing, plain lighting',
      supplement: '색과 장식·문양을 판독할 수 있는 고른 조명.',
    },
    {
      id: 'expression',
      kind: 'expression',
      text: 'neutral expression, closed mouth',
      supplement: '얼굴 정체성은 이미지 1을 기준으로 유지.',
    },
  ].map((g) =>
    weightedGuideSchema.parse({
      schemaVersion: 1,
      ...g,
      name: '원본 조합 시험 ' + g.id,
      target: '인물 A',
      references: [],
    }),
  );
  for (const guide of guides) stores.guides.save(guide, 0);
  const scene = sceneSchema.parse({
    schemaVersion: 1,
    id: 'original-composition-a',
    name: '캐릭터·의상·세 가이드 원본 조합 시험',
    mode: 'original_trial',
    goal: '이미지 1의 인물 A에게 이미지 2의 의상 세트를 입힌 정면 전신 한 장. 이미지 1에서 보이는 얼굴과 흰 머리, 상체의 풍부한 볼륨과 허리 대비를 유지하고 이미지 2 인물의 얼굴·머리·체형으로 바꾸지 않는다. 원본에서 가려진 하체와 후면은 정확한 원형 보존을 검증할 수 없는 영역이다.',
    subjects: [{ id: 'A', name: '인물 A' }],
    assets: [],
    originalAssets: [
      {
        id: 'character',
        kind: 'character',
        subjectId: 'A',
        assetId: character.character.id,
        revision: 1,
        confirmedOriginals: true,
        references: [
          {
            imageId: 'original',
            role: character.character.images[0].role,
            ignore: character.character.images[0].ignore,
          },
        ],
      },
      {
        id: 'costume',
        kind: 'costume',
        subjectId: 'A',
        assetId: costume.id,
        revision: 1,
        confirmedOriginals: true,
        references: [
          { imageId: costume.references[0].id, role: '의상', ignore: '얼굴·머리·피부·체형·포즈' },
        ],
      },
    ],
    guides: guides.map((g) => ({
      id: g.id,
      guideId: g.id,
      revision: 1,
      subjectIds: ['A'],
      sceneWide: false,
      reviewed: true,
    })),
    relations: [],
    imageOrder: ['character', 'costume'],
  });
  scene.originalAssets![1].references[0].role =
    '복장·모자·장갑·신발·두 검·양쪽 홀스터. 원본의 색·문양·레이어·착용 관계';
  const output = compileScene(scene, stores, new Set(sources.map((s) => s.fileId)));
  if (!output.ok) throw new Error(output.errors.join('\n'));
  save('character.json', character);
  save('costume.json', costume);
  save('guides.json', guides);
  save('scene.json', scene);
  save('compiled.json', output);
  save('sources.json', sources);
  writeFileSync(base + 'prompt.txt', output.prompt);
  console.log(
    JSON.stringify({
      characters: output.characters,
      bytes: output.bytes,
      images: output.images.length,
      reviewTargets: output.reviewTargets.length,
    }),
  );
} finally {
  for (const store of Object.values(stores)) store.close();
}
