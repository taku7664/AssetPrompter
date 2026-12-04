import { z } from 'zod';
import { placementLine } from './placement.ts';

const id = z.string().trim().min(1).max(100);
const text = z.string().trim().min(1).max(5000);
const side = z.enum(['left', 'right', 'bilateral', 'center', 'none', 'unknown']);
const value = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('count'), count: z.number().int().positive() }).strict(),
  // opposite는 한쪽(left·right)에만 씁니다. 없는 저장본은 이전처럼 좌우만 적어 보냅니다.
  z
    .object({
      kind: z.literal('side'),
      side,
      opposite: z.enum(['absent', 'unknown']).optional(),
    })
    .strict(),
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
    schemaVersion: z.union([z.literal(1), z.literal(2)]),
    sheetCapacity: z.union([z.literal(3), z.literal(6)]).optional(),
    // 뒷면 자료가 없는 구성품의 뒷면 칸을 뺍니다. 없는 저장본은 이전처럼 '자료 없음' 칸을 둡니다.
    emptyBack: z.literal('omit').optional(),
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
          .object({
            id,
            targetId: id,
            reason: text,
            action: z.enum(['block', 'do-not-infer']),
            naturalCompletion: z.boolean().optional(),
          })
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
      .max(400),
  })
  .strict()
  .superRefine((draft, ctx) => {
    if (draft.schemaVersion === 1 && draft.panels.length !== 6)
      ctx.addIssue({
        code: 'custom',
        path: ['panels'],
        message: '기존 의상 시트에는 여섯 칸이 필요합니다.',
      });
    if (draft.schemaVersion !== 2) return;
    if (draft.panels.length !== draft.components.length * 2)
      ctx.addIssue({
        code: 'custom',
        path: ['panels'],
        message: '구성품마다 앞면과 뒷면을 하나씩 지정하세요.',
      });
    for (const [index, component] of draft.components.entries())
      for (const panel of draft.panels.slice(index * 2, index * 2 + 2))
        if (panel.componentIds.length !== 1 || panel.componentIds[0] !== component.id)
          ctx.addIssue({
            code: 'custom',
            path: ['panels', index * 2],
            message: `${component.name}: 앞뒤 칸에는 이 구성품만 넣으세요.`,
          });
  });
export type Costume = z.infer<typeof costumeSchema>;

/** 기존 저장본은 3쌍 배치를 유지하고 새 저장본은 판독 가능한 6쌍까지 한 장에 담습니다. */
export function costumeSheetCapacity(draft: Costume) {
  return draft.sheetCapacity ?? 3;
}

/** 한 장에 3쌍 이하면 세로 배치, 그보다 많으면 앞뒤 두 쌍을 한 줄에 배치합니다. */
export function costumeSheetGrid(componentCount: number) {
  return componentCount <= 3
    ? { columns: 2, rows: componentCount }
    : { columns: 4, rows: Math.ceil(componentCount / 2) };
}

export function costumeSheetPosition(index: number, total: number, capacity: number) {
  const sheet = Math.floor(index / capacity) + 1;
  const within = index % capacity;
  const count = Math.min(capacity, total - (sheet - 1) * capacity);
  const compact = capacity === 6 && count > 3;
  return {
    sheet,
    row: compact ? Math.floor(within / 2) + 1 : within + 1,
    pair: compact ? (within % 2 === 0 ? '왼쪽 쌍' : '오른쪽 쌍') : '',
  };
}

/** 뒷면 자료가 없다는 미확정 사유를 찾습니다. 맞지 않으면 뒷면 칸을 그리게 되므로 흔한 표현을 함께 봅니다. */
const BACK_UNKNOWN = /뒷면|후면|뒤쪽|뒷모습|뒷부분|등판|등쪽/;
export { BACK_UNKNOWN as COSTUME_BACK_UNKNOWN };

