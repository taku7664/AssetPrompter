import { expect, it } from 'vitest';
import {
  groupSceneAssets,
  groupSceneGuides,
  type SceneAssetSource,
  type SceneSources,
} from '../../src/core/scene-sources.ts';
import { adoptionText, revisionAdoptionText, workAdoptions } from '../../src/core/work-adoption.ts';

const asset = (
  assetId: string,
  revision: number,
  state: 'usable' | 'held' | 'none',
  kind: 'character' | 'costume' = 'character',
  runId = `${assetId}-${revision}`,
): SceneAssetSource =>
  ({
    kind,
    assetId,
    revision,
    name: `${assetId} v${revision}`,
    runId,
    draft: {},
    fileId: state === 'usable' ? 'file' : null,
    selection: state === 'usable' ? { kind, assetId, revision, runId, decisionRevision: 1 } : null,
    reasons: state === 'usable' ? [] : ['채택 판정이 없습니다. 결과를 검수한 뒤 판정하세요.'],
    ...(state === 'none' ? {} : { accepted: true }),
  }) as unknown as SceneAssetSource;
const guide = (guideId: string, revision: number, accepted: boolean, reasons: string[]) =>
  ({
    guideId,
    revision,
    reasons,
    draft: {
      name: `${guideId} v${revision}`,
      kind: 'style',
      ...(accepted ? { acceptedCandidateId: 'c' } : {}),
    },
  }) as unknown as SceneSources['guides'][number];
const sources: SceneSources = {
  assets: [
    asset('a', 3, 'none'),
    asset('a', 2, 'usable'),
    asset('a', 2, 'none', 'character', 'a-2-second'),
    asset('a', 1, 'held'),
    asset('b', 1, 'none'),
    asset('c', 4, 'usable', 'costume'),
  ],
  guides: [
    guide('g', 3, false, ['채택한 기준 이미지가 없습니다.']),
    guide('g', 2, true, []),
    guide('h', 1, true, ['레퍼런스 파일을 찾지 못했습니다.']),
  ],
};

it('작업 목록의 채택 표시는 장면에서 고를 수 있는 버전과 채택했지만 쓸 수 없는 버전을 나눈다', () => {
  const characters = workAdoptions(sources, 'character');
  expect(characters.get('a')).toEqual({ usable: [2], held: [1] });
  expect(characters.has('b')).toBe(false);
  expect(characters.has('c')).toBe(false);
  expect(adoptionText(characters.get('a'))).toBe('채택 v2 · 채택했지만 지금은 쓸 수 없음 v1');
  expect(adoptionText(characters.get('b'))).toBe('채택한 버전 없음');
  expect(revisionAdoptionText(characters.get('a'), 2)).toBe('채택');
  expect(revisionAdoptionText(characters.get('a'), 1)).toBe('채택했지만 지금은 쓸 수 없음');
  expect(revisionAdoptionText(characters.get('a'), 3)).toBe('');
  expect(workAdoptions(sources, 'costume').get('c')).toEqual({ usable: [4], held: [] });
  const guides = workAdoptions(sources, 'guide');
  expect(adoptionText(guides.get('g'))).toBe('채택 v2');
  expect(adoptionText(guides.get('h'))).toBe('채택했지만 지금은 쓸 수 없음 v1');
});

it('기준 자료 목록은 작업별로 묶고 쓸 수 있는 버전과 나머지를 나눈다', () => {
  const groups = groupSceneAssets(sources.assets);
  expect(groups.map((g) => [g.key, g.name, g.usable.length, g.unusable.length])).toEqual([
    ['character:a', 'a v3', 1, 3],
    ['character:b', 'b v1', 0, 1],
    ['costume:c', 'c v4', 1, 0],
  ]);
  expect(groups[0].unusable.map((a) => a.revision)).toEqual([3, 2, 1]);
  expect(
    groupSceneGuides(sources.guides).map((g) => [g.key, g.usable.length, g.unusable.length]),
  ).toEqual([
    ['g', 1, 1],
    ['h', 0, 1],
  ]);
});
