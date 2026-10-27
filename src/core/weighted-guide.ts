import { z } from 'zod';

const id = z.string().trim().min(1).max(100);
/** 세 가이드만 취급합니다. 편집 원문의 공백과 줄바꿈은 저장할 때 바꾸지 않습니다. */
export const weightedGuideSchema = z
  .object({
    schemaVersion: z.literal(1),
    basedOn: z.object({ guideId: id, revision: z.number().int().positive() }).strict().optional(),
    id,
    name: z.string().trim().min(1).max(500),
    kind: z.enum(['pose_composition', 'style', 'expression']),
    text: z.string().max(100000),
    target: z.string().max(5000),
    supplement: z.string().max(20000),
    references: z
      .array(
        z
          .object({
            id,
            fileId: id,
            region: z.string().max(5000),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
export type WeightedGuide = z.infer<typeof weightedGuideSchema>;

export type WeightScope = {
  kind: 'strengthen' | 'weaken' | 'numeric';
  value?: number;
  /** JavaScript 문자열의 UTF-16 인덱스입니다. 화면에서는 줄·열 위치로 바꿔 표시합니다. */
  start: number;
  contentStart: number;
  contentEnd: number;
  end: number;
};
export type WeightDiagnostic = { offset: number; message: string };

/** 원문을 바꾸지 않고 명시한 범위와 닫지 않은 구간을 검사합니다. 생성 효과는 계산하지 않습니다. */
export function inspectWeights(text: string) {
  const scopes: WeightScope[] = [];
  const errors: WeightDiagnostic[] = [];
  const warnings: WeightDiagnostic[] = [];
  const opened: Omit<WeightScope, 'contentEnd' | 'end'>[] = [];
  const close = (index: number, at: number, end: number) => {
    const [scope] = opened.splice(index, 1);
    if (!text.slice(scope.contentStart, at).trim())
      errors.push({ offset: scope.start, message: '가중치를 적용할 내용이 비어 있습니다.' });
    scopes.push({ ...scope, contentEnd: at, end });
  };
  for (let i = 0; i < text.length;) {
    const numeric = text.slice(i).match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)::/);
    if (numeric && (i === 0 || /[\s,{}[\]:]/.test(text[i - 1]))) {
      const value = Number(numeric[0].slice(0, -2));
      if (!Number.isFinite(value)) {
        errors.push({ offset: i, message: '가중치는 유한한 수로 적으세요.' });
      } else if (opened.some((s) => s.kind === 'numeric')) {
        errors.push({
          offset: i,
          message: '수치 구간을 ::로 닫은 뒤 다음 수치 구간을 시작하세요.',
        });
      } else {
        opened.push({ kind: 'numeric', value, start: i, contentStart: i + numeric[0].length });
        if (value <= 0)
          warnings.push({
            offset: i,
            message: '0 또는 음수 가중치입니다. 삭제나 금지 조건으로 자동 변환하지 않습니다.',
          });
      }
      i += numeric[0].length;
      continue;
    }
    if (text.startsWith('::', i)) {
      if (!opened.length)
        errors.push({
          offset: i,
          message: '닫을 가중치 구간이 없습니다. 수치와 구간 시작을 확인하세요.',
        });
      while (opened.length) close(opened.length - 1, i, i + 2);
      i += 2;
      continue;
    }
    const ch = text[i];
    if (ch === '{' || ch === '[') {
      opened.push({ kind: ch === '{' ? 'strengthen' : 'weaken', start: i, contentStart: i + 1 });
    } else if (ch === '}' || ch === ']') {
      const kind = ch === '}' ? 'strengthen' : 'weaken';
      const index = opened.findLastIndex((s) => s.kind === kind);
      if (index < 0) errors.push({ offset: i, message: '대응하는 여는 괄호가 없습니다.' });
      else close(index, i, i + 1);
    }
    i++;
  }
  for (const scope of opened)
    errors.push({
      offset: scope.start,
      message: '가중치 구간이 닫히지 않았습니다. 괄호 또는 ::로 닫으세요.',
    });
  scopes.sort((a, b) => a.start - b.start);
  return { text, scopes, errors, warnings };
}

/** 저장 가능한 초안과 제출 가능한 가이드를 구분합니다. 자료는 작성 근거이며 자동 첨부하지 않습니다. */
export function inspectWeightedGuide(input: unknown, availableFiles: ReadonlySet<string>) {
  const parsed = weightedGuideSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, errors: parsed.error.issues.map((e) => e.message), analysis: null };
  const guide = parsed.data;
  const analysis = inspectWeights(guide.text);
  const errors = analysis.errors.map((e) => `${e.offset + 1}번째 위치: ${e.message}`);
  if (!guide.text.trim()) errors.push('가이드 내용을 적으세요.');
  if (!guide.target.trim()) errors.push('적용 대상을 적으세요.');
  if (new Set(guide.references.map((r) => r.id)).size !== guide.references.length)
    errors.push('근거 자료 ID가 중복됐습니다.');
  for (const ref of guide.references) {
    if (!availableFiles.has(ref.fileId)) errors.push(`근거 파일을 찾지 못했습니다: ${ref.id}`);
    if (!ref.region.trim()) errors.push(`참고한 영역을 적으세요: ${ref.id}`);
  }
  return { ok: errors.length === 0, errors, analysis };
}

export const weightMeaning =
  '가중치 문법: {내용}은 강조, [내용]은 약화이며 중첩할 수 있습니다. 수치::내용::은 해당 구간의 가중치 표기입니다. 약화는 제외가 아니며, 0·음수도 삭제 명령으로 치환하지 마세요. 이 수치가 GPT에서 같은 강도로 작동한다고 보장하지 않습니다.';

/** 가이드 원문과 짧은 문법 설명을 출력하며 근거 이미지를 자동 첨부하지 않습니다. */
export function compileWeightedGuide(
  input: unknown,
  availableFiles: ReadonlySet<string>,
  maxCharacters?: number,
) {
  const checked = inspectWeightedGuide(input, availableFiles);
  const parsed = weightedGuideSchema.safeParse(input);
  if (!parsed.success) return { ...checked, prompt: '', characters: 0, bytes: 0 };
  const guide = parsed.data;
  const labels = { pose_composition: '포즈·구도', style: '스타일', expression: '표정' };
  const prompt = `${weightMeaning}\n[${labels[guide.kind]} 가이드 / 적용 대상: ${guide.target}]\n${guide.text}${guide.supplement.trim() ? `\n[관계·범위 보완]\n${guide.supplement}` : ''}`;
  const errors = [...checked.errors];
  const characters = [...prompt].length;
  if (maxCharacters !== undefined) {
    if (!Number.isInteger(maxCharacters) || maxCharacters <= 0)
      errors.push('분량 기준은 양의 정수 문자 수로 지정하세요.');
    else if (characters > maxCharacters)
      errors.push('분량 기준을 초과했습니다. 원문을 자르지 않았습니다.');
  }
  return {
    ...checked,
    ok: errors.length === 0,
    errors,
    prompt,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
