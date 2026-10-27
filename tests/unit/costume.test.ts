import { expect, it } from 'vitest';
import { compileCostume, type Costume } from '../../src/core/costume.ts';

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
