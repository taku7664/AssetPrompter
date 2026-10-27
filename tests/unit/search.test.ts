import { expect, test } from 'vitest';
import { matchesTag, searchDictionary } from '../../src/core/dictionary.ts';

test('한국어, 별칭, 단어 순서, 전각 입력을 같은 검색 기준으로 처리한다', () => {
  for (const query of ['검정머리', 'hair black', 'ＢＬＡＣＫ＿ＨＡＩＲ', '머리 검은']) {
    expect(searchDictionary(query, []).map((entry) => entry.text)).toContain('black_hair');
    expect(matchesTag(query, { text: 'black_hair', ko: '' }, [])).toBe(true);
  }
  expect(matchesTag('blond hair', { text: 'blonde_hair', ko: '' }, [])).toBe(true);
  expect(matchesTag('black eyes', { text: 'black_hair', ko: '' }, [])).toBe(false);
});

test('정확한 결과를 먼저 표시하고 8개를 넘는 결과도 보존한다', () => {
  const custom = Array.from({ length: 15 }, (_, i) => ({
    text: `custom_${i}`,
    ko: `사용자 ${i}`,
    aliases: ['공통'],
    group: 'unc' as const,
    slot: '',
  }));
  expect(searchDictionary('공통', custom)).toHaveLength(15);
  expect(searchDictionary('custom_14', custom)[0].text).toBe('custom_14');
  expect(searchDictionary('staff', [])[0].text).toBe('staff');
  expect(matchesTag('공통', { text: 'custom_14', ko: '' }, custom)).toBe(true);
  expect(searchDictionary('없는검색어', custom)).toEqual([]);
});
