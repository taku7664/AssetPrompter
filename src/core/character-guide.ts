import { z } from 'zod';
import type { CharacterDocument } from './character.ts';

export const guideDrawingSchema = z
  .object({
    scaleFieldId: z.string().max(100).nullable(),
    rows: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            label: z.string().trim().max(100),
            view: z.enum(['front', 'side']),
            heightFieldId: z.string().max(100),
            widthFieldId: z.string().max(100).nullable(),
          })
          .strict(),
      )
      .max(40),
  })
  .strict();
export type GuideDrawing = z.infer<typeof guideDrawingSchema>;
const escapeXml = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** 선택한 수치만 좌표선으로 그립니다. 없는 신체 외곽선이나 전후 비대칭은 만들지 않습니다. */
export function drawCharacterGuide(document: CharacterDocument, input: GuideDrawing) {
  const parsed = guideDrawingSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      errors: ['가이드 기준점의 표시 이름과 세로 위치 항목을 확인하세요.'],
      svg: '',
      signature: '',
    };
  const spec = parsed.data;
  const errors: string[] = [];
  const evidence: { id: string; value: number; source: string; originalValue: unknown }[] = [];
  function read(id: string | null, purpose: string): number | null {
    const f = document.fields.find((f) => f.id === id);
    if (!f || !f.included || !document.sections.includes(f.section)) {
      errors.push(`${purpose}: 사용할 수치 항목을 선택하세요.`);
      return null;
    }
    const accepted = f.candidates.find((c) => c.id === f.acceptedId);
    const useAccepted =
      accepted && (accepted.kind !== 'inferred' || document.options.includeAcceptedEstimates);
    const value = useAccepted ? accepted.value : f.original;
    let number: number | null = null;
    if (value.state === 'value' && typeof value.value === 'number') number = value.value;
    if (value.state === 'range') {
      if (f.rangeMode === 'midpoint') number = (value.min + value.max) / 2;
      else if (
        f.rangeMode === 'chosen' &&
        f.chosenValue !== null &&
        f.chosenValue >= value.min &&
        f.chosenValue <= value.max
      )
        number = f.chosenValue;
    }
    if (number === null || !Number.isFinite(number)) {
      errors.push(
        `${purpose}: 숫자를 지정하세요. 범위는 중앙값 또는 범위 안 지정값을 선택해야 작도할 수 있습니다.`,
      );
      return null;
    }
    evidence.push({
      id: f.id,
      value: number,
      source: useAccepted ? accepted.kind : 'original',
      originalValue: value,
    });
    return number;
  }
  const ratio = read(spec.scaleFieldId, '두개골 너비/전신 높이');
  if (ratio !== null && ratio <= 0) errors.push('두개골 너비/전신 높이는 0보다 커야 합니다.');
  if (!spec.rows.length) errors.push('가이드에 표시할 기준점을 추가하세요.');
  const rows = spec.rows.map((row) => {
    if (!row.label.trim()) errors.push('기준점 표시 이름을 입력하세요.');
    const y = read(row.heightFieldId, `${row.label} 세로 위치`);
    const width = row.widthFieldId ? read(row.widthFieldId, `${row.label} 너비·깊이`) : null;
    if (y !== null && (y < 0 || y > 1))
      errors.push(`${row.label}: 세로 위치는 두개골 윗점 0~발바닥 1 사이여야 합니다.`);
    if (width !== null && width <= 0) errors.push(`${row.label}: 너비·깊이는 0보다 커야 합니다.`);
    return { ...row, y, width };
  });
  if (errors.length) return { ok: false as const, errors, svg: '', signature: '' };
  const bodyHeight = 820;
  const skullWidth = bodyHeight * ratio!;
  const halfSpan = Math.max(skullWidth / 2, ...rows.map((r) => ((r.width ?? 0) * skullWidth) / 2));
  const panelWidth = Math.max(680, Math.ceil(halfSpan * 2 + 360));
  const width = panelWidth * 2;
  if (width > 8000)
    return {
      ok: false as const,
      errors: ['가이드 크기가 너무 큽니다. 너비 단위와 두개골 너비/전신 높이 값을 확인하세요.'],
      svg: '',
      signature: '',
    };
  const pieces: string[] = [];
  for (const [view, title, center] of [
    ['front', '정면 · 전체 너비', panelWidth / 2],
    ['side', '측면 · 전체 깊이', panelWidth * 1.5],
  ] as const) {
    pieces.push(
      `<text x="${center}" y="40" text-anchor="middle" font-size="24">${title}${rows.some((r) => r.view === view) ? '' : ' · 입력한 값 없음'}</text>`,
    );
    pieces.push(
      `<line x1="${center}" y1="100" x2="${center}" y2="920" stroke="#bac6cb" stroke-dasharray="4 6"/>`,
    );
    for (const [y, label] of [
      [100, '두개골 윗점 0'],
      [920, '맨발 발바닥 1'],
    ] as const)
      pieces.push(
        `<line x1="${center - halfSpan}" y1="${y}" x2="${center + halfSpan}" y2="${y}" stroke="#9ba9b2"/><text x="${center}" y="${y - 12}" text-anchor="middle">${label}</text>`,
      );
    for (const row of rows.filter((r) => r.view === view)) {
      const y = 100 + row.y! * bodyHeight;
      const span = row.width === null ? halfSpan : (row.width * skullWidth) / 2;
      pieces.push(
        `<line x1="${center - span}" y1="${y}" x2="${center + span}" y2="${y}" stroke="#164e63" stroke-width="3"/><text x="${center - halfSpan}" y="${y - 8}" font-size="16">${escapeXml(row.label)} · y ${row.y!.toFixed(4)}${row.width === null ? ' · 너비 미지정' : ` · ${row.width.toFixed(4)} 두개골 너비`}</text>`,
      );
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="1060" viewBox="0 0 ${width} 1060"><rect width="100%" height="100%" fill="white"/><g fill="#183443" font-family="sans-serif" font-size="16">${pieces.join('')}<text x="24" y="975">수치 좌표 가이드 · 신체 외곽선 아님 · 기준 너비/전신 높이 ${ratio}</text><text x="24" y="1008">각 선은 전체 너비·깊이만 표시합니다. 중심선은 정렬용이며 앞뒤 분배·돌출 위치를 뜻하지 않습니다.</text><text x="24" y="1040">원본·채택한 설정의 선택값으로 작도했습니다. 표시하지 않은 부위는 미확정입니다.</text></g></svg>`;
  return { ok: true as const, errors: [], svg, signature: JSON.stringify({ spec, evidence }) };
}
