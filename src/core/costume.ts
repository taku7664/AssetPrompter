import { z } from 'zod';

const id = z.string().trim().min(1).max(100);
const text = z.string().trim().min(1).max(5000);
const side = z.enum(['left', 'right', 'bilateral', 'center', 'none', 'unknown']);
const value = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('count'), count: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('side'), side }).strict(),
  z
    .object({
      kind: z.literal('layer'),
      otherId: id,
      relation: z.enum(['over', 'under', 'inside', 'outside']),
    })
    .strict(),
  z.object({ kind: z.literal('attachment'), otherId: id, relation: text }).strict(),
  z.object({ kind: z.literal('use'), otherId: id, relation: text }).strict(),
  z
    .object({ kind: z.literal('body_use'), wearer: text, bodyPart: text, side, relation: text })
    .strict(),
  z.object({ kind: z.literal('material'), value: text }).strict(),
  z.object({ kind: z.literal('color'), value: text }).strict(),
  z.object({ kind: z.literal('design'), value: text }).strict(),
]);

/** 동시에 사용하는 의상·착탈식 장비·소품 한 세트를 저장합니다. */
export const costumeSchema = z
  .object({
    schemaVersion: z.literal(1),
    retryOf: id.optional(),
    basedOn: z.object({ costumeId: id, revision: z.number().int().positive() }).strict().optional(),
    id,
    name: text,
    references: z.array(z.object({ id, fileId: id, useFor: text }).strict()).max(100),
    components: z.array(z.object({ id, name: text }).strict()).max(200),
    constraints: z
      .array(
        z
          .object({
            id,
            targetId: id,
            value,
            source: z.enum(['observed', 'specified', 'inferred']),
            evidence: z.array(z.object({ referenceId: id, region: text }).strict()).max(100),
            accepted: z.boolean(),
            included: z.boolean(),
            required: z.boolean(),
          })
          .strict(),
      )
      .max(500),
    exclusions: z
      .array(
        z
          .object({
            componentId: id,
            incompatibleAssetId: id,
            reason: text,
            incompatibleName: text.optional(),
            incompatibleRevision: z.number().int().positive().optional(),
          })
          .strict(),
      )
      .max(100),
    unknowns: z
      .array(
        z
          .object({ id, targetId: id, reason: text, action: z.enum(['block', 'do-not-infer']) })
          .strict(),
      )
      .max(200),
    panels: z
      .array(
        z
          .object({
            title: text,
            componentIds: z.array(id).max(200),
            unknownIds: z.array(id).max(200),
          })
          .strict(),
      )
      .length(6),
  })
  .strict();
export type Costume = z.infer<typeof costumeSchema>;

const sides = {
  left: '인물의 왼쪽',
  right: '인물의 오른쪽',
  bilateral: '인물의 양쪽',
  center: '중앙',
  none: '좌우 구분 없음',
  unknown: '좌우 미확정',
};
const layers = { over: '위에', under: '아래에', inside: '안에', outside: '밖에' };
const positions = ['위 왼쪽', '위 가운데', '위 오른쪽', '아래 왼쪽', '아래 가운데', '아래 오른쪽'];

