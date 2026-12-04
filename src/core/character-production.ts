import { z } from 'zod';
import { characterSchema, compileCharacter, VIEW_LABELS } from './character.ts';
import { drawCharacterGuide, guideDrawingSchema } from './character-guide.ts';
import { BODY_REFERENCE_GARMENT } from './character-garment.ts';
import { baselineIssues } from './character-baseline.ts';

/** 3D 생성 도구에 정면·좌·후·우를 따로 넣을 수 있게 좌우 측면을 각각 그립니다. */
export const CHARACTER_VIEWS = ['front', 'left', 'back', 'right'] as const;
/** 이전 저장본의 측면 1개 + 사선 구성은 읽기만 하고 새 제출에는 쓰지 않습니다. */
export const LEGACY_CHARACTER_VIEWS = ['side', 'quarter'] as const;
const view = z.enum([...CHARACTER_VIEWS, ...LEGACY_CHARACTER_VIEWS]);
const text = z.string().max(5000);
const commonCondition = z.object({ enabled: z.boolean(), alternative: text }).strict();

/** 제작 설정은 재사용할 캐릭터 정보와 분리해 최종 장면으로 새지 않게 합니다. */
export const characterProductionSchema = z
  .object({
    schemaVersion: z.literal(1),
    retryOf: z.string().min(1).max(100).optional(),
    basedOn: z
      .object({ characterId: z.string().min(1).max(100), revision: z.number().int().positive() })
      .strict()
      .optional(),
    character: characterSchema,
    views: z.array(view).length(4),
    // 아래 세 값은 이전 측면·사선 구성의 저장본에만 있습니다.
    side: z.enum(['left', 'right', 'unspecified']).nullable().optional(),
    quarterSide: z.enum(['left', 'right', 'unspecified']).nullable().optional(),
    quarterDegrees: z.number().finite().gt(0).lt(90).nullable().optional(),
    garment: text,
    garmentProfile: z.enum(['crop-shorts-v1', 'body-reference-v2']).optional(),
    conditions: z
      .object({
        sameScale: commonCondition,
        sameCameraHeight: commonCondition,
        sameFloor: commonCondition,
        fullBody: commonCondition,
        neutralPose: commonCondition,
        neutralExpression: commonCondition,
        plainLighting: commonCondition,
      })
      .strict(),
    guide: z
      .object({
        imageId: z.string().max(100).nullable(),
        attachToRequest: z.boolean(),
        assembleWithResult: z.boolean(),
        drawing: guideDrawingSchema.optional(),
        generated: z
          .object({ fileId: z.string().min(1).max(100), signature: z.string().max(100000) })
          .strict()
          .optional(),
      })
      .strict(),
  })
  .strict()
  .superRefine((draft, ctx) => {
    if (new Set(draft.views).size !== 4)
      ctx.addIssue({
        code: 'custom',
        message: '정면·좌측면·후면·우측면을 각각 한 번씩 배치하세요.',
      });
  });
export type CharacterProduction = z.infer<typeof characterProductionSchema>;

/** 제작 조건의 화면용 짧은 이름과 요청문·검수 목표에 함께 쓰는 문장입니다. */
export const PRODUCTION_CONDITIONS: Record<
  keyof CharacterProduction['conditions'],
  { label: string; text: string }
> = {
  sameScale: { label: '동일 배율', text: '네 시점 동일 배율' },
  sameCameraHeight: { label: '동일 카메라 높이', text: '네 시점 동일 카메라 높이' },
  sameFloor: { label: '동일 바닥선', text: '네 시점 동일 바닥선' },
  fullBody: { label: '전신 포함', text: '머리부터 발끝까지 전신 포함' },
  neutralPose: {
    label: '중립 직립 자세',
    text: '중립 직립 자세: 고개는 어느 시점에서도 카메라 쪽으로 돌리지 않고 몸통과 같은 방향, 시선은 인물 기준 앞쪽 수평, 양팔은 팔꿈치를 편 채 몸통에서 약 45도 벌려 내림(A포즈), 손바닥은 허벅지 쪽, 손가락은 펴서 모음, 두 발은 골반 너비로 벌리고 발끝은 앞을 향함, 체중은 두 발에 고르게 실음',
  },
  neutralExpression: {
    label: '중립 표정',
    text: '중립 표정: 입을 다물고 입꼬리는 수평, 눈은 평소 크기로 뜸, 눈썹은 힘을 뺀 수평',
  },
  plainLighting: {
    label: '단색 배경·고른 조명',
    text: '흰색 단색 배경과 정면에서 고르게 비추는 조명. 바닥 그림자와 강한 명암 없이 신체 외곽이 배경과 또렷하게 구분되게 함',
  },
};

