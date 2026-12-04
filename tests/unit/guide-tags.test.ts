import { expect, it } from 'vitest';
import {
  guideTagApplication,
  guideTagPrompt,
  readGuideTagResponse,
  responseHeadingLines,
} from '../../src/core/guide-tags.ts';
import { inspectWeightedGuide, type WeightedGuide } from '../../src/core/weighted-guide.ts';

function guide(kind: WeightedGuide['kind']): WeightedGuide {
  return {
    schemaVersion: 1,
    id: 'guide',
    name: '검사',
    kind,
    text: '',
    target: '인물 A',
    supplement: '',
    ...(kind === 'pose_composition' ? { propHandling: 'none' as const } : {}),
    references: [
      { id: 'a', fileId: 'a.png', region: '화면 가운데 인물의 자세' },
      { id: 'b', fileId: 'b.png', region: '' },
    ],
    candidates: [],
  };
}

it('가이드의 태그 판독 요청문은 종류에 맞는 그룹만 묻고 내부 사정을 싣지 않는다', () => {
  const pose = guideTagPrompt(guide('pose_composition'), 0, { ignore: '의상' });
  expect(pose).toContain('첨부한 이미지 “레퍼런스 1”에서 구도, 포즈·행동에 해당하는 특징만');
  expect(pose).toContain('comp: 구도');
  expect(pose).toContain('pose: 포즈·행동');
  expect(pose).not.toContain('style: 스타일');
  expect(pose).toContain('가져올 특징: 화면 가운데 인물의 자세');
  expect(pose).toContain('추출하지 않을 특징: 의상');
  // 판독에 필요 없는 출처 이야기와 묻지 않는 그룹 수는 싣지 않습니다.
  expect(pose).not.toContain('JroAIChat');
  expect(pose).not.toContain('11개');
  expect(pose).toContain('Danbooru의 공식 태그 분류가 아닙니다');
  // 포즈·표정은 [notes]가 보완문으로 가므로 생성 요청문에 실린다는 점과 쓰는 방식을 알립니다.
  expect(pose).toContain('[notes]의 문장은 이미지 생성 요청문에 그대로 실립니다');
  expect(pose).toContain('좌우는 인물 자신의 몸 기준');
  // 표기 확인 이야기는 보완문으로 가지 않게 [unknowns]로 보냅니다.
  expect(pose).toContain('표기를 확인하지 못했는지는 [unknowns]에 적으세요');
  expect(pose).not.toContain('[notes]에 표기 확인이 필요하다고');

  const style = guideTagPrompt(guide('style'), 0);
  expect(style).toContain('style: 스타일');
  expect(style).toContain('[style_description]');
  // 스타일은 그림체 설명을 보완문에 받으므로 [notes] 안내를 덧붙이지 않습니다.
  expect(style).not.toContain('[notes]의 문장은 이미지 생성 요청문에');
  // 레퍼런스가 없는 번호에는 요청문을 만들지 않고, 영역을 비워 둔 레퍼런스는 그 줄을 뺍니다.
  expect(guideTagPrompt(guide('style'), 5)).toBe('');
  expect(guideTagPrompt(guide('expression'), 1)).not.toContain('가져올 특징');
});

it('판독 응답에서 제목 줄을 걸러 태그와 보완 문장을 나눈다', () => {
  const raw = [
    '```',
    '[comp]',
    'full_body, from_side',
    '[pose]',
    '- standing, hand_on_hip',
    'full_body',
    '[costume]',
    'white_shirt',
    '[unc]',
    'weight_on_left_leg',
    '[notes]',
    '- 오른손을 허리에 올림',
    '몸은 화면 왼쪽으로 조금 기울어짐',
    '[unknowns]',
    'weight_on_left_leg의 Danbooru 표기를 확인하지 못함',
    '```',
  ].join('\n');
  const reading = readGuideTagResponse(raw, 'pose_composition');
  // 같은 태그는 한 번만, 범위 밖 그룹([costume])은 넣지 않고 남깁니다.
  expect(reading.tags).toEqual(['full_body', 'from_side', 'standing', 'hand_on_hip']);
  expect(reading.uncertain).toEqual(['weight_on_left_leg']);
  expect(reading.notes).toEqual(['오른손을 허리에 올림', '몸은 화면 왼쪽으로 조금 기울어짐']);
  expect(reading.unknowns).toEqual(['weight_on_left_leg의 Danbooru 표기를 확인하지 못함']);
  expect(reading.unprocessed).toEqual(['[costume]', 'white_shirt']);

  const applied = guideTagApplication(reading, 'pose_composition', { includeUncertain: true });
  expect(applied.text).toBe('full_body, from_side, standing, hand_on_hip, weight_on_left_leg');
  expect(applied.supplement).toBe('오른손을 허리에 올림\n몸은 화면 왼쪽으로 조금 기울어짐');
  // 넣을 글에는 대괄호 제목이 없어 약화 구간으로 읽히지 않습니다.
  expect(applied.text).not.toMatch(/[[\]]/);
  expect(guideTagApplication(reading, 'pose_composition').text).toBe(
    'full_body, from_side, standing, hand_on_hip',
  );
});

