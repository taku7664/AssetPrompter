import { z } from 'zod';
import { characterSchema, compileCharacter } from './character.ts';
import { drawCharacterGuide, guideDrawingSchema } from './character-guide.ts';
import { MEASUREMENT_GARMENT } from './character-garment.ts';

export const CHARACTER_VIEWS = ['front', 'back', 'side', 'quarter'] as const;
const view = z.enum(CHARACTER_VIEWS);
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
    side: z.enum(['left', 'right', 'unspecified']).nullable(),
    quarterSide: z.enum(['left', 'right', 'unspecified']).nullable(),
    quarterDegrees: z.number().finite().gt(0).lt(90).nullable(),
    garment: text,
    garmentProfile: z.literal('crop-shorts-v1').optional(),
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
      ctx.addIssue({ code: 'custom', message: '정면·후면·측면·사선을 각각 한 번씩 배치하세요.' });
  });
export type CharacterProduction = z.infer<typeof characterProductionSchema>;

const conditionLabels: Record<keyof CharacterProduction['conditions'], string> = {
  sameScale: '네 시점 동일 배율',
  sameCameraHeight: '네 시점 동일 카메라 높이',
  sameFloor: '네 시점 동일 바닥선',
  fullBody: '머리부터 발끝까지 전신 포함',
  neutralPose: '중립 직립 자세, 팔과 몸통 사이 간격 확보',
  neutralExpression: '중립 표정',
  plainLighting: '밝은 단색 배경과 고른 조명',
};

/** 미정인 사용자 선택은 null·빈 문자열로 유지합니다. 생성 전에 선택 검사를 거칩니다. */
export function newCharacterProduction(
  character: CharacterProduction['character'],
): CharacterProduction {
  return {
    schemaVersion: 1,
    character: structuredClone(character),
    views: [...CHARACTER_VIEWS],
    side: 'unspecified',
    quarterSide: 'unspecified',
    quarterDegrees: 45,
    garment: '',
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
  if (!draft.side) errors.push('측면 방향을 선택하세요.');
  if (!draft.quarterSide || draft.quarterDegrees === null)
    errors.push('사선 방향과 각도를 선택하세요.');
  if (!draft.garment.trim()) errors.push('이번 제작의 기준복을 지정하세요.');
  if (draft.garmentProfile) {
    if (draft.garment !== MEASUREMENT_GARMENT.text)
      errors.push(
        '선택한 기준복 규칙과 문구가 다릅니다. 규칙을 다시 넣거나 직접 지정으로 전환하세요.',
      );
    warnings.push(MEASUREMENT_GARMENT.limitation);
  }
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
  // 제작 조건은 한 곳에서만 정합니다. 사용자가 만든 출력 항목은 추가 지시로 남기고 값은 덮어쓰지 않습니다.
  const side =
    draft.side === 'left'
      ? '인물의 왼쪽면'
      : draft.side === 'right'
        ? '인물의 오른쪽면'
        : '좌우 지정 없음';
  const quarter =
    draft.quarterSide === 'left'
      ? '인물의 왼쪽 앞'
      : draft.quarterSide === 'right'
        ? '인물의 오른쪽 앞'
        : '좌우 지정 없음';
  const viewLabels = {
    front: '정면 0도',
    back: '후면 180도',
    side: `측면 90도 (${side})`,
    quarter: `사선 ${draft.quarterDegrees ?? '미선택'}도 (${quarter})`,
  };
  const lines = [
    `같은 캐릭터의 4면도 한 장. 왼쪽부터 ${draft.views.map((v) => viewLabels[v]).join(' / ')}.`,
    `기준복: ${draft.garment.trim() || '미지정'}`,
    '하나의 체형·얼굴·헤어·부착 구조를 네 시점에 공통 적용하고 회전만 표현.',
  ];
  for (const [key, label] of Object.entries(conditionLabels)) {
    const condition = draft.conditions[key as keyof typeof conditionLabels];
    if (condition.enabled) lines.push(label);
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
