import { expect, it } from 'vitest';
import { characterReviewTargets, reviewCoverage } from '../../src/core/character-review-targets.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../../src/core/character.ts';
import type { CharacterReviewInput } from '../../src/core/character-review.ts';

it('검수 목표는 원래 범위와 채택 출처를 유지하며 추정 제출 옵션을 따른다', () => {
  const field: CharacterField = {
    id: 'ratio',
    label: '어깨 너비',
    section: '체형',
    scope: '정면',
    unit: '머리 너비',
    original: { state: 'range', min: 2, max: 3 },
    evidence: [],
    candidates: [
      {
        id: 'estimate',
        kind: 'inferred',
        value: { state: 'range', min: 2.1, max: 2.7 },
        reason: '참조에서 추정',
        evidence: [{ imageId: 'ref', region: '정면 어깨' }],
      },
    ],
    acceptedId: 'estimate',
    included: true,
    required: true,
    critical: false,
    delivery: 'text',
    rangeMode: 'midpoint',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
  };
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: 'test',
    name: '범위 검사',
    sections: [...CHARACTER_SECTIONS],
    fields: [field],
    images: [],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  draft.garment = '이번 기준복';
  draft.conditions.sameScale = { enabled: false, alternative: '패널별 배율 표시' };
  const before = structuredClone(draft);
  const targets = characterReviewTargets(draft);
  expect(targets.find((t) => t.id === 'field:ratio')).toMatchObject({
    target: '정면: 2.1~2.7 머리 너비',
    source: '채택한 추정',
  });
  expect(targets.find((t) => t.id === 'production:sameScale')?.target).toBe('패널별 배율 표시');
  expect(draft).toEqual(before);
  draft.character.options.includeAcceptedEstimates = false;
  expect(characterReviewTargets(draft).find((t) => t.id === 'field:ratio')).toMatchObject({
    target: '정면: 2~3 머리 너비',
    source: '원본',
  });
});

it('자유 검수 항목과 입력 확인 전 판정을 필수 조건의 일치로 세지 않는다', () => {
  const targets = [{ id: 'field:ratio', label: '어깨 너비', target: '2~3', source: '원본' }];
  const review: CharacterReviewInput = {
    candidateFileId: 'a'.repeat(64) + '.png',
    referenceFileIds: ['b'.repeat(64) + '.png'],
    items: [
      {
        id: 'item',
        label: '어깨 너비',
        target: '2~3',
        region: '정면',
        verdict: 'match',
        observation: '측정값 2.5',
      },
    ],
    note: '',
  };
  expect(reviewCoverage(targets, review)[0].state).toBe('미검수');
  review.items[0].requirementId = 'field:ratio';
  expect(reviewCoverage(targets, review)[0].state).toBe('제출 내용 확인 필요');
  review.items[0].inputMissing = true;
  expect(reviewCoverage(targets, review)[0].state).toBe('입력에서 누락');
  review.items[0].inputMissing = false;
  review.items[0].inputConfirmed = true;
  expect(reviewCoverage(targets, review)[0].state).toBe('일치');
  review.items[0].target = '2.5';
  expect(reviewCoverage(targets, review)[0].state).toBe('목표 불일치');
});

it('원본의 방향을 적으면 원본에 없는 시점은 원본 일치가 아니라 시점 간 일관성으로 검수한다', () => {
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: 'direction',
    name: '방향 검사',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [{ id: 'ref', fileId: 'a'.repeat(64) + '.png', role: '얼굴·체형', ignore: '의상' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  // 방향을 적지 않은 이전 작업의 목표는 한 글자도 바뀌지 않습니다. 채택 재검사가 이 문장을 비교합니다.
  const legacy = characterReviewTargets(draft);
  for (const view of ['front', 'left', 'back', 'right'])
    expect(legacy.find((t) => t.id === `reference:${view}:identity`)).toMatchObject({
      target: '원본의 얼굴 외곽·이목구비 배치·눈 색·헤어·피부와 일치',
      source: '원본 대조',
    });
  draft.character.images[0].direction = '앞쪽 사선';
  const directed = characterReviewTargets(draft);
  // 항목 수와 ID는 그대로이고, 원본이 보여 주는 정면만 원본과 대조합니다.
  expect(directed.map((t) => t.id)).toEqual(legacy.map((t) => t.id));
  const pick = (id: string) => directed.find((t) => t.id === id)!;
  expect(pick('reference:front:identity')).toEqual(
    legacy.find((t) => t.id === 'reference:front:identity'),
  );
  expect(pick('reference:front:body')).toEqual(legacy.find((t) => t.id === 'reference:front:body'));
  for (const view of ['left', 'back', 'right']) {
    const identity = pick(`reference:${view}:identity`);
    expect(identity.label).toContain('다른 시점과 이어지는 머리·피부');
    expect(identity.source).toBe('시점 간 일관성');
    expect(identity.target).toContain('원본은 앞쪽 사선만 보여 주고 이 시점은 없음');
    expect(identity.target).toContain('원본과 일치하는지로 판정하지 않음');
    expect(identity.target).not.toContain('이목구비');
    expect(pick(`reference:${view}:body`).target).toContain('같은 신체로 이어지는지');
    expect(pick(`reference:${view}:marks`).target).toContain('원본에 없는 표식이 생기지 않았는지');
  }
  // 그 밖의 목표는 방향을 적어도 바뀌지 않습니다.
  const untouched = (list: typeof legacy) =>
    list.filter((t) => !/^reference:(left|back|right):(identity|body|marks)$/.test(t.id));
  expect(untouched(directed)).toEqual(untouched(legacy));
  // 원본을 더해 시점이 채워지면 그 시점은 다시 원본과 대조합니다.
  draft.character.images.push({
    id: 'back',
    fileId: 'b'.repeat(64) + '.png',
    role: '뒷머리',
    ignore: '',
    direction: '후면',
  });
  const both = characterReviewTargets(draft);
  expect(both.find((t) => t.id === 'reference:back:identity')?.source).toBe('원본 대조');
  expect(both.find((t) => t.id === 'reference:left:identity')?.target).toContain(
    '원본은 앞쪽 사선·후면만 보여 주고',
  );
  // 사용자 조절 목표는 일관성 검수에서도 먼저 봅니다.
  draft.character.bodyAdjustments = [{ part: 'waist', weight: 0.8 }];
  expect(
    characterReviewTargets(draft).find((t) => t.id === 'reference:left:body')?.target,
  ).toContain('사용자 조절 목표 우선');
});
