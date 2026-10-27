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
