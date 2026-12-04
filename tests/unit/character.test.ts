import { describe, expect, it } from 'vitest';
import {
  CHARACTER_SECTIONS,
  characterSchema,
  compileCharacter,
  DEFAULT_UNRESOLVED_ACTION,
  NATURAL_COMPLETION_PROMPT,
  UNKNOWN_PROMPT,
  type CharacterDocument,
  type CharacterField,
} from '../../src/core/character.ts';

function field(
  id: string,
  original: CharacterField['original'] = { state: 'value', value: 1 },
): CharacterField {
  return {
    id,
    section: '체형',
    label: id,
    scope: '정면·후면',
    unit: '',
    original,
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
  };
}
it('원본 장면 입력은 실제 첨부 번호와 관찰 부위를 유지하고 검수된 기준으로 부르지 않는다', () => {
  const scar = field('흉터');
  scar.delivery = 'both';
  scar.original = { state: 'value', value: '왼쪽 볼의 세로 흉터' };
  scar.evidence = [{ imageId: 'face', region: '왼쪽 볼' }];
  const production = field('네 시점 전신');
  production.section = '출력';
  const doc = document([scar, production]);
  doc.images = [
    { id: 'face', fileId: 'face.png', role: '얼굴 원본', ignore: '의상' },
    { id: 'back', fileId: 'back.png', role: '후면 원본', ignore: '' },
  ];
  const before = structuredClone(doc);
  const files = new Set(['face.png', 'back.png']);
  const numbers = { originalNumbers: { face: 3, back: 1 } };
  const result = compileCharacter(doc, files, undefined, numbers);
  expect(result.ok).toBe(true);
  expect(result.prompt).toContain('이미지 3 왼쪽 볼');
  expect(result.prompt).not.toContain('검수된');
  expect(result.prompt).not.toContain('네 시점 전신');
  expect(result.conditions.map((c) => c.id)).toEqual(['흉터']);
  expect(compileCharacter(doc, new Set(['face.png']), undefined, numbers).errors.join()).toContain(
    '이미지 파일 없음',
  );
  const partial = compileCharacter(doc, new Set(['face.png']), undefined, {
    originalNumbers: { face: 3 },
  });
  expect(partial.ok).toBe(true);
  expect(partial.images.map((i) => i.fileId)).toEqual(['face.png']);
  expect(
    compileCharacter(doc, files, undefined, { originalNumbers: { back: 1 } }).errors.join(),
  ).toContain('첨부에서 제외');
  expect(
    compileCharacter(doc, files, undefined, { originalNumbers: { face: 1, back: 1 } }).ok,
  ).toBe(false);
  expect(
    compileCharacter(doc, files, undefined, { originalNumbers: { face: 1, back: 2, extra: 4 } }).ok,
  ).toBe(false);
  expect(compileCharacter(doc, files, undefined, numbers)).toEqual(result);
  expect(doc).toEqual(before);
});

function document(fields: CharacterField[]): CharacterDocument {
  return {
    schemaVersion: 1,
    id: 'case',
    name: '검사 사례',
    sections: [...CHARACTER_SECTIONS],
    fields,
    images: [],
    options: {
      omitEmptySections: true,
      omitEmptyFields: true,
      omitDerivedRatios: true,
      repeatCritical: false,
      proposeEstimates: false,
      includeAcceptedEstimates: false,
    },
  };
}
const files = new Set<string>();