/** 파일·근거·관계와 필수 조건을 검사하고 실제 첨부 순서로 짧은 의상 입력을 만듭니다. */
export function compileCostume(
  input: unknown,
  availableFiles: ReadonlySet<string>,
  maxCharacters?: number,
  mode: 'production' | 'scene' = 'production',
  selectedReferenceIds?: ReadonlySet<string>,
) {
  const parsed = costumeSchema.safeParse(input);
  const errors: string[] = [];
  const excluded: { id: string; reason: string }[] = [];
  const conditions: { id: string; text: string }[] = [];
  if (!parsed.success)
    return {
      ok: false,
      errors: parsed.error.issues.map((e) => e.message),
      prompt: '',
      images: [],
      excluded,
      conditions,
      characters: 0,
      bytes: 0,
    };
  const draft = parsed.data;
  const attached =
    mode === 'scene' && selectedReferenceIds
      ? draft.references.filter((r) => selectedReferenceIds.has(r.id))
      : draft.references;
  if (
    selectedReferenceIds &&
    [...selectedReferenceIds].some((id) => !draft.references.some((r) => r.id === id))
  )
    errors.push('선택한 원본 참조를 찾지 못했습니다.');
  if (!draft.references.length) errors.push('원본 이미지를 등록하세요.');
  if (!draft.components.length) errors.push('구성품을 등록하세요.');
  const components = new Map(draft.components.map((c) => [c.id, c.name]));
  const references = new Set(draft.references.map((r) => r.id));
  const unknowns = new Map(draft.unknowns.map((u) => [u.id, u]));
  for (const [label, ids] of [
    ['구성품', draft.components.map((c) => c.id)],
    ['참조', draft.references.map((r) => r.id)],
    ['조건', draft.constraints.map((c) => c.id)],
    ['미확정', draft.unknowns.map((u) => u.id)],
  ] as const)
    if (new Set(ids).size !== ids.length) errors.push(`${label} ID가 중복됐습니다.`);
  const target = (targetId: string) => {
    if (!components.has(targetId)) errors.push(`구성품을 찾지 못했습니다: ${targetId}`);
    return components.get(targetId) ?? targetId;
  };
  for (const ref of attached)
    if (!availableFiles.has(ref.fileId)) errors.push(`참조 파일을 찾지 못했습니다: ${ref.id}`);
  const lines = [
    ...(mode === 'production'
      ? [
          '[출력]',
          '같은 의상 세트의 3열×2행 디테일 시트 한 장. 각 부위를 크게 보여 주세요.',
          '작은 전신 반복·없는 부품·새 장식으로 칸을 채우지 마세요. 얼굴·체형·헤어는 적용하지 않습니다.',
          ...draft.panels.map((panel, index) => {
            if (!panel.componentIds.length)
              errors.push(`${positions[index]}: 보여 줄 구성품을 선택하세요.`);
            for (const unknownId of panel.unknownIds) {
              if (!unknowns.has(unknownId))
                errors.push(`패널의 미확정 항목을 찾지 못했습니다: ${unknownId}`);
              else
                errors.push(
                  `${positions[index]}: 미확정 부위를 결정하거나 다른 상세 부위로 바꾸세요.`,
                );
            }
            return `${positions[index]}: ${panel.title} (${panel.componentIds.map(target).join(', ')})`;
          }),
        ]
      : []),
    '[참조]',
    ...attached.map((ref, index) => `${index + 1}번째 이미지: ${ref.useFor}`),
    '[보완 조건]',
  ];
  const active = draft.constraints.filter(
    (c) => c.included && (c.source !== 'inferred' || c.accepted),
  );
  const singleValues = new Map<string, string>();
  const layerEdges = new Map<string, Set<string>>();
  for (const c of draft.constraints) {
    const name = target(c.targetId);
    for (const evidence of c.evidence)
      if (!references.has(evidence.referenceId))
        errors.push(`${c.id}: 근거 참조를 찾지 못했습니다.`);
    if (c.source === 'observed' && !c.evidence.length)
      errors.push(`${c.id}: 관찰한 영역의 근거가 필요합니다.`);
    if (c.source === 'observed' && c.value.kind === 'attachment')
      errors.push(`${c.id}: 숨은 결합을 관찰값으로 확정할 수 없습니다.`);
    if ('otherId' in c.value) {
      target(c.value.otherId);
      if (c.targetId === c.value.otherId) errors.push(`${c.id}: 관계의 두 대상이 같습니다.`);
    }
    if (!active.includes(c)) {
      const reason = !c.included ? '사용자가 제외' : '미채택 추정';
      excluded.push({ id: c.id, reason });
      if (c.required) errors.push(`${name}: 필수 조건이 빠졌습니다 (${reason}).`);
      continue;
    }
    const v = c.value;
    if ((v.kind === 'side' || v.kind === 'body_use') && v.side === 'unknown')
      errors.push(`${name}: 좌우를 결정하거나 미확정 항목으로 옮기세요.`);
    if (v.kind === 'count' || v.kind === 'side' || v.kind === 'color' || v.kind === 'material') {
      const key = `${c.targetId}:${v.kind}`;
      const encoded = JSON.stringify(v);
      if (singleValues.has(key) && singleValues.get(key) !== encoded)
        errors.push(`${name}: 같은 종류의 조건이 충돌합니다 (${v.kind}).`);
      singleValues.set(key, encoded);
    }
    if (v.kind === 'layer') {
      const reverse = v.relation === 'under' || v.relation === 'inside';
      const from = reverse ? v.otherId : c.targetId;
      const to = reverse ? c.targetId : v.otherId;
      const edges = layerEdges.get(from) ?? new Set<string>();
      edges.add(to);
      layerEdges.set(from, edges);
    }
    const body =
      v.kind === 'count'
        ? `총 ${v.count}개`
        : v.kind === 'side'
          ? sides[v.side]
          : v.kind === 'layer'
            ? `${target(v.otherId)} ${layers[v.relation]} 배치`
            : v.kind === 'attachment' || v.kind === 'use'
              ? `${target(v.otherId)}: ${v.relation}`
              : v.kind === 'body_use'
                ? `${v.wearer}의 ${v.bodyPart} (${sides[v.side]}): ${v.relation}`
                : `${v.kind === 'color' ? '색' : v.kind === 'design' ? '구조·디자인 유지' : '재질'}: ${v.value}`;
    const source =
      c.source === 'observed' ? '관찰' : c.source === 'specified' ? '사용자 지정' : '채택한 추정';
    const condition = `${name}: ${body} (${source}${c.required ? ', 필수' : ''})`;
    lines.push(condition);
    conditions.push({ id: c.id, text: condition });
  }
  const visit = (node: string, path: Set<string>): boolean => {
    if (path.has(node)) return true;
    const next = new Set(path).add(node);
    return [...(layerEdges.get(node) ?? [])].some((child) => visit(child, next));
  };
  if ([...layerEdges.keys()].some((node) => visit(node, new Set())))
    errors.push('레이어 관계가 순환합니다. 위아래·안팎 조건을 확인하세요.');
  for (const relation of draft.exclusions) {
    target(relation.componentId);
    if (relation.incompatibleAssetId === draft.id)
      errors.push('같은 세트 안에 함께 쓰지 않는 변형을 넣을 수 없습니다.');
  }
  if (draft.unknowns.length) lines.push('[미확정]');
  for (const unknown of draft.unknowns) {
    const name = target(unknown.targetId);
    if (unknown.action === 'block') errors.push(`${name}: 미확정 항목을 먼저 결정하세요.`);
    const condition = `${name}: ${unknown.reason}. 해당 구조를 추정해 만들지 마세요.`;
    lines.push(condition);
    conditions.push({ id: `unknown:${unknown.id}`, text: condition });
  }
  const prompt = lines.join('\n');
  const characters = [...prompt].length;
  if (maxCharacters !== undefined && (!Number.isInteger(maxCharacters) || maxCharacters <= 0))
    errors.push('분량 기준은 양의 정수 문자 수로 지정하세요.');
  else if (maxCharacters !== undefined && characters > maxCharacters)
    errors.push('분량 기준을 초과했습니다. 조건을 직접 조정하세요. 입력을 자르지 않았습니다.');
  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    prompt,
    images: attached.map((r, index) => ({ ...r, number: index + 1 })),
    excluded,
    conditions,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