it('스타일 응답은 그림체 설명을 보완문으로 읽고 [notes]는 넣지 않는다', () => {
  const raw =
    '[style]\nflat_color\n[unc]\nvariable_line_weight\n[notes]\n표기 확인 필요\n[style_description]\n선은 연필로 그은 것처럼 결이 거칠다.\n그림자는 경계가 또렷한 청회색 면이다.';
  const reading = readGuideTagResponse(raw, 'style');
  const applied = guideTagApplication(reading, 'style', { includeUncertain: true });
  expect(applied.text).toBe('flat_color, variable_line_weight');
  expect(applied.supplement).toBe(
    '선은 연필로 그은 것처럼 결이 거칠다.\n그림자는 경계가 또렷한 청회색 면이다.',
  );
  expect(reading.notes).toEqual(['표기 확인 필요']);
  // 포즈 응답에 그림체 설명 제목이 오면 태그나 보완문으로 읽지 않습니다.
  const pose = readGuideTagResponse(
    '[pose]\nstanding\n[style_description]\n선이 굵다.',
    'pose_composition',
  );
  expect(guideTagApplication(pose, 'pose_composition').supplement).toBe('');
  expect(pose.unprocessed).toEqual(['[style_description]', '선이 굵다.']);
  // 제목 없이 태그만 온 응답과 한국어 그룹 이름 제목도 읽습니다. 가중치 기호가 든 표현은 남깁니다.
  expect(
    readGuideTagResponse('standing, {arms_up}, 1.2::running::', 'pose_composition'),
  ).toMatchObject({
    tags: ['standing'],
    unprocessed: ['{arms_up}', '1.2::running::'],
  });
  expect(readGuideTagResponse('## 표정\nsmile', 'expression').tags).toEqual(['smile']);
});

it('가이드 원문에 판독 응답의 제목 줄이 남아 있으면 제출 검사에서 알린다', () => {
  expect(responseHeadingLines('[comp]\nfull_body\n [notes] \n[from above], [unc]x')).toEqual([
    { line: 1, heading: '[comp]' },
    { line: 3, heading: '[notes]' },
  ]);
  const pasted = { ...guide('pose_composition'), text: '[comp]\nfull_body\n[pose]\nstanding' };
  const checked = inspectWeightedGuide(pasted, new Set(['a.png', 'b.png']));
  expect(checked.errors).toContain(
    '가이드 원문 1행에 판독 응답의 제목 줄([comp])이 그대로 있습니다. 대괄호는 약화 문법으로 읽힙니다. 제목 줄을 지우세요. 화면의 ‘레퍼런스에서 태그 판독 받기’와 CLI의 guide tag-apply는 응답에서 태그만 골라 넣습니다.',
  );
  expect(checked.errors.filter((error) => error.includes('판독 응답의 제목 줄'))).toHaveLength(2);
  // 사용자가 직접 쓴 약화 구간은 그대로 통과합니다.
  const weakened = { ...guide('pose_composition'), text: 'full_body, [from above], [[standing]]' };
  expect(
    inspectWeightedGuide(weakened, new Set(['a.png', 'b.png'])).errors.filter((error) =>
      error.includes('판독 응답의 제목 줄'),
    ),
  ).toEqual([]);
});