describe('캐릭터 출력 조립', () => {
  it('후보의 외부 원문은 정확히 보존하고 제출문에 넣지 않는다', () => {
    const f = field('조건');
    const raw = '  외부 응답 원문\n[근거]\n끝 공백  ';
    f.candidates = [
      {
        id: 'candidate',
        kind: 'specified',
        value: { state: 'value', value: '채택값' },
        reason: '사용자 지정',
        evidence: [],
        source: {
          raw,
          request: '외부 요청 전체',
          service: '수동 서비스',
          recordedAt: '2026-10-27T00:00:00Z',
        },
      },
    ];
    f.acceptedId = 'candidate';
    const doc = characterSchema.parse(document([f]));
    expect(doc.fields[0].candidates[0].source?.raw).toBe(raw);
    const out = compileCharacter(doc, files);
    expect(out.prompt).toContain('채택값');
    expect(out.prompt).not.toContain('외부 응답');
    expect(out.prompt).not.toContain('외부 요청');
  });
  it('같은 조건의 다른 값과 이미지로만 전달하는 미확정 값을 차단한다', () => {
    const a = field('a'),
      b = field('b', { state: 'value', value: 2 });
    a.label = b.label = '어깨';
    expect(compileCharacter(document([a, b]), files).errors.join()).toContain('다른 값');
    a.original = { state: 'unknown', reason: '보이지 않음' };
    a.unresolvedAction = '추가 자료';
    a.delivery = 'image';
    a.evidence = [{ imageId: 'ref', region: '어깨' }];
    const doc = document([a]);
    doc.images = [{ id: 'ref', fileId: 'file', role: '어깨', ignore: '' }];
    expect(compileCharacter(doc, new Set(['file'])).errors.join()).toContain('텍스트 전달');
  });
  for (let bits = 0; bits < 16; bits++) {
    it(`네 출력 옵션 조합 ${bits}: 내용·반복·생략과 원본 보존`, () => {
      const a = field('어깨', { state: 'value', value: 2 });
      const b = field('골반');
      const r = field('비율', { state: 'value', value: 2 });
      r.derived = { numeratorId: a.id, denominatorId: b.id };
      a.critical = true;
      const doc = document([a, b, r, field('미입력', { state: 'empty' })]);
      Object.assign(doc.options, {
        omitEmptySections: !!(bits & 1),
        omitEmptyFields: !!(bits & 2),
        omitDerivedRatios: !!(bits & 4),
        repeatCritical: !!(bits & 8),
      });
      const before = JSON.stringify(doc);
      const out = compileCharacter(doc, files);
      expect(out.ok).toBe(true);
      expect(out.prompt.includes('[출력]')).toBe(!(bits & 1));
      expect(out.prompt.includes('미입력 [')).toBe(!(bits & 2));
      expect(out.prompt.includes('비율 [')).toBe(!(bits & 4));
      expect(out.prompt.match(/어깨 \[/g)?.length).toBe(bits & 8 ? 2 : 1);
      expect(JSON.stringify(doc)).toBe(before);
      expect(compileCharacter(doc, files)).toEqual(out);
    });
  }
  it('0·false·없음·미확정을 빈 값과 구분한다', () => {
    const unknown = field('후면', { state: 'unknown', reason: '가림' });
    unknown.unresolvedAction = '추가 참조 요청';
    const out = compileCharacter(
      document([
        field('영', { state: 'value', value: 0 }),
        field('꺼짐', { state: 'value', value: false }),
        field('흉터', { state: 'absent' }),
        unknown,
      ]),
      files,
    );
    expect(out.ok).toBe(true);
    for (const v of [': 0', ': false', ': 없음']) expect(out.prompt).toContain(v);
    // 미확정은 상태와 처리 방침만 싣고, 확인할 수 없는 이유는 요청문에 넣지 않습니다.
    expect(out.prompt).toContain('후면 [정면·후면]: 원본에서 확인되지 않음; 추가 참조 요청');
    expect(out.prompt).not.toContain('가림');
  });
  it('판독 이유와 채택 전 작업 메모를 생성 요청문에 싣지 않는다', () => {
    const reason = '두개골 윗점은 머리카락에, 발바닥은 신발에 가려져 있어 등신을 산출할 수 없다.';
    const memo = '원본에서 확인되지 않음. 새 관찰 사실로 취급하지 말고 기준 채택 전 보완할 것';
    const head = field('머리 대비 전신 높이', { state: 'unknown', reason });
    head.scope = '네 시점 공통';
    head.delivery = 'both';
    head.evidence = [{ imageId: 'ref', region: '앞쪽 사선 전신' }];
    head.unresolvedAction = memo;
    const doc = document([head]);
    doc.images = [{ id: 'ref', fileId: 'file', role: '얼굴과 체형', ignore: '' }];
    const available = new Set(['file']);

    // 이전 판독 적용이 저장한 메모는 저장본에 그대로 두고 요청문에서만 생성용 지시로 바꿉니다.
    const sheet = compileCharacter(doc, available);
    expect(sheet.ok).toBe(true);
    expect(sheet.prompt).toContain(
      `머리 대비 전신 높이 [네 시점 공통]: ${UNKNOWN_PROMPT} (이미지 1 앞쪽 사선 전신); ${DEFAULT_UNRESOLVED_ACTION}`,
    );
    for (const text of ['산출할 수 없다', '신발에 가려져', '기준 채택 전', '미확정:'])
      expect(sheet.prompt).not.toContain(text);
    expect(head.unresolvedAction).toBe(memo);
    expect(head.original).toEqual({ state: 'unknown', reason });

    // 사용자가 직접 적은 처리 방침은 그대로 나갑니다.
    head.unresolvedAction = '옆머리 길이에 맞춰 이어 그림';
    expect(compileCharacter(doc, available).prompt).toContain(
      `${UNKNOWN_PROMPT} (이미지 1 앞쪽 사선 전신); 옆머리 길이에 맞춰 이어 그림`,
    );

    // 보완을 맡긴 항목과 장면 조합에서도 이유 문장은 빠지고 보완 표시는 남습니다.
    head.naturalCompletion = true;
    const delegated = compileCharacter(doc, available).prompt;
    expect(delegated).toContain(
      `${UNKNOWN_PROMPT} (이미지 1 앞쪽 사선 전신); ${NATURAL_COMPLETION_PROMPT}`,
    );
    expect(delegated).not.toContain('산출할 수 없다');
    const scene = compileCharacter(doc, available, undefined, { number: 2 });
    expect(scene.conditions[0].text).toBe(
      `머리 대비 전신 높이 [네 시점 공통]: ${UNKNOWN_PROMPT} (이미지 2의 검수된 머리 대비 전신 높이); 이 항목은 생성으로 보완한 설정. 채택한 기준 이미지에 검수된 형태를 그대로 유지하고 새로 설계하지 않음`,
    );
  });
  it('필수 항목을 생략 옵션으로 숨기지 않는다', () => {
    const f = field('필수', { state: 'empty' });
    f.required = true;
    for (const included of [true, false]) {
      f.included = included;
      expect(compileCharacter(document([f]), files).ok).toBe(false);
    }
  });
  it('치수가 이미지에만 있거나 단위·시점이 다르면 비율을 남긴다', () => {
    const a = field('a', { state: 'value', value: 2 }),
      b = field('b'),
      r = field('r', { state: 'value', value: 2 });
    r.derived = { numeratorId: 'a', denominatorId: 'b' };
    for (const change of [
      { delivery: 'image' as const },
      { unit: 'cm' },
      { scope: '측면' },
      { included: false },
    ]) {
      const doc = document([{ ...a, ...change }, b, r]);
      expect(compileCharacter(doc, files).prompt).toContain('r [');
    }
    a.original = { state: 'range', min: 1.9, max: 2.1 };
    expect(compileCharacter(document([a, b, r]), files).prompt).toContain('r [');
  });
  it('직접 지정한 비율·필수 비율을 남긴다', () => {
    const a = field('a'),
      b = field('b'),
      r = field('r');
    expect(compileCharacter(document([a, b, r]), files).prompt).toContain('r [');
    r.derived = { numeratorId: 'a', denominatorId: 'b' };
    r.required = true;
    expect(compileCharacter(document([a, b, r]), files).prompt).toContain('r [');
  });
  it('범위 밖 지정은 막고 원래 범위는 보존한다', () => {
    const f = field('등신', { state: 'range', min: 6, max: 7 });
    f.rangeMode = 'chosen';
    f.chosenValue = 8;
    expect(compileCharacter(document([f]), files).ok).toBe(false);
    f.rangeMode = 'midpoint';
    expect(compileCharacter(document([f]), files).prompt).toContain('6.5');
    expect(f.original).toEqual({ state: 'range', min: 6, max: 7 });
  });
  it('추정 제안 옵션과 채택값 출력은 독립적이다', () => {
    const f = field('후면 연결', { state: 'unknown', reason: '보이지 않음' });
    f.unresolvedAction = '추가 자료 요청';
    f.candidates = [
      {
        id: 'estimate',
        kind: 'inferred',
        value: { state: 'value', value: '아래에서 연결' },
        reason: '측면에서 연결점 일부 확인',
        evidence: [{ imageId: 'ref', region: '머리' }],
      },
    ];
    const doc = document([f]);
    doc.images = [{ id: 'ref', fileId: 'file', role: '머리', ignore: '의상' }];
    const available = new Set(['file']);
    doc.options.proposeEstimates = true;
    doc.options.includeAcceptedEstimates = true;
    expect(compileCharacter(doc, available).prompt).not.toContain('아래에서 연결');
    f.acceptedId = 'estimate';
    doc.options.proposeEstimates = false;
    expect(compileCharacter(doc, available).prompt).toContain('아래에서 연결 (채택한 추정)');
    doc.options.includeAcceptedEstimates = false;
    expect(compileCharacter(doc, available).prompt).toContain(
      '후면 연결 [정면·후면]: 원본에서 확인되지 않음; 추가 자료 요청',
    );
    expect(characterSchema.parse(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
  it('참조 누락·근거 없는 이미지 전달·중복 ID·후보 연결 오류를 막는다', () => {
    const f = field('특징');
    f.delivery = 'image';
    expect(compileCharacter(document([f]), files).ok).toBe(false);
    f.evidence = [{ imageId: 'ref', region: '얼굴' }];
    const doc = document([f]);
    doc.images = [{ id: 'ref', fileId: 'missing', role: '얼굴', ignore: '' }];
    expect(compileCharacter(doc, files).errors.join()).toContain('파일 없음');
    expect(compileCharacter(document([f, f]), files).ok).toBe(false);
    f.acceptedId = 'missing';
    expect(compileCharacter(document([f]), files).ok).toBe(false);
  });
  it('분량 초과를 차단하되 프롬프트를 자르지 않는다', () => {
    const doc = document([field('내용', { state: 'value', value: '긴 내용' })]);
    const full = compileCharacter(doc, files),
      limited = compileCharacter(doc, files, 1);
    expect(limited.ok).toBe(false);
    expect(limited.prompt).toBe(full.prompt);
    expect(limited.bytes).toBe(Buffer.byteLength(limited.prompt));
  });
});
