import { GROUPS, isGroupId, type GroupId } from './groups.ts';
import { STYLE_DESCRIPTION_SECTION, extractionPrompt } from './references.ts';
import type { WeightedGuide } from './weighted-guide.ts';

type GuideKind = WeightedGuide['kind'];

/** 가이드 종류가 실제로 쓰는 범위만 태그로 받게 합니다. 다른 그룹까지 받으면 가이드 원문에 섞입니다. */
export const GUIDE_TAG_GROUPS: Record<GuideKind, GroupId[]> = {
  pose_composition: ['comp', 'pose'],
  style: ['style'],
  expression: ['expr'],
};

/**
 * 가이드의 레퍼런스 한 장에서 태그를 읽어 달라는 외부 판독용 요청문입니다.
 * 앱은 이미지를 판독하지 않습니다. 화면과 CLI가 같은 문구를 씁니다.
 */
export function guideTagPrompt(
  guide: Pick<WeightedGuide, 'kind' | 'references'>,
  referenceIndex: number,
  options: { name?: string; scope?: string; ignore?: string } = {},
) {
  const reference = guide.references[referenceIndex];
  if (!reference) return '';
  return extractionPrompt(
    options.name ?? `레퍼런스 ${referenceIndex + 1}`,
    GUIDE_TAG_GROUPS[guide.kind],
    options.scope ?? reference.region,
    options.ignore ?? '',
    // 스타일은 보완문 칸에 그림체 설명을 받고, 포즈·표정은 [notes]의 문장을 보완문으로 옮깁니다.
    { styleDescription: guide.kind === 'style', notesForPrompt: guide.kind !== 'style' },
  );
}

export type GuideTagReading = {
  /** 이 가이드가 받는 그룹의 태그입니다. */
  tags: string[];
  /** 판독 쪽이 그룹이나 표기를 확신하지 못해 [unc]에 둔 표현입니다. */
  uncertain: string[];
  /** 태그만으로 부족한 좌우·위치·관계 설명입니다. 포즈·표정은 보완문으로 옮깁니다. */
  notes: string[];
  /** 스타일의 그림체 설명 문장입니다. */
  description: string[];
  /** 판독 쪽이 확인하지 못했다고 적은 것입니다. 가이드에 넣지 않습니다. */
  unknowns: string[];
  /** 가이드에 넣지 않는 줄입니다. 범위 밖 그룹, 알 수 없는 제목, 태그로 읽을 수 없는 표현이 여기에 남습니다. */
  unprocessed: string[];
};

/**
 * 판독 응답을 가이드에 넣을 부분으로 나눕니다. 응답의 [그룹] 제목 줄은 가이드 원문에 넣지 않습니다.
 * 가이드 원문에서 대괄호는 약화 문법이라 제목 줄이 그대로 들어가면 약화 구간으로 읽힙니다.
 * 응답이 맞는지는 판단하지 않습니다. 넣기 전에 사람이 레퍼런스와 대조해야 합니다.
 */
export function readGuideTagResponse(raw: string, kind: GuideKind): GuideTagReading {
  const reading: GuideTagReading = {
    tags: [],
    uncertain: [],
    notes: [],
    description: [],
    unknowns: [],
    unprocessed: [],
  };
  const wanted = GUIDE_TAG_GROUPS[kind];
  type Section = 'tags' | 'uncertain' | 'notes' | 'description' | 'unknowns' | 'unprocessed';
  // 제목 없이 태그만 온 응답은 이 가이드의 태그로 읽습니다.
  let section: Section = 'tags';
  for (const original of raw.split(/\r?\n/)) {
    const line = original.trim();
    if (!line || /^```/.test(line)) continue;
    const heading = line.match(/^(?:\[([^\]]+)\]|#{1,3}\s+(.+))$/);
    if (heading) {
      const label = (heading[1] ?? heading[2]).split('/')[0].trim();
      const group = isGroupId(label) ? label : GROUPS.find((item) => item.label === label)?.id;
      section =
        group === 'unc'
          ? 'uncertain'
          : group
            ? wanted.includes(group)
              ? 'tags'
              : 'unprocessed'
            : label === 'notes'
              ? 'notes'
              : label === 'unknowns'
                ? 'unknowns'
                : label === STYLE_DESCRIPTION_SECTION && kind === 'style'
                  ? 'description'
                  : 'unprocessed';
      if (section === 'unprocessed') reading.unprocessed.push(line);
      continue;
    }
    if (section !== 'tags' && section !== 'uncertain') {
      reading[section].push(line.replace(/^[-*]\s+/, ''));
      continue;
    }
    for (const value of line
      .replace(/^[-*]\s+/, '')
      .split(/[,，]/)
      .map((text) => text.trim())
      .filter(Boolean)) {
      // 괄호·콜론이 든 표현은 가중치 문법과 섞이므로 태그로 넣지 않고 검토 대상으로 남깁니다.
      if (value.length > 300 || /[{}[\]:]/.test(value) || value.split(/\s+/).length > 5)
        reading.unprocessed.push(value);
      else if (!reading.tags.includes(value) && !reading.uncertain.includes(value))
        reading[section].push(value);
    }
  }
  return reading;
}

/** 판독 응답에서 가이드 원문과 보완문에 넣을 글을 만듭니다. 빈 값은 그 칸을 바꾸지 않는다는 뜻입니다. */
export function guideTagApplication(
  reading: GuideTagReading,
  kind: GuideKind,
  options: { includeUncertain?: boolean } = {},
) {
  return {
    text: [...reading.tags, ...(options.includeUncertain ? reading.uncertain : [])].join(', '),
    supplement: (kind === 'style' ? reading.description : reading.notes).join('\n'),
  };
}

const RESPONSE_SECTIONS = ['notes', 'unknowns', STYLE_DESCRIPTION_SECTION];

/** 가이드 원문에 판독 응답의 제목 줄이 그대로 남은 곳을 찾습니다. 대괄호는 약화 문법으로 읽힙니다. */
export function responseHeadingLines(text: string) {
  return text.split(/\r?\n/).flatMap((value, index) => {
    const heading = value.trim().match(/^\[([^\]]+)\]$/);
    return heading && (isGroupId(heading[1]) || RESPONSE_SECTIONS.includes(heading[1]))
      ? [{ line: index + 1, heading: heading[0] }]
      : [];
  });
}
