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

it('새 의상은 투구·목깃·장갑을 합치지 않고 구성품마다 앞뒤를 따로 배치한다', () => {
  const draft = example();
  draft.schemaVersion = 2;
  draft.components = [
    { id: 'helmet', name: '투구' },
    { id: 'collar', name: '털 목깃' },
    { id: 'glove', name: '장갑' },
    { id: 'boot', name: '장화' },
  ];
  draft.constraints = [];
  draft.unknowns = [
    {
      id: 'hidden-collar',
      targetId: 'collar',
      reason: '뒷면 여밈이 보이지 않음',
      action: 'do-not-infer',
    },
    {
      id: 'hidden-boot',
      targetId: 'boot',
      reason: '뒤꿈치 장식이 보이지 않음',
      action: 'do-not-infer',
    },
  ];
  draft.panels = draft.components.flatMap((component) => [
    { title: '앞면', componentIds: [component.id], unknownIds: [] },
    { title: '뒷면', componentIds: [component.id], unknownIds: [] },
  ]);
  const result = compileCostume(draft, files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('상세 시트 2장');
  expect(result.prompt).toContain('1번째 시트 1행 — 투구: 왼쪽 앞면, 오른쪽 뒷면');
  expect(result.prompt).toContain('1번째 시트 2행 — 털 목깃: 왼쪽 앞면, 오른쪽 뒷면');
  expect(result.prompt).toContain('1번째 시트 3행 — 장갑: 왼쪽 앞면, 오른쪽 뒷면');
  expect(result.prompt).toContain('2번째 시트 1행 — 장화: 왼쪽 앞면, 오른쪽 뒷면');
  expect(result.sheetPrompts).toHaveLength(2);
  expect(result.sheetPrompts[0]).toContain('1행 1열: 투구 앞면 / 1행 2열: 같은 투구 뒷면');
  expect(result.sheetPrompts[0]).not.toContain('장화');
  expect(result.sheetPrompts[0]).toContain('털 목깃: 뒷면 여밈이 보이지 않음');
  expect(result.sheetPrompts[0]).toContain('2열: 빈 칸. 털 목깃 뒷면 자료 없음');
  expect(result.sheetPrompts[0]).not.toContain('단색 윤곽으로 표시');
  expect(result.sheetPrompts[0]).not.toContain('뒤꿈치 장식이 보이지 않음');
  expect(result.sheetPrompts[1]).toContain('1행 1열: 장화 앞면 / 1행 2열: 같은 장화 뒷면');
  expect(result.sheetPrompts[1]).toContain('장화: 뒤꿈치 장식이 보이지 않음');
  expect(result.sheetPrompts[1]).not.toContain('투구:');
  expect(costumeReviewTargets(draft).some((target) => target.id === 'panel:3:absence')).toBe(true);
  expect(costumeReviewTargets(draft).some((target) => target.id === 'panel:3:detail')).toBe(false);
  draft.unknowns[0].naturalCompletion = true;
  const completed = compileCostume(draft, files);
  expect(completed.sheetPrompts[0]).toContain('보이지 않는 범위만 자연스럽게 보완하세요');
  expect(completed.sheetPrompts[0]).not.toContain('털 목깃 뒷면 자료 없음');
  expect(costumeReviewTargets(draft).some((target) => target.id === 'panel:3:detail')).toBe(true);
  expect(costumeReviewTargets(draft)[0].target).toContain('독립된 앞면과 뒷면 또는 자료 없음 칸');
  draft.panels[0].componentIds.push('collar');
  expect(compileCostume(draft, files).errors.join()).toContain('이 구성품만');
});

it('새 배치는 구성품 다섯 개를 한 장에 담고 일곱 번째부터 다음 장으로 넘긴다', () => {
  const draft = example();
  draft.schemaVersion = 2;
  draft.sheetCapacity = 6;
  draft.components = ['투구', '털 목깃', '갑옷', '장갑', '장화'].map((name, index) => ({
    id: `item-${index}`,
    name,
  }));
  draft.constraints = [];
  const syncPanels = () => {
    draft.panels = draft.components.flatMap((component) => [
      { title: '앞면', componentIds: [component.id], unknownIds: [] },
      { title: '뒷면', componentIds: [component.id], unknownIds: [] },
    ]);
  };
  syncPanels();
  const one = compileCostume(draft, files);
  expect(one.ok).toBe(true);
  expect(one.sheetPrompts).toHaveLength(1);
  expect(one.sheetPrompts[0]).toContain('4열×3행');
  expect(one.sheetPrompts[0]).toContain('비대칭과 기울기');
  expect(one.sheetPrompts[0]).toContain('매끈하고 대칭적인 일반 의상으로 바꾸거나');
  expect(one.sheetPrompts[0]).toContain('피부·손가락·몸통');
  expect(one.sheetPrompts[0]).not.toContain('벨트 두 개');
  expect(one.sheetPrompts[0]).toContain('1행 1열: 투구 앞면 / 1행 2열: 같은 투구 뒷면');
  expect(one.sheetPrompts[0]).toContain('3행 1열: 장화 앞면 / 3행 2열: 같은 장화 뒷면');
  expect(one.sheetPrompts[0]).toContain('3행 3~4열은 빈 칸');
  expect(costumeReviewTargets(draft)[0].target).toContain('최대 6개');
  draft.components.push({ id: 'item-5', name: '허리띠' }, { id: 'item-6', name: '망토' });
  syncPanels();
  const two = compileCostume(draft, files);
  expect(two.sheetPrompts).toHaveLength(2);
  expect(two.sheetPrompts[0]).not.toContain('망토');
  expect(two.sheetPrompts[1]).toContain('2열×1행');
  expect(two.sheetPrompts[1]).toContain('망토');
});

it('보완 조건이 없으면 제목과 표기 안내를 요청문에 넣지 않는다', () => {
  const draft = example();
  draft.schemaVersion = 2;
  draft.components = ['투구', '털 목깃', '장갑', '장화'].map((name, index) => ({
    id: `item-${index}`,
    name,
  }));
  draft.panels = draft.components.flatMap((component) => [
    { title: '앞면', componentIds: [component.id], unknownIds: [] },
    { title: '뒷면', componentIds: [component.id], unknownIds: [] },
  ]);
  draft.constraints = [];
  const empty = compileCostume(draft, files);
  expect(empty.ok).toBe(true);
  expect(empty.sheetPrompts).toHaveLength(2);
  for (const text of [empty.prompt, ...empty.sheetPrompts]) {
    expect(text).not.toContain('[보완 조건]');
    expect(text).not.toContain('출처 표시이며');
    expect(text.endsWith('[참조]\n1번째 이미지: 의상 앞면만')).toBe(true);
  }
  // 조건이 둘째 장의 구성품에만 있으면 첫 장에는 제목을 넣지 않습니다.
  draft.constraints = [
    {
      id: 'boots',
      targetId: 'item-3',
      value: { kind: 'count', count: 2 },
      source: 'specified',
      evidence: [],
      accepted: false,
      included: true,
      required: true,
    },
  ];
  const partial = compileCostume(draft, files);
  expect(partial.prompt).toContain('출처 표시이며');
  expect(partial.prompt).toContain('[보완 조건]\n장화: 총 2개 (사용자 지정, 필수)');
  expect(partial.sheetPrompts[0]).not.toContain('[보완 조건]');
  expect(partial.sheetPrompts[0]).not.toContain('출처 표시이며');
  expect(partial.sheetPrompts[1]).toContain('[보완 조건]\n장화: 총 2개 (사용자 지정, 필수)');
  // 제외한 조건만 남아도 제목은 나가지 않습니다.
  draft.constraints[0].included = false;
  draft.constraints[0].required = false;
  expect(compileCostume(draft, files).prompt).not.toContain('[보완 조건]');
  const legacy = example();
  legacy.constraints = [];
  expect(compileCostume(legacy, files).prompt).not.toContain('[보완 조건]');
  expect(compileCostume(example(), files).prompt).toContain(
    '[보완 조건]\n벨트: 총 1개 (관찰, 필수)',
  );
});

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

it('시트 요청문은 표현 방식·칸 배치·조건 표기를 정하고 뒷면 미확정을 한 가지로 처리한다', () => {
  const draft = example();
  draft.schemaVersion = 2;
  draft.sheetCapacity = 6;
  draft.panels = draft.components.flatMap((component) => [
    { title: '앞면', componentIds: [component.id], unknownIds: [] },
    { title: '뒷면', componentIds: [component.id], unknownIds: [] },
  ]);
  draft.constraints.push({
    ...draft.constraints[1],
    id: 'hook',
    value: { kind: 'attachment', otherId: 'coat', relation: '왼쪽 고리에 매달림' },
  });
  draft.constraints.push({
    ...draft.constraints[1],
    id: 'wear',
    value: {
      kind: 'body_use',
      wearer: '인물 A',
      bodyPart: '허리',
      side: 'center',
      relation: '허리에 두름',
    },
  });
  draft.unknowns.push({
    id: 'coat-back',
    targetId: 'coat',
    reason: '등쪽 여밈이 보이지 않음',
    action: 'block',
    naturalCompletion: false,
  });
  draft.unknowns[0].action = 'do-not-infer';
  const output = compileCostume(draft, files);
  const sheet = output.sheetPrompts[0];
  expect(sheet).toContain('고스트 마네킹 방식');
  expect(sheet).not.toContain('빈 의복의 개구부로 표현');
  expect(sheet).toContain('먼저 닿는 쪽의 약 85%');
  expect(sheet).toContain('시트 배경은 흰색 단색');
  expect(sheet).toContain('몸에 입지 않는 소품과 장비는 손이나 몸 없이 단독 물체로');
  expect(sheet).toContain('"자료 없음" 표시만 예외');
  expect(sheet).toContain('출처 표시이며 모두 같은 강도로');
  expect(sheet).toContain('착용 부위 조건은 구성품의 방향');
  expect(sheet).toContain('벨트: 외투와의 결합 — 왼쪽 고리에 매달림');
  expect(sheet).toContain('1행 2열: 빈 칸. 외투 뒷면 자료 없음');
  expect(sheet).not.toContain('임의 보완을 선택한 경우에만');
});

function frontOnly(names: string[]): Costume {
  const draft: Costume = {
    schemaVersion: 2,
    sheetCapacity: 6,
    emptyBack: 'omit',
    id: 'front-only',
    name: '앞면만 있는 의상',
    references: [{ id: 'front', fileId: 'source.jpg', useFor: '의상 전체' }],
    components: names.map((name, index) => ({ id: `c${index}`, name })),
    constraints: [],
    exclusions: [],
    unknowns: names.map((_, index) => ({
      id: `u${index}`,
      targetId: `c${index}`,
      reason: '원본에서 뒷면이 보이지 않음',
      action: 'do-not-infer' as const,
      naturalCompletion: false,
    })),
    panels: [],
  };
  draft.panels = draft.components.flatMap((component) => [
    { title: '앞면', componentIds: [component.id], unknownIds: [] },
    { title: '뒷면', componentIds: [component.id], unknownIds: [] },
  ]);
  return draft;
}

it('뒷면 칸을 빼는 의상은 뒷면 자료가 없는 구성품을 앞면 한 칸만 그리고 자료 없음 칸을 만들지 않는다', () => {
  const draft = frontOnly(['셔츠', '바지', '벨트', '신발', '귀걸이']);
  const output = compileCostume(draft, files);
  expect(output.ok).toBe(true);
  const sheet = output.sheetPrompts[0];
  expect(sheet).toContain('3열×2행. 구성품마다 앞면 한 칸씩 놓고');
  expect(sheet).toContain('1행 1열: 셔츠 앞면. 뒷면 자료가 없어 이 한 칸만 그립니다.');
  expect(sheet).toContain('2행 2열: 귀걸이 앞면.');
  expect(sheet).toContain('2행 3열은 비워 두세요. 그림도 글자도 넣지 않습니다.');
  expect(sheet).toContain('시트 어디에도 "자료 없음" 같은 글자를 넣지 마세요.');
  expect(sheet).not.toContain('빈 칸.');
  expect(sheet).not.toContain('표시만 예외');
  expect(output.prompt).toContain('1번째 시트 1행 1열 — 셔츠: 앞면만.');
  const targets = costumeReviewTargets(draft);
  expect(targets[0].target).toContain(
    '뒷면 자료가 없는 구성품은 앞면 한 칸만, "자료 없음" 칸 없음',
  );
  expect(targets.find((t) => t.id === 'panel:1:absence')?.target).toBe(
    '셔츠 뒷면: 뒷면 칸을 만들지 않고 이 구성품의 뒷면을 시트 어디에도 그리지 않음',
  );
  expect(targets.some((t) => t.id === 'panel:1:structure')).toBe(false);
  // 패널 번호가 아니라 요청문과 같은 자리로 부릅니다.
  expect(targets.find((t) => t.id === 'panel:0:structure')?.target).toContain(
    '1행 1열 앞면 (셔츠): ',
  );
  expect(targets.find((t) => t.id === 'panel:8:detail')?.target).toContain('2행 2열 앞면: ');
  expect(targets.some((t) => /^[0-9]+번 /.test(t.target))).toBe(false);

  // 같은 내용이라도 이 설정이 없는 저장본은 이전 배치와 이전 검수 문구를 그대로 씁니다.
  delete draft.emptyBack;
  const legacy = compileCostume(draft, files).sheetPrompts[0];
  expect(legacy).toContain('4열×3행');
  expect(legacy).toContain('1행 2열: 빈 칸. 셔츠 뒷면 자료 없음');
  expect(costumeReviewTargets(draft).find((t) => t.id === 'panel:1:absence')?.target).toBe(
    '2번 뒷면 (셔츠): 자료 없음 칸에 의상·신체·실루엣을 그리지 않음',
  );
});

it('뒷면 칸을 빼는 의상에서 앞뒤가 모두 있는 구성품은 나란한 두 칸을 쓰고 섞인 배치를 한 줄씩 채운다', () => {
  const draft = frontOnly(['외투', '벨트', '장갑']);
  // 외투와 장갑은 뒷면 자료가 있고, 벨트의 뒷면은 생성기에 맡깁니다.
  draft.unknowns = [
    { ...draft.unknowns[1], reason: '등쪽 버클이 보이지 않음', naturalCompletion: true },
  ];
  const all = compileCostume(draft, files).sheetPrompts[0];
  expect(all).toContain('2열×3행. 확인된 구성품의 앞뒤를 나란히 놓고');
  expect(all).toContain('2행 1열: 벨트 앞면 / 2행 2열: 같은 벨트 뒷면');
  expect(all).not.toContain('비워 두세요');

  draft.unknowns[0].naturalCompletion = false;
  const mixed = compileCostume(draft, files).sheetPrompts[0];
  expect(mixed).toContain(
    '4열×2행. 뒷면 자료가 있는 구성품은 앞뒤를 나란히, 뒷면 자료가 없는 구성품은 앞면 한 칸만 놓고',
  );
  expect(mixed).toContain('1행 1열: 외투 앞면 / 1행 2열: 같은 외투 뒷면');
  expect(mixed).toContain('1행 3열: 벨트 앞면. 뒷면 자료가 없어 이 한 칸만 그립니다.');
  expect(mixed).toContain('1행 4열은 비워 두세요.');
  expect(mixed).toContain('2행 1열: 장갑 앞면 / 2행 2열: 같은 장갑 뒷면');
  expect(mixed).toContain('2행 3~4열은 비워 두세요.');
  // 요청문이 뒷면 칸을 뺀 구성품은 검수 목표도 같은 구성품을 '그리지 않음'으로 봅니다.
  const targets = costumeReviewTargets(draft);
  expect(targets.some((t) => t.id === 'panel:3:absence')).toBe(true);
  expect(targets.some((t) => t.id === 'panel:1:structure')).toBe(true);
  // 뒷면 칸은 앞면 바로 옆 자리로 부릅니다.
  expect(targets.find((t) => t.id === 'panel:1:structure')?.target).toContain(
    '1행 2열 뒷면 (외투): ',
  );
  expect(targets.find((t) => t.id === 'panel:5:structure')?.target).toContain(
    '2행 2열 뒷면 (장갑): ',
  );
  // 이전 저장본은 '등쪽'을 검수 목표에서 뒷면 자료 없음으로 보지 않던 그대로입니다.
  delete draft.emptyBack;
  expect(costumeReviewTargets(draft).some((t) => t.id === 'panel:3:absence')).toBe(false);
});
