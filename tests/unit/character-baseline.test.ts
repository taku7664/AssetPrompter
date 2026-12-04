import { expect, it } from 'vitest';
import { completeBodyFixture } from '../character-fixture.ts';
import {
  newCharacterProduction,
  compileCharacterProduction,
} from '../../src/core/character-production.ts';
import {
  CHARACTER_SECTIONS,
  CHARACTER_OUTPUT_DEFAULTS,
  DEFAULT_UNRESOLVED_ACTION,
  bodyAdjustmentText,
} from '../../src/core/character.ts';
import {
  characterExtractionPrompt,
  extractionDirections,
  missingBodyExtractionAspects,
  parseCharacterExtraction,
} from '../../src/core/character-extraction.ts';
import { acceptanceIssues } from '../../src/core/character-decision.ts';
import {
  NATURAL_COMPLETION_LABEL,
  UNRESOLVED_HELP,
  baselineIssues,
} from '../../src/core/character-baseline.ts';
import { characterReviewTargets } from '../../src/core/character-review-targets.ts';
import type { CharacterReview } from '../../src/core/character-review.ts';
function ready() {
  return completeBodyFixture(
    newCharacterProduction({
      schemaVersion: 1,
      id: 'test',
      name: '검사',
      sections: [...CHARACTER_SECTIONS],
      fields: [],
      images: [{ id: 'body', fileId: 'a'.repeat(64) + '.png', role: '체형', ignore: '의상' }],
      options: { ...CHARACTER_OUTPUT_DEFAULTS },
    }),
  );
}
function review(draft: ReturnType<typeof ready>): CharacterReview {
  return {
    candidateFileId: 'b'.repeat(64) + '.png',
    referenceFileIds: [draft.character.images[0].fileId],
    revision: 1,
    recordedAt: '2026-11-02',
    note: '합성 검수',
    items: characterReviewTargets(draft).map((t) => ({
      id: crypto.randomUUID(),
      requirementId: t.id,
      label: t.label,
      target: t.target,
      region: '합성 패널',
      verdict: 'match',
      observation: '합성 일치',
      inputConfirmed: true,
    })),
  };
}
it('빈 체형·부재만 있는 체형은 제출과 전체 일치 채택을 모두 막는다', () => {
  const draft = ready();
  draft.character.fields = [];
  expect(compileCharacterProduction(draft, new Set([draft.character.images[0].fileId])).ok).toBe(
    false,
  );
  expect(acceptanceIssues(draft, review(draft)).join()).toContain('체형 기준이 없습니다');
  completeBodyFixture(draft);
  draft.character.fields[0].original = { state: 'absent' };
  expect(compileCharacterProduction(draft, new Set([draft.character.images[0].fileId])).ok).toBe(
    false,
  );
});
it('원본 역할 ID가 body여도 네 시점의 체형·표식 목표와 충돌하지 않는다', () => {
  const targets = characterReviewTargets(ready());
  expect(new Set(targets.map((t) => t.id)).size).toBe(targets.length);
  expect(targets.filter((t) => t.id.endsWith(':marks'))).toHaveLength(4);
  expect(targets.filter((t) => t.id.endsWith(':image:body'))).toHaveLength(4);
});
it('수치 목표는 일치 체크만으로 채택할 수 없고 시점별 측정과 허용 오차를 검사한다', () => {
  const draft = ready(),
    field = draft.character.fields[0];
  field.original = { state: 'range', min: 0.9, max: 1.1 };
  field.measurementRule = {
    mode: 'widthRatio',
    views: ['front', 'back'],
    tolerance: 0,
    maxPanelSpread: 0.05,
    context: '같은 높이의 너비 비율',
  };
  const r = review(draft);
  const item = r.items.find((i) => i.requirementId === 'field:fixture-body')!;
  expect(acceptanceIssues(draft, r).join()).toContain('측정값을 하나');
  item.measurements = ['front', 'back'].map((view, i) => ({
    id: String(i),
    fileId: r.candidateFileId,
    label: '너비',
    mode: 'widthRatio',
    view: view as 'front' | 'back',
    width: 100,
    height: 100,
    landmarksVisible: true,
    points: [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 0, y: 0.5 },
      { x: 0.5, y: 0.5 },
    ],
  }));
  expect(acceptanceIssues(draft, r)).toEqual([]);
  item.measurements[1].points[1].x = 0.54;
  expect(acceptanceIssues(draft, r).join()).toContain('패널 간 편차');
  item.measurements[1].points[1].x = 0.8;
  expect(acceptanceIssues(draft, r).join()).toContain('허용 오차');
});
it('추출은 원본 번호·관찰 영역을 연결하고 중복·가짜 이미지·근거 없는 숫자를 거부한다', () => {
  const document = ready().character;
  const entry = {
    section: '고유 특징',
    label: '손등 표식',
    scope: '정면',
    value: { state: 'value', value: '꽃무늬' },
    imageNumber: 1,
    region: '손등',
    unit: '',
  };
  const raw = (items: unknown[]) =>
    JSON.stringify({ format: 'assetprompter-character-extraction-v2', items });
  expect(parseCharacterExtraction(raw([entry]), document)[0].evidence).toEqual([
    { imageId: 'body', region: '손등' },
  ]);
  expect(() => parseCharacterExtraction(raw([entry, entry]), document)).toThrow('중복');
  expect(() => parseCharacterExtraction(raw([{ ...entry, imageNumber: 2 }]), document)).toThrow(
    '이미지 번호',
  );
  expect(() =>
    parseCharacterExtraction(raw([{ ...entry, value: { state: 'value', value: 1.2 } }]), document),
  ).toThrow('측정 기준');
  // 미확정으로 온 항목의 처리 방침은 요청문에 그대로 나가므로 생성 모델이 따를 문장만 넣습니다.
  const unknown = parseCharacterExtraction(
    raw([{ ...entry, value: { state: 'unknown', reason: '장갑에 가려 보이지 않음' } }]),
    document,
  )[0];
  expect(unknown.unresolvedAction).toBe(DEFAULT_UNRESOLVED_ACTION);
  expect(unknown.unresolvedAction).not.toContain('채택');
  expect(unknown.original).toEqual({ state: 'unknown', reason: '장갑에 가려 보이지 않음' });
});
it('추출 검토에서 체형 세 묶음의 누락을 표시한다', () => {
  const document = ready().character;
  const fields = parseCharacterExtraction(
    JSON.stringify({
      format: 'assetprompter-character-extraction-v2',
      items: [
        {
          section: '체형',
          bodyAspect: 'silhouette',
          label: '허리',
          scope: '사선',
          value: { state: 'value', value: '골반보다 좁아 보임' },
          imageNumber: 1,
          region: '허리 외곽',
          unit: '',
        },
      ],
    }),
    document,
  );
  expect(missingBodyExtractionAspects(fields)).toEqual(['등신', '가슴 돌출·등 굴곡']);
});
it('미확정 항목을 제외해도 기준 채택으로 숨길 수 없다', () => {
  const draft = ready();
  const hidden = structuredClone(draft.character.fields[0]);
  hidden.id = 'hidden';
  hidden.label = '후면 미확정';
  hidden.included = false;
  hidden.original = { state: 'unknown', reason: '후면 없음' };
  draft.character.fields.push(hidden);
  expect(acceptanceIssues(draft, review(draft)).join()).toContain('제외한 미확정');
  expect(acceptanceIssues(draft, review(draft))).toContain(UNRESOLVED_HELP);
});

