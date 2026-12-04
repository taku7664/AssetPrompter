import { GROUPS, groupLabel, type GroupId } from './groups.ts';
import type { Work } from './model.ts';
import type { ImportPreview } from './import.ts';

export const imageUrl = (fileId: string) => `/api/images/${encodeURIComponent(fileId)}`;

/** 스타일 판독 응답에서 그림체 설명 문장을 담는 구역 이름입니다. */
export const STYLE_DESCRIPTION_SECTION = 'style_description';

/**
 * 그림체는 태그와 첨부 이미지만으로는 생성 결과에 잘 옮겨지지 않았습니다.
 * 스타일 가이드를 만들 때는 선·채색·그림자를 설명하는 문장도 함께 받습니다.
 */
const styleDescriptionRequest = [
  `태그와 별도로 [${STYLE_DESCRIPTION_SECTION}] 아래에 이 그림의 그림체를 한국어 문장으로 설명하세요. 이 문장은 이미지 생성 모델이 같은 그림체로 그리도록 요청문에 그대로 실립니다.`,
  '다음 네 가지를 각각 한 문장으로, 이 그림에서 실제로 보이는 대로 적으세요: 선(펜·연필·목탄·붓 중 무엇으로 그은 것처럼 보이는지, 굵기가 고른지, 결이 매끈한지 거친지, 선의 색), 채색(면을 고르게 칠했는지 그라데이션으로 풀었는지), 그림자(경계가 또렷한지 흐린지, 그림자의 색), 표면 질감(종이·붓 자국의 유무).',
  '선의 결과 그림자의 경계는 그림을 확대해서 확인하세요. 전체를 한눈에 보면 거친 선도 가늘고 매끈하게 보입니다.',
  '생성 모델은 따로 지시하지 않으면 굵기가 고르고 매끈한 선과 부드러운 그라데이션 채색으로 그립니다. 이 그림이 그 기본과 다른 점은 “조금”, “약간” 같은 말로 약하게 적지 말고 분명하게 적으세요.',
  '“애니메이션풍”처럼 여러 그림에 두루 맞는 말은 쓰지 말고 이 그림을 다른 그림과 구별해 주는 점을 적으세요. 인물·의상·사물·구도·표정은 적지 마세요.',
  `[${STYLE_DESCRIPTION_SECTION}]에는 그림체를 설명하는 문장만 적으세요. 어떻게 확인했는지, 참고한 자료, 태그 표기 이야기는 여기에 적지 말고 [unknowns]에 적으세요. 응답은 이 구역의 마지막 문장으로 끝내세요.`,
];

/** 사용자가 정한 범위만 추출하도록 외부 서비스용 요청문을 만듭니다. */
export function extractionPrompt(
  name: string,
  groups: GroupId[],
  scope: string,
  ignore: string,
  options: { styleDescription?: boolean; notesForPrompt?: boolean } = {},
) {
  const selected = GROUPS.filter((group) => groups.includes(group.id));
  if (!selected.length) return '';
  return [
    `첨부한 이미지 “${name}”에서 ${selected.map((group) => groupLabel(group.id)).join(', ')}에 해당하는 특징만 태그로 정리하세요.`,
    scope ? `가져올 특징: ${scope}` : '',
    ignore ? `추출하지 않을 특징: ${ignore}` : '',
    '',
    '태그 이름은 Danbooru의 대표 영문 태그 표기를 기준으로 작성하세요. 단어 사이는 밑줄(_)로 구분하고, 알고 있는 별칭은 대표 태그로 정리하세요.',
    '아래 그룹은 이 요청에서 태그를 나눠 적기 위한 분류이며 Danbooru의 공식 태그 분류가 아닙니다.',
    '이번에 추출할 그룹:',
    ...selected.map((group) => `${group.id}: ${group.label}`),
    '',
    '선택한 그룹 식별자를 대괄호로 감싸 제목으로 적고 아래에 쉼표로 태그를 나열하세요. 빈 그룹은 생략하세요.',
    '요청 범위 안에서 관찰했지만 그룹을 정하기 어려운 태그는 [unc] (미분류)에 넣으세요. unc를 별도로 선택하지 않아도 이 경우에는 사용하세요. 선택하지 않은 범위의 특징을 미분류에 넣어 추출 범위를 넓히지 마세요.',
    'Danbooru의 대표 태그인지 확신할 수 없는 표현은 공식 태그처럼 만들지 마세요. 필요한 짧은 영문 표현을 [unc]에 두고, 어떤 표현의 표기를 확인하지 못했는지는 [unknowns]에 적으세요.',
    '태그만으로 부족한 개수·해부학적 좌우·위치·관계는 [notes] 아래에 설명하세요.',
    ...(options.notesForPrompt
      ? [
          '[notes]의 문장은 이미지 생성 요청문에 그대로 실립니다. 한국어로, 이미지에서 보이는 것만 한 줄에 하나씩 적으세요. 좌우는 인물 자신의 몸 기준으로 적으세요. 판독 과정이나 표기 확인 이야기는 [notes]에 적지 마세요.',
        ]
      : []),
    '확인할 수 없는 정보는 추측하지 말고 [unknowns] 아래에 남기세요. 이미지에 보이지 않는 이름이나 설정을 만들지 마세요.',
    ...(options.styleDescription ? styleDescriptionRequest : []),
  ]
    .filter((line, index, all) => line || (index > 0 && all[index - 1]))
    .join('\n');
}

/** 태그와 원문을 같은 편집 단위로 적용합니다. 교체는 선택한 대상의 태그에만 한정합니다. */
export function applyImport(
  work: Work,
  preview: ImportPreview,
  targetId: string,
  imageId: string,
  replace: boolean,
  enabledIndexes?: number[],
): Work {
  const chosen = enabledIndexes ? new Set(enabledIndexes) : null;
  const tags = preview.tags
    .filter((_, index) => !chosen || chosen.has(index))
    .map((tag) => ({ ...tag, targetId, source: { ...tag.source, referenceId: imageId } }));
  const record = {
    id: crypto.randomUUID(),
    targetId,
    imageId,
    raw: preview.raw,
    notes: preview.notes,
    unknowns: preview.unknowns,
    unprocessed: preview.unprocessed,
    tagIds: tags.map((tag) => tag.id),
    createdAt: new Date().toISOString(),
  };
  return {
    ...work,
    tags: [
      ...(replace ? work.tags.filter((tag) => tag.targetId !== targetId) : work.tags),
      ...tags,
    ],
    imports: [...work.imports, record],
  };
}
