import { z } from 'zod';
import { MEASUREMENT_VIEWS } from './character.ts';

export const measurementModes = {
  headCount: { label: '등신', points: ['두개골 윗점', '턱 끝', '맨발 발바닥'] },
  widthToHeight: {
    label: '두개골 너비/전신 높이',
    points: ['두개골 왼쪽 끝', '두개골 오른쪽 끝', '두개골 윗점', '맨발 발바닥'],
  },
  verticalPosition: {
    label: '세로 기준점',
    points: ['두개골 윗점', '맨발 발바닥', '측정할 기준점'],
  },
  widthRatio: {
    label: '너비 비율',
    points: [
      '측정 부위 왼쪽 끝',
      '측정 부위 오른쪽 끝',
      '기준 너비 왼쪽 끝',
      '기준 너비 오른쪽 끝',
    ],
  },
  shoulderSlope: { label: '어깨 기울기', points: ['목 밑점', '어깨뼈 끝'] },
  profileOffset: {
    label: '측면 외곽 돌출 / 머리 높이',
    points: ['돌출된 외곽', '비교할 몸통 외곽', '두개골 윗점', '턱 끝'],
  },
} as const;
export type MeasurementMode = keyof typeof measurementModes;
export type MeasurementPoint = { x: number; y: number };
const point = z
  .object({ x: z.number().finite().min(0).max(1), y: z.number().finite().min(0).max(1) })
  .strict();
export const measurementSchema = z
  .object({
    id: z.string().min(1).max(100),
    fileId: z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/),
    label: z.string().trim().min(1).max(300),
    mode: z.enum(['headCount', 'widthToHeight', 'verticalPosition', 'widthRatio', 'shoulderSlope', 'profileOffset']),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    points: z.array(point).min(2).max(4),
    landmarksVisible: z.literal(true),
    view: z.enum(MEASUREMENT_VIEWS).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.mode === 'profileOffset' && !['left', 'right', 'side'].includes(value.view ?? ''))
      ctx.addIssue({ code: 'custom', message: '외곽 돌출은 측면 시점에서만 측정하세요.' });
    if (
      value.points.length !== measurementModes[value.mode].points.length ||
      measure(value) === null
    )
      ctx.addIssue({ code: 'custom', message: '기준점 개수·순서·거리를 확인하세요.' });
  });
export type CharacterMeasurement = z.infer<typeof measurementSchema>;

/** 사진 평면에 표시한 점으로만 계산합니다. 가려진 해부 구조나 원근 보정값을 추정하지 않습니다. */
export function measure(input: {
  mode: MeasurementMode;
  width: number;
  height: number;
  points: MeasurementPoint[];
}): number | null {
  if (input.points.length !== measurementModes[input.mode].points.length) return null;
  const [a, b, c, d] = input.points;
  if (input.mode === 'widthToHeight')
    return b.x > a.x && d.y > c.y
      ? ((b.x - a.x) * input.width) / ((d.y - c.y) * input.height)
      : null;
  if (input.mode === 'headCount') return b.y > a.y && c.y > b.y ? (c.y - a.y) / (b.y - a.y) : null;
  if (input.mode === 'verticalPosition')
    return b.y > a.y && c.y >= a.y && c.y <= b.y ? (c.y - a.y) / (b.y - a.y) : null;
  if (input.mode === 'widthRatio') return b.x > a.x && d.x > c.x ? (b.x - a.x) / (d.x - c.x) : null;
  if (input.mode === 'profileOffset')
    return d.y > c.y && a.x !== b.x
      ? (Math.abs(a.x - b.x) * input.width) / ((d.y - c.y) * input.height)
      : null;
  const dx = Math.abs(b.x - a.x) * input.width;
  const dy = (b.y - a.y) * input.height;
  return dx > 0 ? (Math.atan2(dy, dx) * 180) / Math.PI : null;
}
