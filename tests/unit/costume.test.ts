import { expect, it } from 'vitest';
import { compileCostume, type Costume } from '../../src/core/costume.ts';
import { costumeReviewTargets } from '../../src/core/costume-runs.ts';
import { costumeCombinationConflicts } from '../../src/core/costume-conflicts.ts';
import { CostumeStore } from '../../server/costumes.ts';

it('장면 조건은 디테일 패널 제작 지시를 제외하되 파일·필수 조건 검사는 유지한다', () => {
  const draft = example();
  draft.panels[0].componentIds = [];
  const files = new Set(['source.jpg']);
  expect(compileCostume(draft, files).errors.join()).toContain('구성품을 선택');
  const result = compileCostume(draft, files, undefined, 'scene');
  expect(result.ok).toBe(true);
  expect(result.prompt).not.toContain('3열×2행');
  expect(result.conditions.some((c) => c.id === 'count')).toBe(true);
  draft.references.push({ id: 'unused', fileId: 'missing.png', useFor: '이번에 쓰지 않는 후면' });
  const partial = compileCostume(draft, files, undefined, 'scene', new Set(['front']));
  expect(partial.ok).toBe(true);
  expect(partial.conditions).toEqual(result.conditions);
  expect(partial.images.map((r) => r.id)).toEqual(['front']);
  expect(compileCostume(draft, files, undefined, 'scene').ok).toBe(false);
  expect(compileCostume(draft, new Set(), undefined, 'scene').errors.join()).toContain('참조 파일');
  draft.constraints[0].included = false;
  expect(compileCostume(draft, files, undefined, 'scene').errors.join()).toContain('필수 조건');
});

function example(): Costume {
  return {
    schemaVersion: 1,
    id: 'set',
    name: '의상 세트',
    references: [{ id: 'front', fileId: 'source.jpg', useFor: '의상 앞면만' }],
    components: [
      { id: 'coat', name: '외투' },
      { id: 'belt', name: '벨트' },
    ],
    constraints: [
      {
        id: 'count',
        targetId: 'belt',
        value: { kind: 'count', count: 1 },
        source: 'observed',
        evidence: [{ referenceId: 'front', region: '허리' }],
        accepted: false,
        included: true,
        required: true,
      },
      {
        id: 'layer',
        targetId: 'belt',
        value: { kind: 'layer', otherId: 'coat', relation: 'outside' },
        source: 'specified',
        evidence: [],
        accepted: false,
        included: true,
        required: true,
      },
    ],
    exclusions: [],
    unknowns: [],
    panels: ['앞면', '깃 상세', '허리', '소매', '밑단', '벨트'].map((title) => ({
      title,
      componentIds: ['coat', 'belt'],
      unknownIds: [],
    })),
  };
}
const files = new Set(['source.jpg', 'back.png']);

it('최종 장면에 전달할 보완 조건은 패널 제작 지시와 별도로 반환한다', () => {
  const result = compileCostume(example(), files);
  expect(result.ok).toBe(true);
  expect(result.conditions.map((c) => c.id)).toEqual(['count', 'layer']);
  expect(result.conditions.map((c) => c.text).join('\n')).toContain('총 1개');
  expect(result.conditions.map((c) => c.text).join('\n')).not.toContain('3열×2행');
});

it('배타 변형의 존재하지 않는 버전은 저장해도 제출 준비를 통과하지 못한다', () => {
  const store = new CostumeStore(':memory:');
  try {
    const variant = { ...example(), id: 'variant' };
    store.save(variant, 0);
    const draft = example();
    draft.exclusions.push({
      componentId: 'coat',
      incompatibleAssetId: 'variant',
      incompatibleRevision: 2,
      reason: '교체형',
    });
    store.save(draft, 0);
    expect(store.exclusionErrors(draft).join()).toContain('지정 버전');
    expect(() => store.prepare(draft.id, 1, files)).toThrow('지정 버전');
    store.save(variant, 1);
    expect(store.exclusionErrors(draft)).toEqual([]);
    expect(store.prepare(draft.id, 1, files).revision).toBe(1);
  } finally {
    store.close();
  }
});

it('소품의 착용자·부위·해부학적 좌우를 출력과 검수까지 유지한다', () => {
  const draft = example();
  const value = {
    kind: 'body_use' as const,
    wearer: '인물 A',
    bodyPart: '손',
    side: 'right' as const,
    relation: '손으로 잡음',
  };
  draft.constraints.push({ ...draft.constraints[1], id: 'hand', targetId: 'belt', value });
  const before = structuredClone(draft);
  const output = compileCostume(draft, files);
  expect(output.ok).toBe(true);
  expect(output.prompt).toContain('벨트: 인물 A의 손 (인물의 오른쪽): 손으로 잡음');
  expect(costumeReviewTargets(draft).find((t) => t.id === 'constraint:hand')?.target).toContain(
    '인물 A의 손 (인물의 오른쪽)',
  );
  expect(draft).toEqual(before);
  draft.constraints.at(-1)!.value = { ...value, side: 'unknown' };
  expect(compileCostume(draft, files).errors.join()).toContain('좌우를 결정');
  draft.constraints.at(-1)!.included = false;
  draft.constraints.at(-1)!.required = false;
  expect(compileCostume(draft, files).prompt).not.toContain('인물 A의 손');
});