/** 구성품마다 앞면·뒷면 칸을 한 쌍씩 유지합니다. 이미 고친 칸 이름은 그대로 둡니다. */
export function syncCostumePanels(draft: Costume) {
  if (draft.schemaVersion !== 2) return;
  draft.panels = draft.components.flatMap((component) => {
    const previous = draft.panels.filter(
      (panel) => panel.componentIds.length === 1 && panel.componentIds[0] === component.id,
    );
    return [
      previous[0] ?? { title: '앞면', componentIds: [component.id], unknownIds: [] },
      previous[1] ?? { title: '뒷면', componentIds: [component.id], unknownIds: [] },
    ];
  });
}

/** 뒷면 자료가 없다고 남긴 구성품인지 봅니다. 보완을 맡긴 미확정은 뒷면을 그리므로 여기에 들지 않습니다. */
export function costumeBackUnavailable(draft: Costume, componentId: string) {
  return draft.unknowns.some(
    (unknown) =>
      unknown.targetId === componentId &&
      !unknown.naturalCompletion &&
      BACK_UNKNOWN.test(unknown.reason),
  );
}

/**
 * 뒷면 칸을 빼는 저장본의 한 장 배치입니다. 뒷면 자료가 없는 구성품은 한 칸, 있는 구성품은 나란한 두 칸을 씁니다.
 * 뒷면 자료가 모두 있으면 이전 배치와 같습니다.
 */
export function costumeOmitLayout(draft: Costume, sheetIndex: number) {
  const capacity = costumeSheetCapacity(draft);
  const components = draft.components.slice(sheetIndex * capacity, (sheetIndex + 1) * capacity);
  const widths = components.map((component) =>
    costumeBackUnavailable(draft, component.id) ? 1 : 2,
  );
  const cells = widths.reduce((sum, width) => sum + width, 0);
  const frontOnly = widths.filter((width) => width === 1).length;
  const columns = !frontOnly
    ? capacity === 6
      ? costumeSheetGrid(components.length).columns
      : 2
    : frontOnly === components.length
      ? cells <= 3
        ? cells
        : Math.ceil(cells / 2)
      : Math.min(cells, 4);
  const blanks: { row: number; from: number; to: number }[] = [];
  let row = 1;
  let column = 1;
  const placed = components.map((component, index) => {
    if (column + widths[index] - 1 > columns) {
      // 줄이 꽉 찼으면 남는 칸이 없습니다.
      if (column <= columns) blanks.push({ row, from: column, to: columns });
      row += 1;
      column = 1;
    }
    const at = { component, row, column, back: widths[index] === 2 };
    column += widths[index];
    return at;
  });
  if (placed.length && column <= columns) blanks.push({ row, from: column, to: columns });
  return { columns, rows: placed.length ? row : 0, placed, blanks, frontOnly };
}

