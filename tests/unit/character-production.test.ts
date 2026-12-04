import { completeBodyFixture } from '../character-fixture.ts';
import { expect, it } from 'vitest';
import { BODY_REFERENCE_GARMENT } from '../../src/core/character-garment.ts';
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
  completeBodyFixture(draft);
  draft.guide.imageId = 'guide';
  return draft;
}
const files = new Set(['source.png', 'guide.png']);

it('체형 기준복을 유지하고 자유 복장과 프로필 삭제 우회를 차단한다', () => {
  const draft = ready();
  expect(draft.garmentProfile).toBe(BODY_REFERENCE_GARMENT.id);
  const result = compileCharacterProduction(JSON.parse(JSON.stringify(draft)), files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('스포츠 브라형의 낮은 둥근 목선');
  expect(result.prompt).toContain('중간 밑위 기본 브리프');
  expect(characterReviewTargets(draft).filter((t) => t.id.startsWith('garment:'))).toHaveLength(16);
  draft.garment = '원본의 검은 드레스와 신발 유지';
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
  delete draft.garmentProfile;
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
  expect(characterReviewTargets(draft).filter((t) => t.id.startsWith('garment:'))).toHaveLength(16);
});

it('미정인 제작 설정을 자동 결정하지 않는다', () => {
  const draft = newCharacterProduction(ready().character);
  draft.garment = '';
  const result = compileCharacterProduction(draft, files);
  expect(result.ok).toBe(false);
  expect(result.errors.join()).toContain('기준복');
});
it('선택한 네 시점·해부학적 방향·순서를 출력하고 원본은 보존한다', () => {
  const draft = ready();
  expect(draft.views).toEqual(['front', 'left', 'back', 'right']);
  draft.views = ['back', 'front', 'right', 'left'];
  const before = JSON.stringify(draft);
  const result = compileCharacterProduction(draft, files);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain(
    '화면 왼쪽부터 후면 180도 / 정면 0도 / 우측면 90도 (카메라가 인물의 오른쪽면을 봄. 화면에서 인물의 코끝이 화면 오른쪽을 향함) / 좌측면 90도 (카메라가 인물의 왼쪽면을 봄. 화면에서 인물의 코끝이 화면 왼쪽을 향함)',
  );
  expect(result.prompt).not.toContain('사선');
  expect(result.prompt).toContain('약 45도 벌려 내림(A포즈)');
  expect(JSON.stringify(draft)).toBe(before);
  expect(compileCharacterProduction(JSON.parse(before), files)).toEqual(result);
  expect('side' in newCharacterProduction(draft.character)).toBe(false);
});
it('중복 시점·잘못된 각도·참조 없는 제작을 차단한다', () => {
  const draft = ready();
  draft.views = ['front', 'front', 'left', 'right'];
  expect(compileCharacterProduction(draft, files).ok).toBe(false);
  // 이전 측면 1개 + 사선 구성의 저장본은 읽히지만 새 제출에는 쓸 수 없습니다.
  const legacy = {
    ...structuredClone(draft),
    views: ['front', 'back', 'side', 'quarter'] as const,
    side: 'left' as const,
    quarterSide: 'right' as const,
    quarterDegrees: 45,
  };
  const old = compileCharacterProduction(legacy, files);
  expect(old.ok).toBe(false);
  expect(old.errors.join()).toContain('이전 구성(측면 1개 + 사선)');
  expect(old.prompt).toContain('사선 45도');
  expect(characterReviewTargets(legacy as never).length).toBeGreaterThan(0);
  draft.views = ['front', 'left', 'back', 'right'];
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

it('실제로 출력되는 구역과 출처 표시만 안내하고 시점 ID를 한글로 적는다', () => {
  const draft = ready();
  const plain = compileCharacterProduction(draft, files).prompt;
  expect(plain).not.toContain('[표시 안내]');
  const keep = structuredClone(draft.character.fields[0]);
  keep.id = 'keep';
  keep.section = '핵심 유지';
  keep.label = '왼팔 문신 위치';
  keep.measurementRule = {
    mode: 'verticalPosition',
    views: ['front', 'left'],
    tolerance: 0.02,
    maxPanelSpread: 0.03,
    context: '두개골 윗점 0, 맨발 발바닥 1',
  };
  keep.original = { state: 'value', value: 0.4 };
  draft.character.fields.push(keep);
  const prompt = compileCharacterProduction(draft, files).prompt;
  expect(prompt).toContain('[표시 안내]');
  expect(prompt).toContain('[핵심 유지]는 네 시점 모두에서 바뀌면 안 되는 조건');
  expect(prompt).not.toContain('[미확정]은');
  expect(prompt).toContain('적용 시점: 정면, 좌측면');
  expect(prompt).not.toContain('적용 시점: front');
});

it('검수 목표는 요청문과 같은 방향·조건·배치 문장을 쓴다', () => {
  const draft = ready();
  const prompt = compileCharacterProduction(draft, files).prompt;
  const targets = characterReviewTargets(draft);
  const views = targets.find((t) => t.id === 'production:views')!.target;
  expect(prompt).toContain(views);
  expect(views).toContain('화면에서 인물의 코끝이 화면 왼쪽을 향함');
  for (const id of ['production:neutralPose', 'production:layout', 'production:garmentColor'])
    expect(prompt).toContain(targets.find((t) => t.id === id)!.target);
  expect(targets.find((t) => t.id === 'production:neutralPose')!.label).toBe('중립 직립 자세');
  expect(prompt).toContain('고개는 어느 시점에서도 카메라 쪽으로 돌리지 않고 몸통과 같은 방향');
  expect(prompt).not.toContain('마른 모델');
  expect(targets.some((t) => t.label.includes('좌우 지정 없음'))).toBe(false);
  draft.character.bodyAdjustments = [{ part: 'chest', weight: 1.3 }];
  expect(characterReviewTargets(draft).find((t) => t.id === 'adjustment:chest')!.target).toContain(
    '변화 강도: 중간',
  );
});
