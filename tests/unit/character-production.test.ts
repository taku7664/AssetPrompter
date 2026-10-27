import { expect, it } from 'vitest';
import { MEASUREMENT_GARMENT } from '../../src/core/character-garment.ts';
import { characterReviewTargets } from '../../src/core/character-review-targets.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterDocument,
} from '../../src/core/character.ts';
import {
  compileCharacterProduction,
  newCharacterProduction,
} from '../../src/core/character-production.ts';

function ready() {
  const character: CharacterDocument = {
    schemaVersion: 1,
    id: 'case',
    name: '캐릭터',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [
      { id: 'source', fileId: 'source.png', role: '얼굴·헤어', ignore: '의상' },
      { id: 'guide', fileId: 'guide.png', role: '체형 가이드', ignore: '' },
    ],
    options: {
      ...CHARACTER_OUTPUT_DEFAULTS,
      proposeEstimates: false,
      includeAcceptedEstimates: false,
    },
  };
  const draft = newCharacterProduction(character);
  draft.side = 'left';
  draft.quarterSide = 'right';
  draft.quarterDegrees = 45;
  draft.garment = '사용자가 지정한 기준복';
  draft.guide.imageId = 'guide';
  return draft;
}
const files = new Set(['source.png', 'guide.png']);

it('측정복은 명시적으로 선택하며 패널별 변형 검수와 출력 제한을 보존한다', () => {
  const draft = ready();
  expect(draft.garmentProfile).toBeUndefined();
  draft.garmentProfile = MEASUREMENT_GARMENT.id;
  draft.garment = MEASUREMENT_GARMENT.text;
  const restored = JSON.parse(JSON.stringify(draft));
  const result = compileCharacterProduction(restored, files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('자연 허리선보다 위');
  expect(result.prompt).toContain('대퇴 시작점 바로 아래');
  expect(result.prompt).toContain('새 돌출·접힘·단차');
  expect(result.warnings).toContain(MEASUREMENT_GARMENT.limitation);
  const targets = characterReviewTargets(restored).filter((t) => t.id.startsWith('garment:'));
  expect(targets).toHaveLength(16);
  expect(new Set(targets.map((t) => t.id)).size).toBe(16);
  draft.garment = '허리까지 오는 긴 상의';
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
  delete draft.garmentProfile;
  expect(compileCharacterProduction(draft, files).ok).toBe(true);
  expect(characterReviewTargets(draft).some((t) => t.id.startsWith('garment:'))).toBe(false);
});

it('미정인 제작 설정을 자동 결정하지 않는다', () => {
  const draft = newCharacterProduction(ready().character);
  draft.side = null;
  const result = compileCharacterProduction(draft, files);
  expect(result.ok).toBe(false);
  expect(result.errors.join()).toContain('방향');
  expect(result.errors.join()).toContain('기준복');
});
it('선택한 네 시점·해부학적 방향·순서를 출력하고 원본은 보존한다', () => {
  const draft = ready();
  draft.views = ['back', 'front', 'quarter', 'side'];
  const before = JSON.stringify(draft);
  const result = compileCharacterProduction(draft, files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain(
    '후면 180도 / 정면 0도 / 사선 45도 (인물의 오른쪽 앞) / 측면 90도 (인물의 왼쪽면)',
  );
  expect(JSON.stringify(draft)).toBe(before);
  expect(compileCharacterProduction(JSON.parse(before), files)).toEqual(result);
});
it('중복 시점·잘못된 각도·참조 없는 제작을 차단한다', () => {
  const draft = ready();
  draft.views = ['front', 'front', 'side', 'quarter'];
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
  draft.views = ['front', 'back', 'side', 'quarter'];
  draft.quarterDegrees = 90;
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
  draft.quarterDegrees = 45;
  draft.character.images = [];
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
});
it('가이드 제출과 결과 조립을 구분하고 실제 파일을 확인한다', () => {
  const draft = ready();
  draft.guide.assembleWithResult = true;
  let result = compileCharacterProduction(draft, files);
  expect(result.ok).toBe(true);
  expect(result.images).toHaveLength(1);
  expect(result.prompt).not.toContain('체형 가이드');
  expect(compileCharacterProduction(draft, new Set(['source.png'])).ok).toBe(false);
  draft.guide.attachToRequest = true;
  result = compileCharacterProduction(draft, files);
  expect(result.images).toHaveLength(2);
  expect(result.prompt).toContain('이미지 2: 체형 가이드');
});
it('공통 조건 변경을 알리고 분량은 제작 조건까지 합쳐 검사한다', () => {
  const draft = ready();
  draft.conditions.neutralPose = { enabled: false, alternative: '사용자가 정한 팔 벌린 자세' };
  const full = compileCharacterProduction(draft, files);
  expect(full.warnings.join()).toContain('중립 직립 자세');
  expect(full.prompt).toContain('사용자가 정한 팔 벌린 자세');
  expect(full.prompt).not.toContain('중립 직립 자세,');
  const limited = compileCharacterProduction(draft, files, 1);
  expect(limited.ok).toBe(false);
  expect(limited.prompt).toBe(full.prompt);
});