/** 요청문과 검수 목표가 같은 문장을 쓰도록 고정 제작 규칙을 한 곳에 둡니다. */
export const PRODUCTION_RULES = {
  layout:
    '네 인물은 가로 한 줄에 같은 간격으로 배치. 패널 사이와 인물 주변에 글자·숫자·라벨·화살표·구분선·눈금을 넣지 않음.',
  garmentColor: '기준복 색은 흰 배경·피부와 모두 구분되는 중간 회색.',
  identity: '하나의 체형·얼굴·헤어·부착 구조를 네 시점에 공통 적용하고 회전만 표현.',
} as const;

export const SHORT_VIEW_LABELS = VIEW_LABELS;

export const usesLegacyViews = (draft: Pick<CharacterProduction, 'views'>) =>
  draft.views.some((v) => (LEGACY_CHARACTER_VIEWS as readonly string[]).includes(v));

/** 인물 기준 좌우와 화면에서 보이는 결과를 함께 적어 카메라·인물 회전 해석이 갈리지 않게 합니다. */
export function productionViewLabels(
  draft: Pick<CharacterProduction, 'side' | 'quarterSide' | 'quarterDegrees'>,
): Record<CharacterProduction['views'][number], string> {
  const side =
    draft.side === 'left'
      ? '카메라가 인물의 왼쪽면을 봄. 화면에서 인물의 코끝이 화면 왼쪽을 향함'
      : draft.side === 'right'
        ? '카메라가 인물의 오른쪽면을 봄. 화면에서 인물의 코끝이 화면 오른쪽을 향함'
        : '좌우 미선택';
  const quarter =
    draft.quarterSide === 'left'
      ? '카메라가 인물의 왼쪽 앞에서 봄. 얼굴과 몸 앞면이 화면 왼쪽으로 비스듬히 향함'
      : draft.quarterSide === 'right'
        ? '카메라가 인물의 오른쪽 앞에서 봄. 얼굴과 몸 앞면이 화면 오른쪽으로 비스듬히 향함'
        : '좌우 미선택';
  return {
    front: '정면 0도',
    left: '좌측면 90도 (카메라가 인물의 왼쪽면을 봄. 화면에서 인물의 코끝이 화면 왼쪽을 향함)',
    back: '후면 180도',
    right: '우측면 90도 (카메라가 인물의 오른쪽면을 봄. 화면에서 인물의 코끝이 화면 오른쪽을 향함)',
    side: `측면 90도 (${side})`,
    quarter: `사선 ${draft.quarterDegrees ?? '미선택'}도 (${quarter})`,
  };
}

/** 미정인 사용자 선택은 null·빈 문자열로 유지합니다. 생성 전에 선택 검사를 거칩니다. */
export function newCharacterProduction(
  character: CharacterProduction['character'],
): CharacterProduction {
  return {
    schemaVersion: 1,
    character: structuredClone(character),
    views: [...CHARACTER_VIEWS],
    garment: BODY_REFERENCE_GARMENT.text,
    garmentProfile: BODY_REFERENCE_GARMENT.id,
    conditions: {
      sameScale: { enabled: true, alternative: '' },
      sameCameraHeight: { enabled: true, alternative: '' },
      sameFloor: { enabled: true, alternative: '' },
      fullBody: { enabled: true, alternative: '' },
      neutralPose: { enabled: true, alternative: '' },
      neutralExpression: { enabled: true, alternative: '' },
      plainLighting: { enabled: true, alternative: '' },
    },
    guide: { imageId: null, attachToRequest: false, assembleWithResult: false },
  };
}

