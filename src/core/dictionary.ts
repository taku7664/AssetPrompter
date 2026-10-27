import type { DictionaryEntry, Tag } from './model.ts';
import type { GroupId } from './groups.ts';

const entries = (
  group: GroupId,
  slot: string,
  values: [string, string, ...string[]][],
): DictionaryEntry[] =>
  values.map(([text, ko, ...aliases]) => ({ text, ko, aliases, group, slot }));

/** 첫 사전은 별도로 고른 일반적인 시각 조건입니다. 서비스별 지원 여부를 뜻하지 않습니다. */
export const BASE_DICTIONARY: DictionaryEntry[] = [
  ...entries('quality', '', [
    ['high_detail', '세밀한 묘사'],
    ['clean_lines', '깔끔한 선'],
    ['sharp_focus', '선명한 초점'],
  ]),
  ...entries('style', '', [
    ['cel_shading', '셀 채색', 'cell shading'],
    ['watercolor', '수채화'],
    ['pixel_art', '픽셀 아트'],
    ['line_art', '선화', 'lineart'],
    ['flat_color', '단색 채색'],
    ['soft_shading', '부드러운 음영'],
    ['pencil_sketch', '연필 스케치'],
  ]),
  ...entries('comp', 'shot', [
    ['full_body', '전신', 'fullbody'],
    ['upper_body', '상반신'],
    ['close_up', '클로즈업', 'close-up'],
    ['wide_shot', '넓은 구도'],
  ]),
  ...entries('comp', 'angle', [
    ['front_view', '정면'],
    ['three_quarter_view', '3/4 방향'],
    ['side_view', '측면'],
    ['from_above', '위에서 내려다봄'],
    ['eye_level', '눈높이'],
  ]),
  ...entries('pose', '', [
    ['standing', '서 있음'],
    ['sitting', '앉아 있음'],
    ['walking', '걷기'],
    ['running', '달리기'],
    ['jumping', '점프'],
    ['waving', '손 흔들기'],
    ['holding_staff', '지팡이 들기'],
  ]),
  ...entries('identity', '', [
    ['elf', '엘프'],
    ['robot', '로봇'],
    ['knight', '기사'],
    ['mage', '마법사'],
    ['adventurer', '모험가'],
  ]),
  ...entries('body', '', [
    ['wings', '날개'],
    ['tail', '꼬리'],
    ['horns', '뿔'],
    ['pointed_ears', '뾰족한 귀'],
    ['tall', '큰 키'],
    ['short_stature', '작은 키'],
    ['scar', '흉터'],
  ]),
  ...entries('hair', 'haircolor', [
    ['black_hair', '검은 머리', '검정 머리'],
    ['blonde_hair', '금발', 'blond_hair'],
    ['brown_hair', '갈색 머리'],
    ['red_hair', '빨간 머리'],
    ['blue_hair', '파란 머리'],
    ['white_hair', '흰 머리'],
  ]),
  ...entries('hair', 'hairlength', [
    ['short_hair', '짧은 머리'],
    ['long_hair', '긴 머리'],
  ]),
  ...entries('hair', 'eyecolor', [
    ['blue_eyes', '파란 눈'],
    ['brown_eyes', '갈색 눈'],
    ['green_eyes', '초록 눈'],
  ]),
  ...entries('hair', '', [
    ['ponytail', '포니테일'],
    ['braid', '땋은 머리'],
    ['bangs', '앞머리'],
  ]),
  ...entries('expr', '', [
    ['smile', '미소'],
    ['serious', '진지한 표정'],
    ['surprised', '놀란 표정'],
    ['sad', '슬픈 표정'],
    ['angry', '화난 표정'],
    ['eyes_closed', '감은 눈'],
  ]),
  ...entries('costume', '', [
    ['navy_cloak', '남색 망토'],
    ['cloak', '망토'],
    ['brown_boots', '갈색 부츠'],
    ['silver_clasp', '은색 잠금장식'],
    ['hat', '모자'],
    ['armor', '갑옷'],
    ['gloves', '장갑'],
    ['staff', '지팡이'],
    ['sword', '검'],
    ['backpack', '배낭'],
  ]),
  ...entries('bg', '', [
    ['plain_white_background', '흰 배경', 'white_background'],
    ['forest', '숲'],
    ['city', '도시'],
    ['indoors', '실내'],
    ['outdoors', '야외'],
    ['sunset', '노을'],
    ['soft_light', '부드러운 조명'],
    ['rim_light', '윤곽 조명'],
    ['night', '밤'],
  ]),
];
export const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[_\s-]+/g, ' ');
export function dictionaryEntries(custom: DictionaryEntry[]) {
  const overrides = new Set(custom.map((entry) => normalize(entry.text)));
  return [...custom, ...BASE_DICTIONARY.filter((entry) => !overrides.has(normalize(entry.text)))];
}
export function lookup(text: string, custom: DictionaryEntry[] = []) {
  const normalized = normalize(text);
  return dictionaryEntries(custom).find((entry) =>
    [entry.text, entry.ko, ...entry.aliases].some((value) => normalize(value) === normalized),
  );
}
export function searchDictionary(query: string, custom: DictionaryEntry[]) {
  if (!normalize(query)) return [];
  return dictionaryEntries(custom)
    .map((entry, index) => ({
      entry,
      index,
      score: matchScore(query, [entry.text, entry.ko, ...entry.aliases]),
    }))
    .filter(({ score }) => score !== null)
    .sort((a, b) => a.score! - b.score! || a.index - b.index)
    .map(({ entry }) => entry);
}

/** 정확한 이름을 먼저 찾고, 구분자와 단어 순서가 달라도 모든 검색어를 확인합니다. */
function matchScore(query: string, values: string[]): number | null {
  const key = normalize(query);
  const compact = key.replaceAll(' ', '');
  const normalized = values.map(normalize).filter(Boolean);
  if (!key) return 0;
  if (normalized.some((value) => value.replaceAll(' ', '') === compact)) return 0;
  if (normalized.some((value) => value.replaceAll(' ', '').startsWith(compact))) return 1;
  if (normalized.some((value) => value.replaceAll(' ', '').includes(compact))) return 2;
  if (key.split(' ').every((word) => normalized.some((value) => value.includes(word)))) return 3;
  return null;
}

export function matchesTag(
  query: string,
  tag: Pick<Tag, 'text' | 'ko'>,
  custom: DictionaryEntry[],
) {
  const entry = lookup(tag.text, custom);
  return (
    matchScore(query, [tag.text, tag.ko, ...(entry ? [entry.ko, ...entry.aliases] : [])]) !== null
  );
}