it('미확정 항목으로 채택이 막히면 해결 방법을 한 번 알려 준다', () => {
  const draft = ready();
  for (const label of ['등신', '측면 굴곡']) {
    const unknown = structuredClone(draft.character.fields[0]);
    unknown.id = label;
    unknown.label = label;
    unknown.original = { state: 'unknown', reason: '원본 한 장으로 볼 수 없음' };
    unknown.unresolvedAction = '원본 실루엣 유지';
    draft.character.fields.push(unknown);
  }
  const blocked = acceptanceIssues(draft, review(draft));
  expect(blocked).toContain('등신: 미확정인 기준은 채택할 수 없습니다.');
  expect(blocked).toContain('측면 굴곡: 미확정인 기준은 채택할 수 없습니다.');
  expect(blocked.filter((issue) => issue === UNRESOLVED_HELP)).toHaveLength(1);
  expect(UNRESOLVED_HELP).toContain(`“${NATURAL_COMPLETION_LABEL}”을 켜세요`);
  expect(UNRESOLVED_HELP).toContain('원본을 더 등록해');
  // 제출 준비 단계의 오류에는 채택용 안내를 섞지 않습니다.
  expect(baselineIssues(draft.character)).not.toContain(UNRESOLVED_HELP);
  // 안내대로 보완을 맡기면 미확정 때문에 막히지 않습니다.
  for (const field of draft.character.fields.slice(-2)) field.naturalCompletion = true;
  expect(acceptanceIssues(draft, review(draft))).toEqual([]);
});

