import { z } from 'zod';

export const CHARACTER_SECTIONS = [
  '출력',
  '참조',
  '체형',
  '고유 특징',
  '핵심 유지',
  '미확정',
] as const;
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
    images: z.array(
      z.object({ id, fileId: id, role: text, ignore: z.string().max(5000) }).strict(),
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
      return `미확정: ${v.reason}`;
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
      if (f.required) errors.push(`${f.label}: 필수 값 미확정`);
      if (v.state === 'unknown' && !f.unresolvedAction.trim())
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
        : `${renderValue(v)}${f.unit ? ` ${f.unit}` : ''}${f.delivery === 'both' ? ` (${refs.join(', ')})` : ''}`;
    const line = `${f.label} [${f.scope}]: ${body}${source !== '원본' ? ` (${source})` : ''}${v.state === 'unknown' && f.unresolvedAction ? `; ${f.unresolvedAction}` : ''}`;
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