/** 실제 파일 목록을 받아 제작문을 조립합니다. 미완성 설정은 미리보기만 반환하고 제출을 막습니다. */
export function compileCharacterProduction(
  input: unknown,
  availableFileIds: ReadonlySet<string>,
  maxCharacters?: number,
) {
  const parsed = characterProductionSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      prompt: '',
      errors: parsed.error.issues.map((i) => i.message),
      warnings: [],
      images: [],
      report: [],
      characters: 0,
      bytes: 0,
      repeatedCharacters: 0,
    };
  const draft = parsed.data;
  const character = structuredClone(draft.character);
  const errors: string[] = [];
  const warnings: string[] = [];
  if (usesLegacyViews(draft))
    errors.push(
      '이전 구성(측면 1개 + 사선)입니다. 시점을 정면·좌측면·후면·우측면 구성으로 바꾸세요.',
    );
  if (!draft.garment.trim()) errors.push('이번 제작의 기준복을 지정하세요.');
  if (
    draft.garmentProfile !== BODY_REFERENCE_GARMENT.id ||
    draft.garment !== BODY_REFERENCE_GARMENT.text
  )
    errors.push(
      '체형 기준 제작에는 지정된 측정복을 적용하세요. 원본 복장 유지·자유 복장 입력·과거 완화복은 제출할 수 없습니다.',
    );
  errors.push(...baselineIssues(character));
  const guide = character.images.find((i) => i.id === draft.guide.imageId);
  if (
    draft.guide.generated &&
    (draft.guide.attachToRequest || draft.guide.assembleWithResult) &&
    guide?.fileId === draft.guide.generated.fileId
  ) {
    const current = draft.guide.drawing ? drawCharacterGuide(character, draft.guide.drawing) : null;
    if (!current?.ok || current.signature !== draft.guide.generated?.signature)
      errors.push('가이드에 사용한 수치가 바뀌었습니다. 다시 작도해 등록하세요.');
  }
  if (
    (draft.guide.attachToRequest || draft.guide.assembleWithResult) &&
    (!guide || !availableFileIds.has(guide.fileId))
  )
    errors.push('선택한 체형 가이드 파일을 찾지 못했습니다.');
  if (!draft.guide.attachToRequest && draft.guide.imageId)
    character.images = character.images.filter((i) => i.id !== draft.guide.imageId);
  if (!character.images.length) errors.push('캐릭터의 모습을 전달할 참조 이미지를 선택하세요.');
  if (guide && draft.guide.attachToRequest && character.images.every((i) => i.id === guide.id))
    errors.push('체형 가이드 외에 캐릭터 참조 이미지가 필요합니다.');
  if (!character.sections.includes('출력')) errors.push('4면도 제작에는 출력 구역이 필요합니다.');
  if (usesLegacyViews(draft) && character.fields.some((f) => f.placement && f.included))
    errors.push(
      '이전 측면·사선 구성에서는 시점별 위치를 쓸 수 없습니다. 정면·좌측면·후면·우측면 구성으로 바꾸세요.',
    );
  // 제작 조건은 한 곳에서만 정합니다. 사용자가 만든 출력 항목은 추가 지시로 남기고 값은 덮어쓰지 않습니다.
  const viewLabels = productionViewLabels(draft);
  const lines = [
    `같은 캐릭터의 4면도 한 장. 화면 왼쪽부터 ${draft.views.map((v) => viewLabels[v]).join(' / ')}.`,
    PRODUCTION_RULES.layout,
    `기준복: ${draft.garment.trim() || '미지정'}`,
    PRODUCTION_RULES.garmentColor,
    PRODUCTION_RULES.identity,
    '체형 기준은 아래 [체형] 구역의 값과 원본 이미지에서 보이는 흉부·허리·골반·대퇴의 상대 크기와 외곽. 원본의 머리 크기를 비교 척도로 삼음. 정면은 이 비례를 그대로 보여 주고 나머지 시점은 같은 신체를 회전시킨 모습. 원본과 다른 표준 모델 체형으로 바꾸지 않음.',
    '체형을 복장에 맞추지 말고 복장이 고정된 신체 외곽을 따르게 함.',
    '원본과 다른 평균 체형으로 축소·평준화하지 않음. 특정 부위에 맞추려고 어깨·흉곽·허리·골반·팔다리를 함께 바꾸지 않음.',
    '원본의 신체 표식은 같은 해부학적 위치에 유지. 보이지 않는 후면·측면을 관찰 사실로 취급하지 않고 명시한 미확정 처리만 따름.',
  ];
  for (const [key, { label, text }] of Object.entries(PRODUCTION_CONDITIONS)) {
    const condition = draft.conditions[key as keyof typeof PRODUCTION_CONDITIONS];
    if (condition.enabled) lines.push(text);
    else {
      warnings.push(`표준 제작 조건 변경: ${label}`);
      if (condition.alternative.trim()) lines.push(condition.alternative.trim());
    }
  }
  const reservedId = '__production';
  if (character.fields.some((f) => f.id === reservedId))
    errors.push('제작 조건과 항목 ID가 중복되었습니다.');
  else
    character.fields.unshift({
      id: reservedId,
      section: '출력',
      label: '4면도 제작',
      scope: '공통',
      unit: '',
      original: { state: 'value', value: lines.join('\n') },
      evidence: [],
      candidates: [],
      acceptedId: null,
      included: true,
      required: true,
      critical: false,
      delivery: 'text',
      rangeMode: 'range',
      chosenValue: null,
      unresolvedAction: '',
      derived: null,
    });
  const result = compileCharacter(character, availableFileIds, maxCharacters);
  const marker = '\n\n[핵심 유지 재확인]\n';
  const repeatStart = result.prompt.indexOf(marker);
  const repeatedCharacters = repeatStart < 0 ? 0 : [...result.prompt.slice(repeatStart)].length;
  return {
    ...result,
    ok: result.ok && errors.length === 0,
    errors: [...errors, ...result.errors],
    warnings: [...warnings, ...(result.warnings ?? [])],
    repeatedCharacters,
  };
}