it('부위별 작은 값·큰 값을 출력하고 원본값과 다른 부위는 보존한다', () => {
  const draft = ready();
  const original = JSON.stringify(draft.character.fields);
  draft.character.bodyAdjustments = [
    { part: 'chest', weight: 0.7 },
    { part: 'hips', weight: 1.3 },
  ];
  const result = compileCharacterProduction(draft, new Set([draft.character.images[0].fileId]));
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('가슴: 0.7 — 원본보다 작게');
  expect(result.prompt).toContain('골반·둔부: 1.3 — 원본보다 크게');
  expect(result.prompt).toContain('가슴의 외곽을 최대 기준으로 삼고');
  expect(result.prompt).toContain('골반·둔부의 외곽을 최소 기준으로 삼고');
  expect(result.prompt).toContain('조절한 부위가 보이는 각 시점에서 같은 신체의 변화가 일관되게');
  expect(result.prompt).toContain('지정하지 않은 부위·얼굴·헤어·표식은 유지');
  expect(JSON.stringify(draft.character.fields)).toBe(original);
  expect(characterReviewTargets(draft).filter((t) => t.id.startsWith('adjustment:'))).toHaveLength(
    2,
  );
  expect(bodyAdjustmentText(draft.character, true)).not.toContain('최소 기준');
  draft.character.bodyAdjustments = [{ part: 'chest', weight: 2.5 }];
  expect(
    compileCharacterProduction(draft, new Set([draft.character.images[0].fileId])).prompt,
  ).toContain(
    '가슴: 2.5 — 원본보다 크게. 변화 강도: 강함 — 전신 실루엣에서 이 부위의 차이가 가장 먼저 눈에 띄는 정도. 원본에서 보이는 가슴의 외곽을 최소 기준으로 삼고',
  );
  draft.character.bodyAdjustments = [
    { part: 'chest', weight: 1.1 },
    { part: 'waist', weight: 0.7 },
  ];
  const tiers = compileCharacterProduction(
    draft,
    new Set([draft.character.images[0].fileId]),
  ).prompt;
  expect(tiers).toContain('가슴: 1.1 — 원본보다 크게. 변화 강도: 약함');
  expect(tiers).toContain('허리: 0.7 — 원본보다 작게. 변화 강도: 중간');
  expect(tiers).not.toContain('분명히');
  draft.character.bodyAdjustments[0].weight = 0;
  expect(compileCharacterProduction(draft, new Set([draft.character.images[0].fileId])).ok).toBe(
    false,
  );
});
it('보이지 않는 항목의 생성 위임은 원본 미확정을 보존하며 완전한 검수 후에만 채택한다', () => {
  const draft = ready();
  const hidden = structuredClone(draft.character.fields[0]);
  hidden.id = 'hidden';
  hidden.label = '후면 미확정';
  hidden.original = { state: 'unknown', reason: '후면 없음' };
  hidden.naturalCompletion = true;
  hidden.required = true;
  hidden.unresolvedAction = '기존 처리 방침';
  draft.character.fields.push(hidden);
  const result = compileCharacterProduction(draft, new Set([draft.character.images[0].fileId]));
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('주변 형태와 연결 구조에 맞춰 완성');
  expect(result.prompt).not.toContain('검수');
  expect(result.prompt).not.toContain('기존 처리 방침');
  // 확인할 수 없는 이유는 요청문에서 빠지지만 사람이 보는 검수 목표에는 그대로 남습니다.
  expect(result.prompt).not.toContain('후면 없음');
  expect(characterReviewTargets(draft).find((t) => t.id === 'field:hidden')!.target).toContain(
    '미확정: 후면 없음; 처리:',
  );
  const r = review(draft);
  expect(acceptanceIssues(draft, r)).toEqual([]);
  r.items.find((i) => i.requirementId === 'field:hidden')!.verdict = 'mismatch';
  expect(acceptanceIssues(draft, r).length).toBeGreaterThan(0);
  expect(hidden.original).toEqual({ state: 'unknown', reason: '후면 없음' });
  hidden.naturalCompletion = false;
  expect(compileCharacterProduction(draft, new Set([draft.character.images[0].fileId])).ok).toBe(
    false,
  );
});

