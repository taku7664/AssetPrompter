import { GROUPS, groupLabel, type GroupId } from './groups.ts';
import type { Work } from './model.ts';
import type { ImportPreview } from './import.ts';

export const imageUrl = (fileId: string) => `/api/images/${encodeURIComponent(fileId)}`;

/** 사용자가 정한 범위만 추출하도록 외부 서비스용 요청문을 만듭니다. */
export function extractionPrompt(name: string, groups: GroupId[], scope: string, ignore: string) {
  const selected = GROUPS.filter((group) => groups.includes(group.id));
  if (!selected.length) return '';
  return [
    `첨부한 이미지 “${name}”에서 ${selected.map((group) => groupLabel(group.id)).join(', ')}에 해당하는 특징만 태그로 정리하세요.`,
    scope ? `가져올 특징: ${scope}` : '',
    ignore ? `추출하지 않을 특징: ${ignore}` : '',
    '',
    '태그 이름은 Danbooru의 대표 영문 태그 표기를 기준으로 작성하세요. 단어 사이는 밑줄(_)로 구분하고, 알고 있는 별칭은 대표 태그로 정리하세요.',
    '아래 11개 그룹 체계는 JroAIChat에서 가져온 편집용 분류이며 Danbooru의 공식 그룹 분류가 아닙니다.',
    '이번에 추출할 그룹:',
    ...selected.map((group) => `${group.id}: ${group.label}`),
    '',
    '선택한 그룹 식별자를 대괄호로 감싸 제목으로 적고 아래에 쉼표로 태그를 나열하세요. 빈 그룹은 생략하세요.',
    '요청 범위 안에서 관찰했지만 그룹을 정하기 어려운 태그는 [unc] (미분류)에 넣으세요. unc를 별도로 선택하지 않아도 이 경우에는 사용하세요. 선택하지 않은 범위의 특징을 미분류에 넣어 추출 범위를 넓히지 마세요.',
    'Danbooru의 대표 태그인지 확신할 수 없는 표현은 공식 태그처럼 만들지 마세요. 필요한 짧은 영문 표현을 [unc]에 두고 [notes]에 표기 확인이 필요하다고 적으세요.',
    '태그만으로 부족한 개수·해부학적 좌우·위치·관계는 [notes] 아래에 설명하세요.',
    '확인할 수 없는 정보는 추측하지 말고 [unknowns] 아래에 남기세요. 이미지에 보이지 않는 이름이나 설정을 만들지 마세요.',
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
