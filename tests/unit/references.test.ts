import { expect, test } from 'vitest';
import { extractionPrompt, applyImport } from '../../src/core/references.ts';
import { previewImport } from '../../src/core/import.ts';
import { makeTag, newWork, workSchema } from '../../src/core/model.ts';

test('선택한 추출 그룹, 태그 표기 기준, 미분류와 미확정 규칙을 명시한다', () => {
  const prompt = extractionPrompt('의상.png', ['costume'], '망토와 장식', '모자');
  expect(prompt).toContain('Danbooru');
  // 판독에 필요 없는 분류의 출처는 싣지 않고, 공식 분류가 아니라는 점만 알립니다.
  expect(prompt).not.toContain('JroAIChat');
  expect(prompt).toContain('Danbooru의 공식 태그 분류가 아닙니다');
  // 태그 작업실 요청에는 가이드용 [notes] 안내를 붙이지 않습니다.
  expect(prompt).not.toContain('이미지 생성 요청문에 그대로 실립니다');
  expect(prompt).toContain('costume: 의상·소품');
  expect(prompt).not.toContain('hair:');
  expect(prompt).toContain('[unc]');
  expect(prompt).toContain('[unknowns]');
  expect(prompt).toContain('추출하지 않을 특징: 모자');
  expect(prompt).not.toContain('style_description');
  expect(extractionPrompt('a', [], '', '')).toBe('');
  expect(extractionPrompt('a', ['hair', 'costume', 'hair'], '', '')).toBe(
    extractionPrompt('a', ['costume', 'hair'], '', ''),
  );
});

test('스타일 가이드용 판독 요청은 그림체 설명 문장을 따로 받는다', () => {
  const plain = extractionPrompt('style.png', ['style'], '전체의 선과 채색', '인물');
  const prompt = extractionPrompt('style.png', ['style'], '전체의 선과 채색', '인물', {
    styleDescription: true,
  });
  // 태그 요청은 그대로 두고 뒤에 설명 요청만 덧붙입니다.
  expect(prompt.startsWith(plain)).toBe(true);
  const added = prompt.slice(plain.length);
  expect(added).toContain('[style_description]');
  for (const part of ['선(', '채색(', '그림자(', '표면 질감(']) expect(added).toContain(part);
  expect(added).toContain('인물·의상·사물·구도·표정은 적지 마세요');
  // 판독 과정이 그림체 설명을 타고 장면 요청문에 실리지 않게 합니다.
  expect(added).toContain(
    '어떻게 확인했는지, 참고한 자료, 태그 표기 이야기는 여기에 적지 말고 [unknowns]에',
  );
  // 설명 구역은 태그 가져오기에서 태그로 읽히지 않고 검토 영역에 남습니다.
  const preview = previewImport(
    '[style]\nflat_color\n[style_description]\n선은 연필처럼 거칠다.',
    'a',
    'style',
    [],
  );
  expect(preview.tags).toHaveLength(1);
  expect(preview.unprocessed).toContain('선은 연필처럼 거칠다.');
});

test('명시적인 미분류를 유지하고 교체 대상 밖 태그와 추출 원문을 보존한다', () => {
  const work = newWork();
  work.targets.push({ id: 'a', name: '인물 A', kind: 'person' });
  work.tags = [makeTag('forest', 'scene'), makeTag('hat', 'a')];
  const raw =
    '[costume]\ncloak\n[unc]\nblack_hair\n[notes]\n표기 확인 필요\n[unknowns]\n뒷면은 보이지 않음';
  const preview = previewImport(raw, 'a', 'costume', []);
  expect(preview.tags[1].group).toBe('unc');
  const result = applyImport(work, preview, 'a', '', true);
  expect(result.tags.map((tag) => tag.text)).toEqual(['forest', 'cloak', 'black_hair']);
  expect(result.imports[0].raw).toBe(raw);
  expect(result.imports[0].unknowns).toEqual(['뒷면은 보이지 않음']);
  expect(workSchema.safeParse(result).success).toBe(true);
  expect(work.tags.map((tag) => tag.text)).toEqual(['forest', 'hat']);
});