it('배타 변형은 지정 버전 또는 모든 버전을 구분하고 일방향 관계도 검사한다', () => {
  const first = example(),
    second = { ...example(), id: 'variant', name: '두 번째 변형' };
  first.exclusions.push({
    componentId: 'coat',
    incompatibleAssetId: 'variant',
    incompatibleName: '두 번째 변형',
    incompatibleRevision: 2,
    reason: '외투 교체형',
  });
  expect(costumeCombinationConflicts([{ draft: first, revision: 1 }])).toEqual([]);
  expect(
    costumeCombinationConflicts([
      { draft: first, revision: 1 },
      { draft: second, revision: 1 },
    ]),
  ).toEqual([]);
  expect(
    costumeCombinationConflicts([
      { draft: first, revision: 1 },
      { draft: second, revision: 2 },
    ]),
  ).toHaveLength(1);
  delete first.exclusions[0].incompatibleRevision;
  expect(
    costumeCombinationConflicts([
      { draft: second, revision: 4 },
      { draft: first, revision: 1 },
    ]),
  ).toHaveLength(1);
  expect(compileCostume(first, files).prompt).not.toContain('두 번째 변형');
  first.exclusions[0].incompatibleAssetId = first.id;
  expect(compileCostume(first, files).errors.join()).toContain('같은 세트');
});

it('참조 순서와 구조 조건을 보존하며 조립이 원본을 바꾸지 않는다', () => {
  const draft = example();
  draft.references.unshift({ id: 'back', fileId: 'back.png', useFor: '뒤쪽 여밈' });
  const before = structuredClone(draft);
  const result = compileCostume(draft, files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('1번째 이미지: 뒤쪽 여밈');
  expect(result.prompt).toContain('2번째 이미지: 의상 앞면만');
  expect(result.prompt).toContain('벨트: 외투 밖에 배치');
  expect(result.prompt).not.toContain('source.jpg');
  expect(compileCostume(draft, files)).toEqual(result);
  expect(draft).toEqual(before);
});

it('미채택 추정과 제외한 필수 조건을 몰래 출력하지 않는다', () => {
  const draft = example();
  draft.constraints[0].source = 'inferred';
  let result = compileCostume(draft, files);
  expect(result.ok).toBe(false);
  expect(result.prompt).not.toContain('총 1개');
  expect(result.excluded).toEqual([{ id: 'count', reason: '미채택 추정' }]);
  draft.constraints[0].accepted = true;
  result = compileCostume(draft, files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('채택한 추정');
  draft.constraints[0].included = false;
  expect(compileCostume(draft, files).ok).toBe(false);
});

it('수량 충돌과 레이어 순환을 차단한다', () => {
  const draft = example();
  draft.constraints.push({
    ...draft.constraints[0],
    id: 'other-count',
    value: { kind: 'count', count: 2 },
  });
  expect(compileCostume(draft, files).errors.join()).toContain('충돌');
  draft.constraints.pop();
  draft.constraints.push({
    ...draft.constraints[1],
    id: 'inverse',
    targetId: 'coat',
    value: { kind: 'layer', otherId: 'belt', relation: 'outside' },
  });
  expect(compileCostume(draft, files).errors.join()).toContain('순환');
});

it('미확정 부위를 요구하는 패널과 근거·파일 누락을 드러낸다', () => {
  const draft = example();
  draft.unknowns.push({
    id: 'hidden',
    targetId: 'coat',
    reason: '후면 가림',
    action: 'do-not-infer',
  });
  expect(compileCostume(draft, files).ok).toBe(true);
  draft.panels[1].unknownIds.push('hidden');
  expect(compileCostume(draft, files).errors.join()).toContain('다른 상세 부위');
  draft.panels[1].unknownIds = [];
  draft.constraints[0].evidence[0].referenceId = 'missing';
  expect(compileCostume(draft, new Set()).errors.join()).toContain('참조 파일');
  expect(compileCostume(draft, files).errors.join()).toContain('근거 참조');
});

it('분량을 초과해도 입력을 자르지 않으며 여섯 칸을 요구한다', () => {
  const draft = example();
  const full = compileCostume(draft, files);
  const limited = compileCostume(draft, files, 20);
  expect(limited.ok).toBe(false);
  expect(limited.prompt).toBe(full.prompt);
  expect(limited.characters).toBe([...full.prompt].length);
  draft.panels.pop();
  expect(compileCostume(draft, files).ok).toBe(false);
});

it('의상 구조 조건은 제작·장면·검수에 남고 근거 없는 관찰과 필수 제외를 막는다', () => {
  const draft = example();
  draft.constraints.push({
    id: 'closure',
    targetId: 'coat',
    value: { kind: 'design', value: '앞섶을 겹쳐 여미고 새 트임을 만들지 않음' },
    source: 'observed',
    evidence: [{ referenceId: 'front', region: '정면 상체의 앞섶' }],
    accepted: false,
    included: true,
    required: true,
  });
  draft.constraints.push({
    ...structuredClone(draft.constraints.at(-1)!),
    id: 'knots',
    value: { kind: 'design', value: '목선 양쪽의 매듭 위치 유지' },
  });
  const files = new Set(['source.jpg']);
  for (const mode of ['production', 'scene'] as const) {
    const output = compileCostume(draft, files, undefined, mode);
    expect(output.ok).toBe(true);
    expect(output.prompt).toContain('구조·디자인 유지: 앞섶을 겹쳐 여미고 새 트임을 만들지 않음');
    expect(output.conditions.find((c) => c.id === 'knots')?.text).toContain('목선 양쪽');
  }
  expect(costumeReviewTargets(draft).find((t) => t.id === 'constraint:closure')?.target).toContain(
    '구조·디자인 유지: 앞섶',
  );
  draft.constraints.at(-1)!.evidence = [];
  expect(compileCostume(draft, files).ok).toBe(false);
  draft.constraints.at(-1)!.source = 'inferred';
  expect(compileCostume(draft, files).ok).toBe(false);
  draft.constraints.at(-1)!.accepted = true;
  expect(compileCostume(draft, files).ok).toBe(true);
  draft.constraints.at(-1)!.included = false;
  expect(compileCostume(draft, files).errors.join()).toContain('필수 조건');
});