it('응답 최상위 메타데이터는 조건으로 채택하지 않고 항목만 검토한다', () => {
  const document = ready().character;
  document.fields = [];
  const raw = JSON.stringify({
    format: 'assetprompter-character-extraction-v2',
    imageNumber: 1,
    observation: '추정 메모: 새 조건으로 추가하지 않음',
    items: [
      {
        section: '체형',
        label: '외곽',
        scope: '정면',
        value: { state: 'value', value: '어깨보다 허리가 좁음' },
        imageNumber: 1,
        region: '몸통',
        unit: '',
      },
    ],
  });
  const fields = parseCharacterExtraction(raw, document);
  expect(fields).toHaveLength(1);
  expect(fields[0].original).toEqual({ state: 'value', value: '어깨보다 허리가 좁음' });
  expect(JSON.stringify(fields)).not.toContain('추정 메모');
  expect(() => parseCharacterExtraction('{broken', document)).toThrow(
    'JSON 형식을 읽지 못했습니다',
  );
});

it('판독 요청문은 수치 항목을 붙일 묶음과 scope·unit 작성법을 정한다', () => {
  const prompt = characterExtractionPrompt(ready().character);
  expect(prompt).toContain('세 묶음을 각각 한 항목씩 반드시 반환');
  expect(prompt).not.toContain('세 묶음만');
  expect(prompt).toContain('widthToHeight·widthRatio·shoulderSlope·verticalPosition은 silhouette');
  expect(prompt).toContain('scope: 결과 시트에서 이 값을 지켜야 하는 시점입니다');
  expect(prompt).toContain('unit: 단위가 있는 수치에만 적으세요');
});

