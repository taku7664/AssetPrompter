import { z } from 'zod';
import {
  CHARACTER_VIEWS,
  PRODUCTION_CONDITIONS,
  PRODUCTION_RULES,
  productionViewLabels,
} from './character-production.ts';
import { viewCropAreaSchema } from './character-view-crops.ts';
import { VIEW_LABELS } from './character.ts';
import {
  PLACEMENT_VIEW_RULE,
  placementByView,
  placementIssue,
  placementLine,
  placementSchema,
} from './placement.ts';

const id = z.string().trim().min(1).max(100);
const view = z.enum(CHARACTER_VIEWS);

/**
 * 원본 복장 그대로 정면·좌측면·후면·우측면을 만드는 기본 4면도입니다.
 * 체형 기준을 만드는 캐릭터 작업과 달리 판독·검수·채택을 다루지 않습니다.
 */
export const turnaroundSchema = z
  .object({
    schemaVersion: z.literal(1),
    basedOn: z
      .object({ turnaroundId: id, revision: z.number().int().positive() })
      .strict()
      .optional(),
    id,
    name: z.string().trim().min(1).max(500),
    references: z.array(z.object({ id, fileId: id, note: z.string().max(1000) }).strict()).max(10),
    views: z.array(view).length(4),
    pose: z.enum(['original', 'a', 't']),
    note: z.string().max(5000),
    /**
     * 한쪽에만 있거나 위치가 중요한 것의 이름과 인물 기준 위치입니다.
     * 기본 4면도는 의상·캐릭터 기준을 받지 않으므로 여기에 따로 적습니다. 없는 저장본은 이전과 같은 요청문을 만듭니다.
     */
    placements: z
      .array(
        z
          .object({ id, name: z.string().trim().min(1).max(200), placement: placementSchema })
          .strict(),
      )
      .max(30)
      .optional(),
    results: z.array(z.object({ id, fileId: id }).strict()).max(30),
    /** 시점마다 조각 하나만 둡니다. 결과 이미지의 픽셀을 그대로 자른 파일입니다. */
    crops: z
      .array(z.object({ view, sourceFileId: id, fileId: id, area: viewCropAreaSchema }).strict())
      .max(4),
  })
  .strict()
  .superRefine((draft, ctx) => {
    if (new Set(draft.views).size !== 4)
      ctx.addIssue({
        code: 'custom',
        message: '정면·좌측면·후면·우측면을 각각 한 번씩 배치하세요.',
      });
    if (new Set(draft.crops.map((c) => c.view)).size !== draft.crops.length)
      ctx.addIssue({ code: 'custom', message: '같은 시점의 조각이 중복되었습니다.' });
  });
export type Turnaround = z.infer<typeof turnaroundSchema>;

export const TURNAROUND_POSES = {
  original: {
    label: '원본 자세 그대로',
    text: '원본의 자세(팔·다리의 각도, 손 모양, 발 간격)를 네 시점 모두에서 그대로 유지. 시점마다 자세를 바꾸지 않음.',
  },
  a: {
    label: 'A포즈 (팔 약 45도)',
    text: '네 시점 모두 A포즈: 똑바로 서서 양팔은 팔꿈치를 편 채 몸통에서 약 45도 벌려 내림, 손바닥은 허벅지 쪽, 두 발은 골반 너비로 벌리고 발끝은 앞을 향함. 원본 자세가 달라도 이 자세로 바꿈.',
  },
  t: {
    label: 'T포즈 (팔 수평)',
    text: '네 시점 모두 T포즈: 똑바로 서서 양팔은 팔꿈치를 편 채 어깨 높이에서 좌우 수평으로 벌림, 손바닥은 바닥 쪽, 두 발은 골반 너비로 벌리고 발끝은 앞을 향함. 원본 자세가 달라도 이 자세로 바꿈.',
  },
} as const;

export function newTurnaround(): Turnaround {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '새 4면도',
    references: [],
    views: [...CHARACTER_VIEWS],
    pose: 'original',
    note: '',
    results: [],
    crops: [],
  };
}