/** 받침에 맞춰 '과'·'와'를 붙입니다. 한글이 아니면 '와(과)'로 둡니다. */
function withAnd(word: string) {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${word}와(과)`;
  return `${word}${code % 28 ? '과' : '와'}`;
}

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
const componentFidelityRule =
  '원본은 새 디자인의 영감이 아니라 그대로 옮길 기준입니다. 그리기 전에 각 구성품의 보이는 외곽선, 목·허리·밑단의 모양, 조각 수, 겹친 순서, 비대칭과 기울기, 색·재질·여밈 위치를 확인하고 그대로 보존하세요. 원본에 상세 컷이 있으면 그 컷을 먼저 따르세요. 착용 장면의 복잡한 겹침을 매끈하고 대칭적인 일반 의상으로 바꾸거나 여러 조각을 하나로 합치지 마세요. 앞뒤에서 확인되는 공통 조각은 수와 상대 배치를 일치시키세요. 원본에서 확인되지 않는 단추·주머니·봉제선·장식·결합부는 추가하지 마세요. 구성품만 분리해 그리며 피부·손가락·몸통·마네킹은 그리지 마세요. 몸에 입거나 두르는 구성품(옷·신발·장갑·모자·벨트 등)은 고스트 마네킹 방식으로 통일하세요: 사람이 입었을 때의 입체 형태와 주름은 유지하되 몸은 비워 두고, 목·소매·밑단 같은 개구부로는 구성품 안쪽 면이 보이게 하세요. 바닥에 눕혀 펼친 평면 사진(플랫 레이)으로 그리지 마세요. 검·방패·가방·지팡이처럼 몸에 입지 않는 소품과 장비는 손이나 몸 없이 단독 물체로 그리세요.';
const panelLayoutBase =
  '시트 배경은 흰색 단색이고, 칸 사이에는 얇은 연회색 구분선만 그리세요. 테두리 장식·그림자·바닥면은 넣지 마세요. 각 칸의 구성품은 칸 가운데에 두고, 칸의 가로와 세로 중 먼저 닿는 쪽의 약 85%를 채우게 크게 그리세요. 앞면과 뒷면은 원근 없이 정면에서 똑바로 본 모습으로, 같은 배율과 같은 높이에 놓으세요. 구성품끼리 실제 크기 비율은 맞추지 않습니다. 칸 안에 구성품 이름·설명 글자를 넣지 마세요.';
const panelLayoutRule = `${panelLayoutBase} 빈 칸으로 지정한 칸의 "자료 없음" 표시만 예외입니다.`;
/** 뒷면 칸을 빼는 저장본에는 '자료 없음' 칸이 없으므로 글자 예외도 두지 않습니다. */
const panelLayoutOmitRule = `${panelLayoutBase} 시트 어디에도 "자료 없음" 같은 글자를 넣지 마세요.`;
const conditionLegendRule =
  '[보완 조건]의 괄호 안 관찰·사용자 지정·채택한 추정은 출처 표시이며 모두 같은 강도로 따르세요. 필수 표시가 없는 조건도 따르세요.';
const bodyUseRule =
  '착용 부위 조건은 구성품의 방향·좌우·착용 형태를 정하는 정보입니다. 몸은 그리지 말고, 그 부위에 착용했을 때의 모양과 방향으로 구성품만 그리세요.';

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
      sheetPrompts: [],
      images: [],
      excluded,
      conditions,
      characters: 0,
      bytes: 0,
    };
  const draft = parsed.data;
  const sheetCapacity = costumeSheetCapacity(draft);
  const omitBack = draft.schemaVersion === 2 && draft.emptyBack === 'omit';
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
  const active = draft.constraints.filter(
    (c) => c.included && (c.source !== 'inferred' || c.accepted),
  );
  const hasBodyUse = active.some((c) => c.value.kind === 'body_use');
  const lines = [
    ...(mode === 'production'
      ? draft.schemaVersion === 2
        ? [
            '[출력]',
            ...(omitBack
              ? [
                  `같은 의상 세트의 상세 시트 ${Math.ceil(draft.components.length / sheetCapacity)}장. 시트마다 구성품을 최대 ${sheetCapacity}개씩 배치하세요. 뒷면 자료가 있는 구성품은 앞면·뒷면 한 쌍으로, 뒷면 자료가 없는 구성품은 앞면 한 칸만 그려 주세요.`,
                  '구성품마다 독립된 칸에 크게 보여 주세요. 서로 다른 구성품을 한 칸에 합치거나 작은 전신 반복·없는 부품·새 장식으로 채우지 마세요. 얼굴·체형·헤어는 적용하지 않습니다.',
                ]
              : [
                  `같은 의상 세트의 상세 시트 ${Math.ceil(draft.components.length / sheetCapacity)}장. 시트마다 구성품을 최대 ${sheetCapacity}개씩 배치하고, 각 구성품은 앞면·뒷면 한 쌍으로 그려 주세요.`,
                  '구성품마다 독립된 앞뒤 한 쌍을 크게 보여 주세요. 서로 다른 구성품을 한 칸에 합치거나 작은 전신 반복·없는 부품·새 장식으로 채우지 마세요. 얼굴·체형·헤어는 적용하지 않습니다.',
                ]),
            componentFidelityRule,
            omitBack ? panelLayoutOmitRule : panelLayoutRule,
            ...(active.length ? [conditionLegendRule] : []),
            ...(hasBodyUse ? [bodyUseRule] : []),
            ...draft.components.flatMap((component, index) => {
              const front = draft.panels[index * 2];
              const back = draft.panels[index * 2 + 1];
              if (!front || !back) return [];
              for (const [side, panel] of [
                ['앞면', front],
                ['뒷면', back],
              ] as const)
                for (const unknownId of panel.unknownIds)
                  errors.push(
                    `${component.name} ${side}: 미확정 부위를 결정하거나 관찰 가능한 면으로 바꾸세요. (${unknownId})`,
                  );
              if (omitBack) {
                const sheet = Math.floor(index / sheetCapacity);
                const at = costumeOmitLayout(draft, sheet).placed[index % sheetCapacity];
                return [
                  at.back
                    ? `${sheet + 1}번째 시트 ${at.row}행 ${at.column}~${at.column + 1}열 — ${component.name}: 왼쪽 ${front.title}, 오른쪽 ${back.title}`
                    : `${sheet + 1}번째 시트 ${at.row}행 ${at.column}열 — ${component.name}: ${front.title}만. 뒷면 자료가 없어 뒷면 칸을 만들지 않습니다.`,
                ];
              }
              return [
                (() => {
                  const position = costumeSheetPosition(
                    index,
                    draft.components.length,
                    sheetCapacity,
                  );
                  return `${position.sheet}번째 시트 ${position.row}행${position.pair ? ` ${position.pair}` : ''} — ${component.name}: 왼쪽 ${front.title}, 오른쪽 ${back.title}`;
                })(),
              ];
            }),
          ]
        : [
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
    // 조건이 하나도 없으면 제목만 남지 않게 뺍니다. 조건 줄은 아래 반복문에서 제목 뒤에 붙습니다.
    ...(active.length ? ['[보완 조건]'] : []),
  ];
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
    // 반대쪽 설정은 왼쪽·오른쪽에만 뜻이 있습니다. 한쪽에 있다는 사실과 반대쪽을 못 본 사실을 따로 남깁니다.
    const oneSided =
      v.kind === 'side' && v.opposite && (v.side === 'left' || v.side === 'right')
        ? { side: v.side, opposite: v.opposite }
        : null;
    if (v.kind === 'side' && v.opposite && !oneSided)
      errors.push(`${name}: 반대쪽 설정은 왼쪽·오른쪽 위치에만 쓸 수 있습니다.`);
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
          ? oneSided
            ? placementLine(oneSided)
            : sides[v.side]
          : v.kind === 'layer'
            ? `${target(v.otherId)} ${layers[v.relation]} 배치`
            : v.kind === 'attachment' || v.kind === 'use'
              ? `${withAnd(target(v.otherId))}의 ${v.kind === 'attachment' ? '결합' : '사용 관계'} — ${v.relation}`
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
    if (unknown.action === 'block' && !unknown.naturalCompletion)
      errors.push(`${name}: 미확정 항목을 먼저 결정하세요.`);
    const condition = `${name}: ${unknown.reason}. ${unknown.naturalCompletion ? '보이지 않는 범위만 자연스럽게 보완하고, 생성한 부분을 원본에서 확인한 사실로 취급하지 마세요.' : '해당 구조를 추정해 만들지 마세요.'}`;
    lines.push(condition);
    conditions.push({ id: `unknown:${unknown.id}`, text: condition });
  }
  const prompt = lines.join('\n');
  const sheetPrompts =
    mode === 'production' && draft.schemaVersion === 2
      ? Array.from(
          { length: Math.ceil(draft.components.length / sheetCapacity) },
          (_, sheetIndex) => {
            const pageComponents = draft.components.slice(
              sheetIndex * sheetCapacity,
              sheetIndex * sheetCapacity + sheetCapacity,
            );
            const grid =
              sheetCapacity === 6
                ? costumeSheetGrid(pageComponents.length)
                : { columns: 2, rows: pageComponents.length };
            const pageIds = new Set(pageComponents.map((component) => component.id));
            const pageConditions = draft.constraints
              .filter(
                (constraint) =>
                  constraint.included &&
                  (constraint.source !== 'inferred' || constraint.accepted) &&
                  (pageIds.has(constraint.targetId) ||
                    ('otherId' in constraint.value && pageIds.has(constraint.value.otherId))),
              )
              .map((constraint) => conditions.find((item) => item.id === constraint.id)?.text)
              .filter((condition): condition is string => Boolean(condition));
            const pageBodyUse = draft.constraints.some(
              (constraint) =>
                constraint.included &&
                (constraint.source !== 'inferred' || constraint.accepted) &&
                constraint.value.kind === 'body_use' &&
                pageIds.has(constraint.targetId),
            );
            const pageUnknowns = draft.unknowns
              .filter((unknown) => pageIds.has(unknown.targetId))
              .map((unknown) => {
                const component = draft.components.find((item) => item.id === unknown.targetId);
                return `${component?.name ?? '구성품'}: ${unknown.reason}. ${unknown.naturalCompletion ? '보이지 않는 범위만 자연스럽게 보완하세요. 보완한 부분은 원본에서 확인한 사실이 아닙니다.' : '확인되지 않은 구조를 새로 확정하지 마세요.'}`;
              });
            const references = [
              '[참조]',
              ...attached.map((reference, index) => `${index + 1}번째 이미지: ${reference.useFor}`),
              ...(pageConditions.length ? ['[보완 조건]', ...pageConditions] : []),
            ];
            if (omitBack) {
              const layout = costumeOmitLayout(draft, sheetIndex);
              const span = (from: number, to: number) =>
                from === to ? `${from}열` : `${from}~${to}열`;
              return [
                '[출력]',
                `같은 의상 세트의 ${sheetIndex + 1}번째 상세 시트 한 장. ${layout.columns}열×${layout.rows}행. ${
                  !layout.frontOnly
                    ? '확인된 구성품의 앞뒤를 나란히 놓고'
                    : layout.frontOnly === pageComponents.length
                      ? '구성품마다 앞면 한 칸씩 놓고'
                      : '뒷면 자료가 있는 구성품은 앞뒤를 나란히, 뒷면 자료가 없는 구성품은 앞면 한 칸만 놓고'
                } 한 장 안에서 판독 가능하게 크게 보여 주세요.${layout.frontOnly ? ' 뒷면 자료가 없는 구성품의 뒷면 칸과 "자료 없음" 칸은 만들지 않습니다.' : ''}`,
                '서로 다른 구성품을 한 칸에 합치거나 작은 전신 반복·없는 부품·새 장식으로 채우지 마세요. 얼굴·체형·헤어는 적용하지 않습니다.',
                componentFidelityRule,
                panelLayoutOmitRule,
                ...(pageConditions.length ? [conditionLegendRule] : []),
                ...(pageBodyUse ? [bodyUseRule] : []),
                ...layout.placed.map((at, index) => {
                  const panelIndex = (sheetIndex * sheetCapacity + index) * 2;
                  const front = draft.panels[panelIndex]?.title ?? '앞면';
                  return at.back
                    ? `${at.row}행 ${at.column}열: ${at.component.name} ${front} / ${at.row}행 ${at.column + 1}열: 같은 ${at.component.name} ${draft.panels[panelIndex + 1]?.title ?? '뒷면'}`
                    : `${at.row}행 ${at.column}열: ${at.component.name} ${front}. 뒷면 자료가 없어 이 한 칸만 그립니다. 이 구성품의 뒷면은 시트 어디에도 그리지 마세요.`;
                }),
                ...layout.blanks.map(
                  (blank) =>
                    `${blank.row}행 ${span(blank.from, blank.to)}은 비워 두세요. 그림도 글자도 넣지 않습니다.`,
                ),
                ...references,
                ...(pageUnknowns.length
                  ? [
                      '[미확정 부위]',
                      '아래 각 줄에 적힌 처리만 따르세요. 보이는 원본 특징은 유지하고, 보완한 부분을 관찰 사실로 취급하지 마세요. 뒷면 칸을 만들지 않은 구성품은 뒷면의 윤곽이나 단색 실루엣도 그리지 마세요.',
                      ...pageUnknowns,
                    ]
                  : []),
              ].join('\n');
            }
            return [
              '[출력]',
              `같은 의상 세트의 ${sheetIndex + 1}번째 상세 시트 한 장. ${grid.columns}열×${grid.rows}행. 확인된 구성품의 앞뒤를 나란히 놓고 한 장 안에서 판독 가능하게 크게 보여 주세요. 자료 없는 면은 그리지 않습니다.`,
              '서로 다른 구성품을 한 칸에 합치거나 작은 전신 반복·없는 부품·새 장식으로 채우지 마세요. 얼굴·체형·헤어는 적용하지 않습니다.',
              componentFidelityRule,
              panelLayoutRule,
              ...(pageConditions.length ? [conditionLegendRule] : []),
              ...(pageBodyUse ? [bodyUseRule] : []),
              ...pageComponents.map((component, index) => {
                const row = grid.columns === 4 ? Math.floor(index / 2) + 1 : index + 1;
                const frontColumn = grid.columns === 4 ? (index % 2) * 2 + 1 : 1;
                const panelIndex = (sheetIndex * sheetCapacity + index) * 2;
                const backUnknown = draft.unknowns.some(
                  (unknown) =>
                    unknown.targetId === component.id &&
                    !unknown.naturalCompletion &&
                    BACK_UNKNOWN.test(unknown.reason),
                );
                return `${row}행 ${frontColumn}열: ${component.name} ${draft.panels[panelIndex]?.title ?? '앞면'} / ${row}행 ${frontColumn + 1}열: ${backUnknown ? `빈 칸. ${component.name} 뒷면 자료 없음. 의상·신체·실루엣을 그리지 말고 작은 '자료 없음' 글자만 표시` : `같은 ${component.name} ${draft.panels[panelIndex + 1]?.title ?? '뒷면'}`}`;
              }),
              ...(pageComponents.length % 2 === 1 && grid.columns === 4
                ? [`${grid.rows}행 3~4열은 빈 칸으로 두세요.`]
                : []),
              ...references,
              ...(pageUnknowns.length
                ? [
                    '[미확정 부위]',
                    '아래 각 줄에 적힌 처리만 따르세요. 보이는 원본 특징은 유지하고, 보완한 부분을 관찰 사실로 취급하지 마세요. 빈 칸으로 지정한 칸에는 의상 윤곽이나 단색 실루엣도 그리지 마세요.',
                    ...pageUnknowns,
                  ]
                : []),
            ].join('\n');
          },
        )
      : [];
  const characters = [...prompt].length;
  if (maxCharacters !== undefined && (!Number.isInteger(maxCharacters) || maxCharacters <= 0))
    errors.push('분량 기준은 양의 정수 문자 수로 지정하세요.');
  else if (maxCharacters !== undefined && characters > maxCharacters)
    errors.push('분량 기준을 초과했습니다. 조건을 직접 조정하세요. 입력을 자르지 않았습니다.');
  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)],
    prompt,
    sheetPrompts,
    images: attached.map((r, index) => ({ ...r, number: index + 1 })),
    excluded,
    conditions,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