it('판독 요청문은 신발·머리카락에 가린 기준점을 범위로 재게 하고 허용 오차를 묻지 않는다', () => {
  const prompt = characterExtractionPrompt(ready().character);
  // 신발을 신은 원본이 항상 판독 불가가 되지 않게 합니다.
  expect(prompt).not.toContain('맨발');
  expect(prompt).toContain('세로 기준점은 두개골 윗점=0, 발바닥=1입니다');
  expect(prompt).toContain('신발이 바닥에 닿는 선에서 밑창 두께만큼 위로');
  expect(prompt).toContain('두께를 정확히 알 수 없는 만큼은 범위의 폭으로');
  expect(prompt).toContain('굽이 높아 발이 들렸거나');
  // 허용 오차는 판독 모델이 정할 수 없는 값입니다.
  expect(prompt).not.toContain('tolerance');
  expect(prompt).not.toContain('maxPanelSpread');
  expect(prompt).toContain('허용 오차는 적지 않습니다');
  // 사선에서 본 원본은 관찰한 방향 칸에 적고 적용 시점과 섞지 않습니다.
  expect(prompt).toContain('observedFrom: 원본에서 이 값을 관찰한 방향. 정면, 앞쪽 사선');
  expect(prompt).toContain('원본에서 값을 관찰한 방향이 아닙니다');
  // 등신 계산식은 한 번만 나오고 측면 돌출 식도 같은 목록에 있습니다.
  expect(prompt.split('headCount = ')).toHaveLength(2);
  expect(prompt.split('두개골 윗점=0')).toHaveLength(2);
  const section = (title: string) => prompt.indexOf(`\n[${title}]\n`);
  const order = ['원본', '판독할 항목', '판독 규칙', '수치와 기준점', '응답 형식'].map(section);
  expect(order.every((at) => at > 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(prompt.indexOf('- profileOffset = ')).toBeGreaterThan(prompt.indexOf('- headCount = '));
  expect(prompt.indexOf('- profileOffset = ')).toBeLessThan(section('응답 형식'));
  expect(prompt).toContain('최상위에는 format과 items만 씁니다');
  // 측정 정의는 생성 요청문에 실리므로 판독 과정과 좌표는 검토용 메모로 따로 받습니다.
  expect(prompt).toContain('context는 이미지 생성 요청문에 그대로 실립니다');
  expect(prompt).toContain('픽셀 좌표, 판독 과정, 원본의 신발·머리카락 이야기는 적지 마세요');
  expect(prompt).toContain('measurementNote: 수치 항목에만 넣습니다');
});

it('판독 응답은 단위 생략·관찰 방향·허용 오차 없는 수치를 받는다', () => {
  const document = ready().character;
  document.fields = [];
  const raw = (items: unknown[]) =>
    JSON.stringify({ format: 'assetprompter-character-extraction-v2', items });
  const fields = parseCharacterExtraction(
    raw([
      {
        section: '체형',
        bodyAspect: 'silhouette',
        label: '몸통과 팔다리의 비례',
        scope: '네 시점 공통',
        observedFrom: '앞쪽 사선',
        value: { state: 'value', value: '허리선부터 발목까지가 상체보다 김' },
        imageNumber: 1,
        region: '가슴·허리·골반 높이의 외곽',
      },
      {
        section: '체형',
        bodyAspect: 'headCount',
        label: '머리 대비 전신 높이',
        scope: '네 시점 공통',
        observedFrom: '앞쪽 사선',
        value: { state: 'range', min: 6.8, max: 7.3 },
        imageNumber: 1,
        region: '두개골 윗점·턱 끝·발바닥',
        unit: '등신',
        measurementRule: {
          mode: 'headCount',
          views: ['front'],
          context: '두개골 윗점~발바닥을 두개골 윗점~턱 끝으로 나눈 값',
        },
        measurementNote: '두개골 윗점 y=24~36px, 발바닥은 밑창 두께를 빼 y=1938~1946px',
      },
    ]),
    document,
  );
  // 판독 과정 메모는 항목에 넣지 않습니다. 요청문에 실리는 것은 측정 정의뿐입니다.
  expect(JSON.stringify(fields)).not.toContain('1938');
  // 단위를 생략한 항목은 빈 단위가 되고, 관찰한 방향은 적용 시점이 아니라 근거에 남습니다.
  expect(fields[0].unit).toBe('');
  expect(fields[0].scope).toBe('네 시점 공통');
  expect(fields[0].evidence).toEqual([
    { imageId: 'body', region: '앞쪽 사선: 가슴·허리·골반 높이의 외곽' },
  ]);
  // 허용 오차가 없으면 범위 안이면 통과, 패널 간 편차는 범위의 폭으로 채웁니다.
  expect(fields[1].measurementRule).toEqual({
    mode: 'headCount',
    views: ['front'],
    tolerance: 0,
    maxPanelSpread: 0.5,
    context: '두개골 윗점~발바닥을 두개골 윗점~턱 끝으로 나눈 값',
  });
  // 이전 형식처럼 허용 오차를 적어 온 응답은 그 값을 그대로 씁니다.
  const legacy = parseCharacterExtraction(
    raw([
      {
        section: '체형',
        bodyAspect: 'headCount',
        label: '등신',
        scope: '정면',
        value: { state: 'range', min: 7, max: 7.4 },
        imageNumber: 1,
        region: '전신',
        unit: '등신',
        measurementRule: {
          mode: 'headCount',
          views: ['front'],
          tolerance: 0.1,
          maxPanelSpread: 0.2,
          context: '정면 전신',
        },
      },
    ]),
    document,
  );
  expect(legacy[0].measurementRule).toMatchObject({ tolerance: 0.1, maxPanelSpread: 0.2 });
  expect(legacy[0].evidence).toEqual([{ imageId: 'body', region: '전신' }]);
});

it('판독 응답의 관찰 방향은 한 원본의 항목이 모두 같을 때만 원본의 방향으로 읽는다', () => {
  const document = ready().character;
  const item = (observedFrom?: string) => ({
    section: '고유 특징',
    label: `표식 ${observedFrom ?? '없음'}`,
    scope: '네 시점 공통',
    ...(observedFrom ? { observedFrom } : {}),
    value: { state: 'value', value: '왼쪽 눈 아래 점' },
    imageNumber: 1,
    region: '얼굴',
  });
  const raw = (items: unknown[]) =>
    JSON.stringify({ format: 'assetprompter-character-extraction-v2', items });
  expect(extractionDirections(raw([item('앞쪽 사선'), item('앞쪽 사선')]), document)).toEqual({
    body: '앞쪽 사선',
  });
  // 코드 울타리로 감싼 응답도 같은 결과입니다.
  expect(extractionDirections('```json\n' + raw([item('후면')]) + '\n```', document)).toEqual({
    body: '후면',
  });
  // 방향이 갈리거나, 빠진 항목이 있거나, 목록에 없는 말이면 옮기지 않습니다.
  expect(extractionDirections(raw([item('앞쪽 사선'), item('정면')]), document)).toEqual({});
  expect(extractionDirections(raw([item('앞쪽 사선'), item()]), document)).toEqual({});
  expect(extractionDirections(raw([item('비스듬히')]), document)).toEqual({});
  expect(extractionDirections('{broken', document)).toEqual({});
  // 사람이 이미 적은 방향은 응답으로 덮어쓰지 않습니다.
  document.images[0].direction = '정면';
  expect(extractionDirections(raw([item('앞쪽 사선')]), document)).toEqual({});
});