/** 원본 첨부 순서와 조건을 묶어 4면도 요청문을 만듭니다. 생성 결과의 품질은 판정하지 않습니다. */
export function compileTurnaround(
  input: unknown,
  availableFiles: ReadonlySet<string>,
  maxCharacters?: number,
) {
  const parsed = turnaroundSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => issue.message),
      prompt: '',
      characters: 0,
      bytes: 0,
    };
  const draft = parsed.data;
  const errors: string[] = [];
  if (!draft.references.length) errors.push('원본 이미지를 등록하세요.');
  if (new Set(draft.references.map((r) => r.id)).size !== draft.references.length)
    errors.push('원본 이미지 ID가 중복되었습니다.');
  for (const [index, reference] of draft.references.entries())
    if (!availableFiles.has(reference.fileId))
      errors.push(`원본 이미지 파일을 찾지 못했습니다: 이미지 ${index + 1}`);
  const placements = draft.placements ?? [];
  if (new Set(placements.map((item) => item.id)).size !== placements.length)
    errors.push('위치 항목 ID가 중복되었습니다.');
  for (const item of placements) {
    const issue = placementIssue(item.placement);
    if (issue) errors.push(`${item.name}: ${issue}`);
  }
  const labels = productionViewLabels({});
  const lines = [
    '[출력]',
    `첨부한 원본과 같은 캐릭터의 4면도 한 장. 화면 왼쪽부터 ${draft.views.map((v) => labels[v]).join(' / ')}.`,
    PRODUCTION_RULES.layout,
    `${PRODUCTION_CONDITIONS.sameScale.text}, ${PRODUCTION_CONDITIONS.sameCameraHeight.text}, ${PRODUCTION_CONDITIONS.sameFloor.text}. 카메라는 인물 허리 높이에서 수평으로 보고 원근 왜곡이 거의 없게 함.`,
    '머리끝부터 발끝까지, 손끝과 장비의 끝까지 잘리지 않게 전신 포함.',
    '흰색 단색 배경과 고른 조명. 바닥 그림자와 배경 사물을 넣지 않음.',
    '[원본 유지]',
    '원본의 캐릭터를 입은 그대로 옮김. 의상·갑옷·투구·장비를 벗기거나 단순화하지 않음.',
    '각 조각의 외곽선, 조각 수, 겹친 순서, 색, 재질, 장식의 위치와 좌우 비대칭을 원본과 같게 유지. 원본에 없는 장식·무기·망토·문양을 추가하지 않음.',
    '체형과 머리 대 신체 비율, 그림체(선·채색·명암 방식)도 원본과 같게 유지.',
    '정면 패널은 원본에서 보이는 모습과 같아야 함.',
    '[자세]',
    TURNAROUND_POSES[draft.pose].text,
    '고개는 어느 시점에서도 카메라 쪽으로 돌리지 않고 몸통과 같은 방향.',
    '[보이지 않는 면]',
    '원본에서 보이지 않는 후면과 측면은 정면에서 보이는 구조가 끊기지 않고 이어지게만 완성.',
    '정면에 있는 조각은 옆과 뒤에서도 같은 위치·크기·두께로 보여야 함. 네 시점은 같은 물체를 회전시킨 모습.',
    '[참조]',
    ...draft.references.map(
      (reference, index) =>
        `이미지 ${index + 1}: ${reference.note.trim() || '캐릭터 원본. 이 모습을 그대로 옮김'}`,
    ),
    ...(placements.length
      ? [
          '[좌우 위치]',
          PLACEMENT_VIEW_RULE,
          ...placements.flatMap((item) => {
            const byView = placementByView(item.placement);
            return [
              `${item.name}: ${placementLine(item.placement)}`,
              ...draft.views.map((view) => `  ${VIEW_LABELS[view]}: ${byView[view]}`),
            ];
          }),
        ]
      : []),
    ...(draft.note.trim() ? ['[추가 지시]', draft.note.trim()] : []),
  ];
  const prompt = lines.join('\n');
  const characters = [...prompt].length;
  if (maxCharacters !== undefined) {
    if (!Number.isInteger(maxCharacters) || maxCharacters <= 0)
      errors.push('분량 기준은 양의 정수 문자 수로 지정하세요.');
    else if (characters > maxCharacters)
      errors.push('분량 기준을 초과했습니다. 원문을 자르지 않았습니다.');
  }
  return {
    ok: errors.length === 0,
    errors,
    prompt,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
