import { expect, it } from 'vitest';
import { compileCostume, type Costume } from '../../src/core/costume.ts';
import {
  applyCostumeExtraction,
  costumeExtractionPrompt,
  parseCostumeExtraction,
} from '../../src/core/costume-extraction.ts';

function draft(): Costume {
  return {
    schemaVersion: 2,
    sheetCapacity: 6,
    emptyBack: 'omit',
    id: 'set',
    name: '판독 검사',
    references: [{ id: 'ref', fileId: 'source.png', useFor: '의상 전체. 검과 칼집은 쓰지 않음' }],
    components: [{ id: 'shirt', name: '셔츠' }],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: [
      { title: '앞면', componentIds: ['shirt'], unknownIds: [] },
      { title: '뒷면', componentIds: ['shirt'], unknownIds: [] },
    ],
  };
}
const response = JSON.stringify({
  format: 'assetprompter-costume-extraction-v1',
  components: [
    {
      name: '셔츠',
      imageNumber: 1,
      region: '상체',
      side: 'center',
      backVisible: false,
      hidden: ['밑단이 바지 안에 들어가 길이와 모양이 보이지 않음.'],
    },
    {
      name: '귀걸이',
      imageNumber: 1,
      region: '인물의 오른쪽 귀',
      side: 'right',
      backVisible: false,
      hidden: [],
    },
    {
      name: '검',
      imageNumber: 1,
      region: '허리 왼쪽',
      side: 'left',
      opposite: 'absent',
      backVisible: true,
    },
  ],
});
let count = 0;
const newId = () => `id-${++count}`;

it('의상 판독 요청문은 구성품·좌우·보이지 않는 부분만 묻고 이미 적은 구성품과 제외한 것을 알린다', () => {
  const prompt = costumeExtractionPrompt(draft());
  expect(prompt).toContain('이미지 생성 요청이 아닙니다');
  expect(prompt).toContain('이미지 1: 의상 전체. 검과 칼집은 쓰지 않음');
  expect(prompt).toContain('[이미 적어 둔 구성품]\n셔츠');
  expect(prompt).toContain(
    '그 이름을 그대로 쓰세요. 설명에서 쓰지 않는다고 한 것은 구성품에 넣지 마세요',
  );
  expect(prompt).toContain('인물의 오른쪽은 정면에서 화면 왼쪽');
  expect(prompt).toContain('보이지 않는 쪽을 없다고 적지 마세요');
  expect(prompt).toContain('쓰지 않는다고 한 물건의 이름은 hidden에 적지 마세요');
  expect(prompt).toContain('모양을 지어내야 하는 부분');
  expect(prompt).toContain('format은 assetprompter-costume-extraction-v1');
  const empty = { ...draft(), components: [], panels: [] };
  expect(costumeExtractionPrompt(empty)).not.toContain('[이미 적어 둔 구성품]');
});

it('판독 응답은 형식과 원본 번호·이름 중복만 확인하고 코드 울타리를 벗긴다', () => {
  expect(parseCostumeExtraction(`\`\`\`json\n${response}\n\`\`\``, draft())).toHaveLength(3);
  expect(() => parseCostumeExtraction('구성품은 셔츠입니다', draft())).toThrow('JSON이 아닙니다');
  expect(() =>
    parseCostumeExtraction(JSON.stringify({ format: 'other', components: [] }), draft()),
  ).toThrow('형식이 요청과 다릅니다');
  const second = JSON.parse(response);
  second.components[1].imageNumber = 2;
  expect(() => parseCostumeExtraction(JSON.stringify(second), draft())).toThrow(
    '원본 2번이 없습니다',
  );
  second.components[1] = { ...second.components[0] };
  expect(() => parseCostumeExtraction(JSON.stringify(second), draft())).toThrow('두 번 있습니다');
});

it('응답을 넣으면 구성품·관찰한 좌우·뒷면 미확정·보완을 맡긴 부분이 생기고 원래 초안은 바뀌지 않는다', () => {
  const source = draft();
  const before = structuredClone(source);
  const readings = parseCostumeExtraction(response, source);
  const { draft: next, review } = applyCostumeExtraction(source, readings, { skip: ['검'], newId });
  expect(source).toEqual(before);
  expect(next.components.map((c) => c.name)).toEqual(['셔츠', '귀걸이']);
  expect(review.components).toEqual([
    { name: '셔츠', added: false, region: '상체' },
    { name: '귀걸이', added: true, region: '인물의 오른쪽 귀' },
  ]);
  // 반대쪽을 적지 않은 한쪽 위치는 없다고 단정하지 않습니다.
  const earring = next.components[1].id;
  expect(next.constraints).toEqual([
    {
      id: expect.any(String),
      targetId: earring,
      value: { kind: 'side', side: 'right', opposite: 'unknown' },
      source: 'observed',
      evidence: [{ referenceId: 'ref', region: '인물의 오른쪽 귀' }],
      accepted: false,
      included: true,
      required: false,
    },
  ]);
  expect(review.sides[0].label).toContain('반대쪽 미확정');
  expect(review.backs).toEqual(['셔츠', '귀걸이']);
  expect(review.hidden).toEqual([
    { name: '셔츠', reason: '밑단이 바지 안에 들어가 길이와 모양이 보이지 않음' },
  ]);
  expect(next.unknowns.map((u) => [u.reason, u.naturalCompletion])).toEqual([
    ['원본에서 뒷면이 보이지 않음', false],
    ['밑단이 바지 안에 들어가 길이와 모양이 보이지 않음', true],
    ['원본에서 뒷면이 보이지 않음', false],
  ]);
  expect(next.panels).toHaveLength(4);
  const compiled = compileCostume(next, new Set(['source.png']));
  expect(compiled.ok).toBe(true);
  expect(compiled.sheetPrompts[0]).toContain('2열×1행. 구성품마다 앞면 한 칸씩 놓고');
  expect(compiled.sheetPrompts[0]).toContain(
    '귀걸이: 인물의 오른쪽에 있음. 인물의 왼쪽은 원본에서 확인하지 못한 쪽이므로 새로 그려 넣지 않음(없다고 확인한 것은 아님) (관찰)',
  );
  expect(compiled.sheetPrompts[0]).toContain(
    '셔츠: 밑단이 바지 안에 들어가 길이와 모양이 보이지 않음. 보이지 않는 범위만 자연스럽게 보완하세요.',
  );

  // 보이지 않는 부분은 한 줄씩 뺄 수 있습니다.
  const trimmed = applyCostumeExtraction(source, readings, {
    skip: ['검'],
    skipHidden: ['셔츠: 밑단이 바지 안에 들어가 길이와 모양이 보이지 않음'],
    newId,
  });
  expect(trimmed.review.hidden).toEqual([]);
  expect(trimmed.draft.unknowns).toHaveLength(2);

  // 다시 넣어도 이미 적어 둔 좌우와 미확정을 늘리거나 바꾸지 않습니다.
  const again = applyCostumeExtraction(next, readings, { skip: ['검'], newId });
  expect(again.draft.constraints).toHaveLength(1);
  expect(again.draft.unknowns).toHaveLength(3);
  expect(again.review.kept).toEqual([
    '셔츠: 뒷면에 관해 이미 적어 둔 미확정을 그대로 둡니다.',
    '귀걸이: 이미 적어 둔 좌우 조건을 그대로 둡니다.',
    '귀걸이: 뒷면에 관해 이미 적어 둔 미확정을 그대로 둡니다.',
  ]);
});
