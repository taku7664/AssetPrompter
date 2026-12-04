import type { CharacterProduction } from '../src/core/character-production.ts';
import { BODY_REFERENCE_GARMENT } from '../src/core/character-garment.ts';

/** 저장·버전 회귀 검사의 유효 입력입니다. 실제 이미지 판독이나 품질 판정에 쓰지 않습니다. */
export function completeBodyFixture(draft: CharacterProduction) {
  draft.garment = BODY_REFERENCE_GARMENT.text;
  draft.garmentProfile = BODY_REFERENCE_GARMENT.id;
  if (!draft.character.sections.includes('체형')) draft.character.sections.push('체형');
  draft.character.fields.push({
    id: 'fixture-body',
    section: '체형',
    label: '검사용 원본 체형',
    scope: '정면',
    unit: '',
    original: { state: 'value', value: '합성 검사 목표' },
    evidence: [{ imageId: draft.character.images[0].id, region: '합성 기준 영역' }],
    candidates: [],
    acceptedId: null,
    included: true,
    required: true,
    critical: true,
    delivery: 'both',
    rangeMode: 'range',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
  });
  return draft;
}
