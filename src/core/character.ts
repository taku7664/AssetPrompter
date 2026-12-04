import { z } from 'zod';
import {
  PLACEMENT_VIEW_RULE,
  PLACEMENT_VIEWS,
  placementByView,
  placementIssue,
  placementLine,
  placementSchema,
} from './placement.ts';

export const CHARACTER_SECTIONS = [
  '출력',
  '참조',
  '체형',
  '고유 특징',
  '핵심 유지',
  '미확정',
] as const;
/** 측정·판독에 쓰는 시점입니다. side·quarter는 이전 저장본을 읽기 위해서만 남깁니다. */
export const MEASUREMENT_VIEWS = ['front', 'left', 'back', 'right', 'side', 'quarter'] as const;
export const CURRENT_VIEWS = ['front', 'left', 'back', 'right'] as const;
/** 원본 이미지가 인물을 보여 주는 방향입니다. 사선은 가장 가까운 한 시점의 대조 근거로만 씁니다. */
export const ORIGINAL_DIRECTIONS = [
  '정면',
  '앞쪽 사선',
  '좌측면',
  '우측면',
  '뒤쪽 사선',
  '후면',
] as const;
export type OriginalDirection = (typeof ORIGINAL_DIRECTIONS)[number];
/** 원본의 방향마다 결과 시트에서 원본과 직접 대조할 수 있는 시점입니다. */
export const DIRECTION_VIEWS: Record<OriginalDirection, readonly string[]> = {
  정면: ['front'],
  '앞쪽 사선': ['front'],
  좌측면: ['left', 'side'],
  우측면: ['right', 'side'],
  '뒤쪽 사선': ['back'],
  후면: ['back'],
};
export const VIEW_LABELS: Record<(typeof MEASUREMENT_VIEWS)[number], string> = {
  front: '정면',
  left: '좌측면',
  back: '후면',
  right: '우측면',
  side: '측면(이전 구성)',
  quarter: '사선(이전 구성)',
};
export const BODY_PART_LABELS = {
  chest: '가슴',
  waist: '허리',
  hips: '골반·둔부',
  thighs: '허벅지',
  shoulders: '어깨',
  arms: '팔',
  calves: '종아리',
} as const;
const id = z.string().trim().min(1).max(100);
const text = z.string().trim().min(1).max(5000);
const scalar = z.union([text, z.number().finite(), z.boolean()]);
const value = z.discriminatedUnion('state', [
  z.object({ state: z.literal('value'), value: scalar }).strict(),
  z
    .object({ state: z.literal('range'), min: z.number().finite(), max: z.number().finite() })
    .strict(),
  z.object({ state: z.literal('absent') }).strict(),
  z.object({ state: z.literal('unknown'), reason: text }).strict(),
  z.object({ state: z.literal('empty') }).strict(),
]);
const reference = z.object({ imageId: id, region: text }).strict();
const candidate = z
  .object({
    id,
    kind: z.enum(['inferred', 'designed', 'specified']),
    value,
    reason: text,
    evidence: z.array(reference),
    source: z
      .object({
        raw: z.string().max(100000),
        request: z.string().max(30000),
        service: z.string().max(300),
        recordedAt: z.string(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const characterFieldSchema = z
  .object({
    id,
    section: z.enum(CHARACTER_SECTIONS),
    bodyAspect: z
      .enum([
        'headCount',
        'silhouette',
        'profile',
        'chestProjection',
        'waistContour',
        'backContour',
        'limbProportion',
      ])
      .optional(),
    label: text,
    scope: text,
    unit: z.string().max(100),
    original: value,
    evidence: z.array(reference),
    candidates: z.array(candidate),
    acceptedId: id.nullable(),
    included: z.boolean(),
    required: z.boolean(),
    critical: z.boolean(),
    delivery: z.enum(['text', 'image', 'both']),
    rangeMode: z.enum(['range', 'midpoint', 'chosen']),
    chosenValue: z.number().finite().nullable(),
    unresolvedAction: z.string().max(5000),
    derived: z.object({ numeratorId: id, denominatorId: id }).strict().nullable(),
    naturalCompletion: z.boolean().optional(),
    /** 인물 자신의 몸 기준 위치입니다. 없으면 좌우를 따로 적지 않은 항목입니다. */
    placement: placementSchema.optional(),
    measurementRule: z
      .object({
        mode: z.enum([
          'headCount',
          'widthToHeight',
          'verticalPosition',
          'widthRatio',
          'shoulderSlope',
          'profileOffset',
        ]),
        views: z
          .array(z.enum(MEASUREMENT_VIEWS))
          .min(1)
          .max(4)
          .refine((views) => new Set(views).size === views.length, '측정 시점이 중복되었습니다.'),
        tolerance: z.number().finite().min(0),
        maxPanelSpread: z.number().finite().min(0),
        context: text,
      })
      .strict()
      .optional(),
  })
  .strict();

/** 원본 관찰과 제작용 후보를 분리합니다. 기존 태그 작업을 자동 변환하지 않습니다. */
export const characterSchema = z
  .object({
    schemaVersion: z.literal(1),
    id,
    name: text,
    sections: z.array(z.enum(CHARACTER_SECTIONS)),
    fields: z.array(characterFieldSchema),
    bodyAdjustments: z
      .array(
        z
          .object({
            part: z.enum(['chest', 'waist', 'hips', 'thighs', 'shoulders', 'arms', 'calves']),
            weight: z.number().finite().positive(),
          })
          .strict(),
      )
      .max(7)
      .optional(),
    extractionHistory: z
      .array(
        z
          .object({
            request: z.string().max(30000),
            raw: z.string().max(100000),
            reviewedAt: z.string(),
            imageIds: z.array(id),
          })
          .strict(),
      )
      .optional(),
    images: z.array(
      z
        .object({
          id,
          fileId: id,
          role: text,
          ignore: z.string().max(5000),
          /** 이 원본이 인물을 보여 주는 방향입니다. 없으면 방향을 적지 않은 이전 방식으로 검수합니다. */
          direction: z.enum(ORIGINAL_DIRECTIONS).optional(),
        })
        .strict(),
    ),
    options: z
      .object({
        omitEmptySections: z.boolean(),
        omitEmptyFields: z.boolean(),
        omitDerivedRatios: z.boolean(),
        repeatCritical: z.boolean(),
        proposeEstimates: z.boolean(),
        includeAcceptedEstimates: z.boolean(),
      })
      .strict(),
  })
  .strict()
  .superRefine((doc, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    for (const ids of [doc.fields.map((f) => f.id), doc.images.map((i) => i.id), doc.sections]) {
      if (new Set(ids).size !== ids.length) issue('식별자 또는 구역이 중복되었습니다.');
    }
    if (
      new Set((doc.bodyAdjustments ?? []).map((a) => a.part)).size !==
      (doc.bodyAdjustments ?? []).length
    )
      issue('같은 체형 부위의 조절값이 중복되었습니다.');
    for (const f of doc.fields) {
      if (new Set(f.candidates.map((c) => c.id)).size !== f.candidates.length)
        issue(`${f.label}: 후보 ID 중복`);
      if (f.acceptedId && !f.candidates.some((c) => c.id === f.acceptedId))
        issue(`${f.label}: 채택 후보 없음`);
      for (const v of [f.original, ...f.candidates.map((c) => c.value)]) {
        if (v.state === 'range' && v.min > v.max) issue(`${f.label}: 범위 순서 오류`);
      }
      for (const c of f.candidates) {
        if (!['value', 'range', 'absent'].includes(c.value.state))
          issue(`${f.label}: 후보 값 미완성`);
        if (c.kind === 'inferred' && c.evidence.length === 0) issue(`${f.label}: 추정 근거 없음`);
      }
      if (
        f.derived &&
        [f.derived.numeratorId, f.derived.denominatorId].some(
          (x) => x === f.id || !doc.fields.some((other) => other.id === x),
        )
      ) {
        issue(`${f.label}: 계산에 사용할 항목 오류`);
      }
    }
  });
export type CharacterDocument = z.infer<typeof characterSchema>;
/** 2026-10-27에 사용자가 고른 초기값입니다. 저장된 작업에는 소급 적용하지 않습니다. */
export const CHARACTER_OUTPUT_DEFAULTS = Object.freeze({
  omitEmptySections: true,
  omitEmptyFields: true,
  omitDerivedRatios: true,
  repeatCritical: false,
  proposeEstimates: true,
  includeAcceptedEstimates: true,
});
export type CharacterField = CharacterDocument['fields'][number];
type Value = z.infer<typeof value>;
export type CharacterReport = {
  id: string;
  status: 'included' | 'excluded' | 'repeated';
  reason: string;
};

function renderValue(v: Value): string {
  switch (v.state) {
    case 'value':
      return String(v.value);
    case 'range':
      return `${v.min}~${v.max}`;
    case 'absent':
      return '없음';
    case 'unknown':
      // 확인할 수 없는 이유는 사람이 읽는 기록입니다. 생성 모델이 그리라는 지시로 읽지 않도록 요청문에는 싣지 않습니다.
      return UNKNOWN_PROMPT;
    case 'empty':
      return '미입력';
  }
}

/** 입력을 바꾸지 않고 미리보기와 내보내기 허용 여부를 반환합니다. 파일 목록은 호출자가 확인해 전달합니다. */
export function compileCharacter(
  input: unknown,
  availableFileIds: ReadonlySet<string>,
  maxCharacters?: number,
  sceneReference?: { number: number } | { originalNumbers: Record<string, number> },
) {
  const parsed = characterSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      prompt: '',
      errors: parsed.error.issues.map((i) => i.message),
      report: [] as CharacterReport[],
      conditions: [] as { id: string; text: string; required: boolean }[],
      images: [],
      characters: 0,
      bytes: 0,
    };
  const doc = parsed.data;
  const errors: string[] = [];
  const warnings: string[] = [];
  const report: CharacterReport[] = [];
  const originalNumbers =
    sceneReference && 'originalNumbers' in sceneReference
      ? sceneReference.originalNumbers
      : undefined;
  const allImages = doc.images.map((i, index) => ({
    ...i,
    number: originalNumbers ? originalNumbers[i.id] : index + 1,
  }));
  const images = originalNumbers
    ? allImages.filter((i) => Object.hasOwn(originalNumbers, i.id))
    : allImages;
  if (originalNumbers) {
    if (Object.keys(originalNumbers).some((id) => !doc.images.some((i) => i.id === id)))
      errors.push('원본 첨부 번호에 알 수 없는 이미지가 있습니다.');
    for (const image of images) {
      if (!Number.isInteger(image.number) || image.number < 1)
        errors.push(`${image.role}: 원본 첨부 번호가 없거나 올바르지 않습니다.`);
      if (
        images.some(
          (other) =>
            other.id !== image.id && other.number === image.number && other.fileId !== image.fileId,
        )
      )
        errors.push(`${image.role}: 서로 다른 원본이 같은 첨부 번호를 사용합니다.`);
    }
  }
  const imageMap = new Map(allImages.map((i) => [i.id, i]));
  for (const i of sceneReference && !originalNumbers ? [] : images)
    if (!availableFileIds.has(i.fileId)) errors.push(`${i.role}: 이미지 파일 없음`);
  const resolved = new Map<
    string,
    { field: CharacterField; value: Value; line: string; source: string }
  >();
  for (const f of doc.fields) {
    if (sceneReference && (f.section === '출력' || f.section === '참조')) {
      report.push({
        id: f.id,
        status: 'excluded',
        reason: '최종 장면에서 제작용 출력·참조 설명 제외',
      });
      continue;
    }
    if (!f.included || !doc.sections.includes(f.section)) {
      report.push({ id: f.id, status: 'excluded', reason: '직접 제외' });
      if (f.required) errors.push(`${f.label}: 필수 항목 제외`);
      continue;
    }
    const chosen = f.candidates.find((c) => c.id === f.acceptedId);
    const estimateExcluded = chosen?.kind === 'inferred' && !doc.options.includeAcceptedEstimates;
    let v = chosen && !estimateExcluded ? chosen.value : f.original;
    const source =
      chosen && !estimateExcluded
        ? { inferred: '채택한 추정', designed: '채택한 새 설정', specified: '사용자 지정' }[
            chosen.kind
          ]
        : '원본';
    if (estimateExcluded)
      report.push({ id: `${f.id}:estimate`, status: 'excluded', reason: '채택한 추정값 제출 끔' });
    if (v.state === 'empty' || v.state === 'unknown') {
      if (f.required && !(v.state === 'unknown' && f.naturalCompletion))
        errors.push(`${f.label}: 필수 값 미확정`);
      if (v.state === 'unknown' && !f.naturalCompletion && !f.unresolvedAction.trim())
        errors.push(`${f.label}: 미확정 처리 선택 필요`);
    }
    if (v.state === 'empty' && doc.options.omitEmptyFields) {
      report.push({ id: f.id, status: 'excluded', reason: '미입력 생략' });
      continue;
    }
    if (v.state === 'range' && f.rangeMode !== 'range') {
      const n = f.rangeMode === 'midpoint' ? (v.min + v.max) / 2 : f.chosenValue;
      if (n === null || n < v.min || n > v.max) errors.push(`${f.label}: 범위 안의 값 선택 필요`);
      else v = { state: 'value', value: n };
    }
    const evidence = chosen && !estimateExcluded ? chosen.evidence : f.evidence;
    const refs = evidence.map((e) => {
      const img = imageMap.get(e.imageId);
      if (!img) errors.push(`${f.label}: 참조 이미지 연결 없음`);
      if (originalNumbers && !Object.hasOwn(originalNumbers, e.imageId)) {
        if (f.delivery !== 'text')
          errors.push(
            `${f.label}: 이미지로 전달할 근거가 첨부에서 제외됐습니다. 원본을 포함하거나 전달 방식을 조정하세요.`,
          );
        return '첨부하지 않은 근거';
      }
      return img
        ? sceneReference && 'number' in sceneReference
          ? `이미지 ${sceneReference.number}의 검수된 ${f.label}`
          : `이미지 ${img.number} ${e.region}`
        : '참조 누락';
    });
    if (f.delivery !== 'text' && !evidence.length) errors.push(`${f.label}: 이미지 전달 근거 없음`);
    if (
      f.delivery === 'image' &&
      (source !== '원본' || v.state === 'unknown' || v.state === 'empty')
    )
      errors.push(
        `${f.label}: 미확정 내용이나 제작용 값은 이미지에 있다고 간주할 수 없습니다. 텍스트 전달을 선택하세요.`,
      );
    const body =
      f.delivery === 'image'
        ? refs.join(', ')
        : `${renderValue(v)}${f.unit ? ` ${f.unit}` : ''}${f.measurementRule ? `; 측정 기준: ${f.measurementRule.context}; 적용 시점: ${f.measurementRule.views.map((view) => VIEW_LABELS[view] ?? view).join(', ')}` : ''}${f.delivery === 'both' ? ` (${refs.join(', ')})` : ''}`;
    // 한 장면에는 한 줄만, 네 시점 제작에는 시점마다 화면에서 놓이는 쪽을 풀어 적습니다.
    let placed = '';
    if (f.placement) {
      const placement = f.placement;
      const issue = placementIssue(placement);
      if (issue) errors.push(`${f.label}: ${issue}`);
      else if (v.state === 'absent' || v.state === 'empty')
        errors.push(`${f.label}: 없음·미입력 항목에는 위치를 지정할 수 없습니다.`);
      else if (sceneReference) placed = `; 위치: ${placementLine(placement)}`;
      else {
        const byView = placementByView(placement);
        placed = [
          '',
          `  위치: ${placementLine(placement)}`,
          ...PLACEMENT_VIEWS.map((view) => `  ${VIEW_LABELS[view]}: ${byView[view]}`),
        ].join('\n');
      }
    }
    const line = `${f.label} [${f.scope}]: ${body}${source !== '원본' ? ` (${source})` : ''}${v.state === 'unknown' ? (f.naturalCompletion ? `; ${sceneReference ? '이 항목은 생성으로 보완한 설정. 채택한 기준 이미지에 검수된 형태를 그대로 유지하고 새로 설계하지 않음' : NATURAL_COMPLETION_PROMPT}` : f.unresolvedAction ? `; ${unresolvedPrompt(f.unresolvedAction)}` : '') : ''}${placed}`;
    resolved.set(f.id, { field: f, value: v, line, source });
  }
  const conditionValues = new Map<string, string>();
  for (const entry of resolved.values()) {
    const key = JSON.stringify([
      entry.field.label.normalize('NFKC').trim(),
      entry.field.scope.normalize('NFKC').trim(),
    ]);
    const val = JSON.stringify([entry.value, entry.field.unit]);
    const previous = conditionValues.get(key);
    if (previous !== undefined && previous !== val)
      errors.push(`${entry.field.label}: 같은 적용 범위에 다른 값이 있습니다.`);
    conditionValues.set(key, val);
  }
  // 비율 생략은 실제 출력할 단일 수치끼리만 허용합니다. 범위의 관계는 추측하지 않습니다.
  for (const [key, entry] of [...resolved]) {
    const { field: f, value: v } = entry;
    if (
      !doc.options.omitDerivedRatios ||
      !f.derived ||
      f.required ||
      f.critical ||
      f.acceptedId ||
      f.delivery !== 'text'
    )
      continue;
    const a = resolved.get(f.derived.numeratorId),
      b = resolved.get(f.derived.denominatorId);
    if (
      !a ||
      !b ||
      a.field.derived ||
      b.field.derived ||
      a.field.delivery === 'image' ||
      b.field.delivery === 'image'
    )
      continue;
    if (
      a.field.unit !== b.field.unit ||
      a.field.scope !== b.field.scope ||
      f.scope !== a.field.scope
    )
      continue;
    if (
      v.state !== 'value' ||
      typeof v.value !== 'number' ||
      a.value.state !== 'value' ||
      b.value.state !== 'value' ||
      typeof a.value.value !== 'number' ||
      typeof b.value.value !== 'number' ||
      b.value.value === 0
    )
      continue;
    if (Math.abs(v.value - a.value.value / b.value.value) > 1e-10) continue;
    resolved.delete(key);
    report.push({ id: key, status: 'excluded', reason: '중복 계산값 생략' });
  }
  const blocks: string[] = [];
  const adjustment = bodyAdjustmentText(doc, !!sceneReference);
  if (adjustment) {
    if (!doc.sections.includes('체형'))
      errors.push('체형 조절값이 있으므로 체형 구역을 포함하세요.');
    blocks.push(
      sceneReference
        ? `[채택 기준에 반영된 체형 조절]\n${adjustment}\n위 값은 기준 제작 당시 변경 기록. 현재 첨부한 채택 기준에는 이미 반영되어 있으므로 크기 조절을 다시 적용하지 말고 그 형태를 그대로 유지.`
        : `[사용자 체형 조절 — 원본 대비 변경 우선]\n${adjustment}`,
    );
    for (const a of doc.bodyAdjustments ?? [])
      report.push({
        id: `adjustment:${a.part}`,
        status: 'included',
        reason: '사용자 지정 체형 조절',
      });
  }
  // 출처 표시와 구역 이름을 생성 모델이 임의로 해석하지 않도록 실제로 나가는 것만 설명합니다.
  const legend: string[] = [];
  if ([...resolved.values()].some((e) => e.source !== '원본'))
    legend.push(
      "괄호 안의 '채택한 추정'·'채택한 새 설정'·'사용자 지정'은 값의 출처 표시. 원본 값과 같은 강도로 따름.",
    );
  const shown = (section: (typeof CHARACTER_SECTIONS)[number]) =>
    doc.sections.includes(section) &&
    [...resolved.values()].some((e) => e.field.section === section);
  if (shown('핵심 유지')) legend.push('[핵심 유지]는 네 시점 모두에서 바뀌면 안 되는 조건.');
  if (shown('미확정'))
    legend.push(
      '[미확정]은 원본에서 확인되지 않은 항목. 각 줄에 적힌 처리 방법만 따르고 그 밖의 형태를 새로 정하지 않음.',
    );
  if (!sceneReference && [...resolved.values()].some((e) => e.field.placement))
    legend.push(`'위치'와 그 아래 시점별 줄: ${PLACEMENT_VIEW_RULE}`);
  if (legend.length) blocks.push(`[표시 안내]\n${legend.join('\n')}`);
  for (const section of CHARACTER_SECTIONS) {
    if (sceneReference && (section === '출력' || section === '참조')) continue;
    if (!doc.sections.includes(section)) continue;
    const lines = [...resolved.values()]
      .filter((e) => e.field.section === section)
      .map((e) => {
        report.push({ id: e.field.id, status: 'included', reason: e.source });
        return e.line;
      });
    if (section === '참조')
      lines.unshift(
        ...images.map(
          (i) => `이미지 ${i.number}: ${i.role}${i.ignore ? `; 제외: ${i.ignore}` : ''}`,
        ),
      );
    if (!lines.length && doc.options.omitEmptySections)
      report.push({ id: `section:${section}`, status: 'excluded', reason: '빈 구역 생략' });
    else blocks.push(`[${section}]\n${lines.length ? lines.join('\n') : '출력할 항목 없음'}`);
  }
  if (!sceneReference && images.length && !doc.sections.includes('참조'))
    errors.push('첨부 이미지의 역할을 전달할 참조 구역이 제외되었습니다.');
  if (doc.options.repeatCritical) {
    const critical = [...resolved.values()].filter((e) => e.field.critical);
    if (critical.length) {
      blocks.push(`[핵심 유지 재확인]\n${critical.map((e) => e.line).join('\n')}`);
      report.push(
        ...critical.map((e) => ({
          id: e.field.id,
          status: 'repeated' as const,
          reason: '핵심 유지 재확인',
        })),
      );
    } else warnings.push('반복할 핵심 조건이 없습니다.');
  }
  const prompt = blocks.join('\n\n');
  const characters = [...prompt].length;
  if (maxCharacters !== undefined && (!Number.isInteger(maxCharacters) || maxCharacters < 1))
    errors.push('분량 기준은 양의 정수여야 합니다.');
  else if (maxCharacters !== undefined && characters > maxCharacters)
    errors.push('분량 초과: 조건을 선택해 줄이거나 작업을 나누세요.');
  return {
    ok: errors.length === 0,
    prompt,
    errors,
    warnings,
    report,
    conditions: [...resolved.values()].map((entry) => ({
      id: entry.field.id,
      text: entry.line,
      required: entry.field.required,
    })),
    images,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}

/** 요청문에 싣는 미확정 표시입니다. 확인할 수 없는 이유는 저장본과 검수 목표에만 남깁니다. */
export const UNKNOWN_PROMPT = '원본에서 확인되지 않음';

/** 보완을 맡기지 않은 미확정 항목의 기본 처리 지시입니다. 생성 모델이 따를 수 있는 문장만 적습니다. */
export const DEFAULT_UNRESOLVED_ACTION =
  '보이는 범위만 원본을 따름. 확인되지 않은 부분에 새 특징을 만들거나 형태를 과장하지 않음';

/** 이전 판독 적용이 처리 방침 칸에 넣던 사람용 메모입니다. */
const LEGACY_UNRESOLVED_MEMO =
  '원본에서 확인되지 않음. 새 관찰 사실로 취급하지 말고 기준 채택 전 보완할 것';

/** 저장본의 처리 방침은 바꾸지 않고, 이전 기본 메모만 요청문에서 생성용 지시로 바꿔 싣습니다. */
export function unresolvedPrompt(action: string) {
  return action.trim() === LEGACY_UNRESOLVED_MEMO ? DEFAULT_UNRESOLVED_ACTION : action;
}

/** 생성 모델에 보내는 보완 지시입니다. 사람의 검수 지시는 넣지 않습니다. */
export const NATURAL_COMPLETION_PROMPT =
  '이 항목의 보이지 않는 범위만 주변 형태와 연결 구조에 맞춰 완성. 보이는 부분과 경계가 끊기거나 새 장식·표식이 생기지 않게 이어 그림. 보이는 원본 특징은 변경하지 않음. 네 시점에서 같은 구조·표식을 공유';

/**
 * 조절값을 생성 모델이 구분할 수 있는 세 단계 강도로 바꿉니다.
 * 1.0에서 멀어지는 정도(크게는 값, 작게는 역수)로 나누며 치수 배율로 쓰지 않습니다.
 */
export function adjustmentStrength(weight: number) {
  const ratio = weight >= 1 ? weight : 1 / weight;
  if (ratio <= 1.15)
    return {
      label: '약함',
      description:
        '원본과 나란히 놓았을 때 외곽 차이를 알아볼 수 있는 정도. 전신 실루엣의 인상은 원본과 같게 유지',
    };
  if (ratio <= 1.5)
    return {
      label: '중간',
      description:
        '원본과 나란히 놓지 않아도 바뀌었다고 바로 알아볼 수 있는 정도. 주변 부위와의 비례 인상이 달라짐',
    };
  return {
    label: '강함',
    description: '전신 실루엣에서 이 부위의 차이가 가장 먼저 눈에 띄는 정도',
  };
}

/** 크기 조절 요청을 출력합니다. 수치는 모델 내부 가중치나 정확한 치수 배율이 아닙니다. */
export function bodyAdjustmentText(document: CharacterDocument, alreadyApplied = false): string {
  const values = document.bodyAdjustments ?? [];
  if (!values.length) return '';
  const lines = values.map((a) => {
    const label = BODY_PART_LABELS[a.part];
    const direction =
      a.weight === 1 ? '원본 크기 유지' : a.weight < 1 ? '원본보다 작게' : '원본보다 크게';
    const summary = `${label}: ${a.weight} — ${direction}`;
    if (alreadyApplied || a.weight === 1) return summary;
    const strength = adjustmentStrength(a.weight);
    return a.weight > 1
      ? `${summary}. 변화 강도: ${strength.label} — ${strength.description}. 원본에서 보이는 ${label}의 외곽을 최소 기준으로 삼고 그보다 커지게 표현. 원본에서 이미 큰 부위도 평균적인 크기로 줄이지 않음.`
      : `${summary}. 변화 강도: ${strength.label} — ${strength.description}. 원본에서 보이는 ${label}의 외곽을 최대 기준으로 삼고 그보다 작아지게 표현. 원본에서 이미 작은 부위도 평균적인 크기로 키우지 않음.`;
  });
  return (
    lines.join('\n') +
    (alreadyApplied
      ? ''
      : '\n1.0은 원본 기준. 값은 정확한 치수 배율이나 모델 내부 가중치가 아니며, 변화 정도는 각 줄의 변화 강도를 따름. 조절한 부위가 보이는 각 시점에서 같은 신체의 변화가 일관되게 드러나야 함. 지정하지 않은 부위·얼굴·헤어·표식은 유지. 아래 원본 관찰 조건과 충돌하면 지정한 부위의 조절 목표를 우선.')
  );
}
