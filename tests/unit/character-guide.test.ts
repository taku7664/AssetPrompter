import { expect, it } from 'vitest';
import { drawCharacterGuide } from '../../src/core/character-guide.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../../src/core/character.ts';
import {
  newCharacterProduction,
  compileCharacterProduction,
} from '../../src/core/character-production.ts';

function fixture() {
  const fields: CharacterField[] = [
    ['scale', 0.1],
    ['height', 0.5],
    ['width', 2],
  ].map(([id, value]) => ({
    id: String(id),
    label: String(id),
    original: { state: 'value', value: Number(value) },
    section: '체형',
    scope: '정면',
    unit: '',
    evidence: [],
    candidates: [],
    acceptedId: null,
    included: true,
    required: false,
    critical: false,
    delivery: 'text',
    rangeMode: 'range',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
  }));
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: 'guide-case',
    name: '작도 검사',
    fields,
    sections: [...CHARACTER_SECTIONS],
    images: [{ id: 'ref', fileId: 'ref.png', role: '캐릭터', ignore: '' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  for (const field of draft.character.fields) {
    field.evidence = [{ imageId: 'ref', region: '검사용 정면 기준점' }];
    field.measurementRule = {
      mode: 'widthRatio',
      views: ['front'],
      tolerance: 0,
      maxPanelSpread: 0,
      context: '작도 회귀 검사 전용 수치',
    };
  }
  draft.guide.drawing = {
    scaleFieldId: 'scale',
    rows: [
      {
        id: 'row',
        label: '허리 <기준>',
        view: 'front',
        heightFieldId: 'height',
        widthFieldId: 'width',
      },
    ],
  };
  return draft;
}
it('선택한 수치만 작도하고 누락·범위를 임의로 채우지 않는다', () => {
  const draft = fixture();
  const before = structuredClone(draft);
  const output = drawCharacterGuide(draft.character, draft.guide.drawing!);
  expect(output.ok).toBe(true);
  expect(output.svg).toContain('허리 &lt;기준&gt;');
  expect(output.svg).toContain('y 0.5000');
  expect(drawCharacterGuide(draft.character, draft.guide.drawing!)).toEqual(output);
  expect(draft).toEqual(before);
  draft.character.fields[2].original = { state: 'range', min: 1.5, max: 2.5 };
  expect(drawCharacterGuide(draft.character, draft.guide.drawing!).ok).toBe(false);
  draft.character.fields[2].rangeMode = 'midpoint';
  expect(drawCharacterGuide(draft.character, draft.guide.drawing!).ok).toBe(true);
  draft.guide.drawing!.scaleFieldId = null;
  expect(drawCharacterGuide(draft.character, draft.guide.drawing!).ok).toBe(false);
});
it('등록 뒤 값이나 출처가 바뀐 가이드의 제출을 막는다', () => {
  const draft = fixture();
  const rendered = drawCharacterGuide(draft.character, draft.guide.drawing!);
  draft.character.images.push({ id: 'guide', fileId: 'guide.png', role: '가이드', ignore: '' });
  draft.guide.imageId = 'guide';
  draft.guide.attachToRequest = true;
  draft.guide.generated = { fileId: 'guide.png', signature: rendered.signature };
  const files = new Set(['ref.png', 'guide.png']);
  expect(compileCharacterProduction(draft, files).ok).toBe(true);
  draft.character.fields[2].original = { state: 'value', value: 3 };
  expect(compileCharacterProduction(draft, files).errors.join()).toContain('다시 작도');
  draft.guide.attachToRequest = false;
  expect(compileCharacterProduction(draft, files).ok).toBe(true);
});
