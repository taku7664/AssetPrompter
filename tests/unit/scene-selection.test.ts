import { expect, it } from 'vitest';
import { CharacterStore } from '../../server/characters.ts';
import { CostumeStore } from '../../server/costumes.ts';
import { WeightedGuideStore } from '../../server/weighted-guides.ts';
import { resolveSceneSelection } from '../../server/scene-selection.ts';
import { sceneSchema, type Scene } from '../../src/core/scene.ts';
import type { Costume } from '../../src/core/costume.ts';

const source = `${'a'.repeat(64)}.png`;
const candidate = `${'b'.repeat(64)}.png`;
const files = new Set([source, candidate]);
function setup() {
  const stores = {
    characters: new CharacterStore(':memory:'),
    costumes: new CostumeStore(':memory:'),
    guides: new WeightedGuideStore(':memory:'),
  };
  const close = () => {
    stores.characters.close();
    stores.costumes.close();
    stores.guides.close();
  };
  const scene: Scene = {
    schemaVersion: 1,
    id: 'scene',
    name: '장면',
    goal: '두 인물의 인사',
    subjects: [
      { id: 'A', name: '인물 A' },
      { id: 'B', name: '인물 B' },
    ],
    assets: [],
    guides: [],
    relations: [],
  };
  const add = (id: string, exclusions: Costume['exclusions'] = []) => {
    const draft: Costume = {
      schemaVersion: 1,
      id,
      name: id,
      references: [{ id: 'source', fileId: source, useFor: '의상' }],
      components: [{ id: 'coat', name: '외투' }],
      constraints: [],
      exclusions,
      unknowns: [],
      panels: ['앞', '뒤', '허리', '팔', '다리', '상세'].map((title) => ({
        title,
        componentIds: ['coat'],
        unknownIds: [],
      })),
    };
    stores.costumes.save(draft, 0);
    const run = stores.costumes.prepare(id, 1, files);
    stores.costumes.submit(
      run.id,
      { prompt: run.prompt, fileIds: [source], service: '기능 검사', model: '', note: '' },
      files,
    );
    stores.costumes.outcome(run.id, { status: 'images', fileIds: [candidate], note: '' }, files);
    const review = {
      candidateFileId: candidate,
      note: '모의 기록이며 실제 품질 검수 아님',
      items: stores.costumes.targets(run.id)!.map((t) => ({
        ...t,
        input: 'present' as const,
        verdict: 'match' as const,
        region: '기능 검사',
        observation: '모의 일치',
      })),
    };
    stores.costumes.review(run.id, review, 0);
    stores.costumes.decide(
      run.id,
      { status: 'accepted', reviewRevision: 1, reason: '모의 채택' },
      0,
    );
    const pick: Scene['assets'][number] = {
      id: `pick-${id}`,
      kind: 'costume',
      subjectId: 'A',
      assetId: id,
      revision: 1,
      runId: run.id,
      decisionRevision: 1,
    };
    return { draft, run, review, pick };
  };
  return { stores, close, scene, add };
}

it('정확한 채택 버전과 후보를 읽고 최신 자산으로 자동 교체하지 않는다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.scene.assets.push(a.pick);
    s.stores.costumes.save({ ...a.draft, name: '나중 수정' }, 1);
    const before = JSON.stringify(s.scene);
    const result = resolveSceneSelection(s.scene, s.stores, files);
    expect(result.ok).toBe(true);
    expect(result.assets[0].draft).toEqual(a.draft);
    expect(result.assets[0].fileId).toBe(candidate);
    expect(JSON.stringify(s.scene)).toBe(before);
    expect(
      resolveSceneSelection(
        { ...s.scene, assets: [a.pick, { ...a.pick, id: 'duplicate' }] },
        s.stores,
        files,
      ).errors.join(),
    ).toContain('중복 선택');
    expect(
      sceneSchema.safeParse({
        ...s.scene,
        assets: [{ ...a.pick, fileId: candidate, status: 'accepted' }],
      }).success,
    ).toBe(false);
  } finally {
    s.close();
  }
});

it('버전 바꿔치기·채택 결과 파일 누락·반려·오래된 판정을 막는다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.scene.assets.push(a.pick);
    expect(
      resolveSceneSelection({ ...s.scene, assets: [{ ...a.pick, revision: 2 }] }, s.stores, files)
        .ok,
    ).toBe(false);
    expect(resolveSceneSelection(s.scene, s.stores, new Set([source])).ok).toBe(false);
    s.stores.costumes.decide(
      a.run.id,
      { status: 'rejected', reviewRevision: 1, reason: '다시 검토' },
      1,
    );
    const result = resolveSceneSelection(s.scene, s.stores, files);
    expect(result.ok).toBe(false);
    expect(result.assets).toEqual([]);
  } finally {
    s.close();
  }
});

it('채택 후 새 검수가 생기면 기존 채택을 그대로 재사용하지 않는다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.scene.assets.push(a.pick);
    s.stores.costumes.review(a.run.id, a.review, 1);
    expect(resolveSceneSelection(s.scene, s.stores, files).errors.join()).toContain(
      '검수가 바뀌었습니다',
    );
  } finally {
    s.close();
  }
});

it('배타 의상은 같은 인물에서만 충돌하고 관계의 두 대상을 유지한다', () => {
  const s = setup();
  try {
    const b = s.add('coat-b');
    const a = s.add('coat-a', [
      { componentId: 'coat', incompatibleAssetId: 'coat-b', reason: '교체형 외투' },
    ]);
    s.scene.assets.push(a.pick, b.pick);
    expect(resolveSceneSelection(s.scene, s.stores, files).errors.join()).toContain('교체형 외투');
    s.scene.assets[1].subjectId = 'B';
    s.scene.relations.push({
      id: 'hands',
      subjectId: 'A',
      targetId: 'B',
      subjectPart: '자신의 왼손',
      targetPart: '자신의 오른손',
      action: '잡는다',
    });
    const result = resolveSceneSelection(s.scene, s.stores, files);
    expect(result.ok).toBe(true);
    expect(result.scene.relations[0].targetPart).toBe('자신의 오른손');
    s.scene.relations[0].targetId = 'missing';
    expect(resolveSceneSelection(s.scene, s.stores, files).ok).toBe(false);
  } finally {
    s.close();
  }
});

it('가이드 버전·확인 상태·적용 대상·근거 파일을 검사하고 원문은 보존한다', () => {
  const s = setup();
  try {
    const draft = {
      schemaVersion: 1,
      id: 'guide',
      name: '가이드',
      kind: 'pose_composition',
      text: ' {{standing}}\n[blush] ',
      target: 'A',
      supplement: '왼손',
      references: [{ id: 'r', fileId: source, region: '동작' }],
    };
    s.stores.guides.save(draft, 0);
    s.scene.guides.push({
      id: 'g',
      guideId: 'guide',
      revision: 1,
      sceneWide: false,
      subjectIds: ['A'],
      reviewed: false,
    });
    expect(resolveSceneSelection(s.scene, s.stores, files).errors.join()).toContain('내용을 확인');
    s.scene.guides[0].reviewed = true;
    s.stores.guides.save({ ...draft, text: 'new' }, 1);
    expect(resolveSceneSelection(s.scene, s.stores, files).guides[0].draft.text).toBe(draft.text);
    expect(resolveSceneSelection(s.scene, s.stores, new Set()).ok).toBe(false);
    s.scene.guides[0].subjectIds = ['missing'];
    expect(resolveSceneSelection(s.scene, s.stores, files).ok).toBe(false);
  } finally {
    s.close();
  }
});
