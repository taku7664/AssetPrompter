import { z } from 'zod';
import { CHARACTER_VIEWS } from './character-production.ts';

const fileId = z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/);
export const viewCropAreaSchema = z
  .object({
    left: z.number().int().nonnegative(),
    top: z.number().int().nonnegative(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  })
  .strict();
export type ViewCropArea = z.infer<typeof viewCropAreaSchema>;

/** 4면도 결과에서 한 시점을 잘라 낼 때 보내는 요청입니다. */
export const viewCropRequestSchema = z
  .object({
    sourceFileId: fileId,
    view: z.enum(CHARACTER_VIEWS),
    area: viewCropAreaSchema,
  })
  .strict();

/** 잘라 낸 조각은 결과 이미지의 픽셀 그대로이며 검수나 채택을 뜻하지 않습니다. */
export type CharacterViewCrop = {
  view: (typeof CHARACTER_VIEWS)[number];
  sourceFileId: string;
  fileId: string;
  area: ViewCropArea;
  recordedAt: string;
};

export type FigureSpan = [start: number, end: number];

/**
 * 인물이 차지하는 가로 구간으로 시점별 영역과 공통 캔버스 크기를 정합니다.
 * 영역은 인물 구간만큼만 잡고, 조각마다 같은 크기가 되도록 정사각형 캔버스를 함께 냅니다.
 * 인물끼리 붙어 구간 수가 모자라면 임의로 나누지 않고 오류를 냅니다.
 */
export function viewAreasFromSpans<View extends string>(
  size: { width: number; height: number },
  spans: readonly FigureSpan[],
  views: readonly View[],
): { parts: { view: View; area: ViewCropArea }[]; canvas: { width: number; height: number } } {
  // 장비 끝처럼 본체와 살짝 떨어진 조각은 가까운 인물에 붙이고, 먼지 같은 좁은 구간은 버립니다.
  const minGap = Math.max(4, Math.round(size.width * 0.01));
  const minWidth = Math.max(3, Math.round(size.width * 0.005));
  const merged: FigureSpan[] = [];
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start - last[1] - 1 < minGap) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  const figures = merged.filter(([start, end]) => end - start + 1 >= minWidth);
  while (figures.length > views.length) {
    let closest = 1;
    for (let i = 2; i < figures.length; i++)
      if (figures[i][0] - figures[i - 1][1] < figures[closest][0] - figures[closest - 1][1])
        closest = i;
    figures[closest - 1][1] = figures[closest][1];
    figures.splice(closest, 1);
  }
  if (figures.length !== views.length)
    throw new Error(
      `인물 사이의 빈 구간을 찾지 못했습니다(${figures.length}개로 보임). 인물이 붙어 있으면 시점마다 영역을 직접 고르세요.`,
    );
  const widest = Math.max(...figures.map(([start, end]) => end - start + 1));
  const side = Math.max(size.height, widest);
  return {
    parts: figures.map(([start, end], index) => ({
      view: views[index],
      area: { left: start, top: 0, width: end - start + 1, height: size.height },
    })),
    canvas: { width: side, height: side },
  };
}
