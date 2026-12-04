import { expect, it } from 'vitest';
import { measure, measurementSchema } from '../../src/core/character-measurements.ts';

it('등신·세로 위치·너비는 같은 축의 거리로 계산하며 사선 길이로 바꾸지 않는다', () => {
  expect(
    measure({
      mode: 'headCount',
      width: 1000,
      height: 2000,
      points: [
        { x: 0.3, y: 0.1 },
        { x: 0.5, y: 0.2 },
        { x: 0.4, y: 0.9 },
      ],
    }),
  ).toBeCloseTo(8);
  expect(
    measure({
      mode: 'verticalPosition',
      width: 1000,
      height: 2000,
      points: [
        { x: 0.3, y: 0.1 },
        { x: 0.4, y: 0.9 },
        { x: 0.7, y: 0.5 },
      ],
    }),
  ).toBeCloseTo(0.5);
  expect(
    measure({
      mode: 'widthRatio',
      width: 1000,
      height: 2000,
      points: [
        { x: 0.2, y: 0.4 },
        { x: 0.6, y: 0.4 },
        { x: 0.3, y: 0.1 },
        { x: 0.5, y: 0.1 },
      ],
    }),
  ).toBeCloseTo(2);
});
it('기울기는 이미지 가로세로 크기를 반영하고 기준점 오류는 거부한다', () => {
  expect(
    measure({
      mode: 'widthToHeight',
      width: 1000,
      height: 2000,
      points: [
        { x: 0.2, y: 0.1 },
        { x: 0.4, y: 0.1 },
        { x: 0.3, y: 0 },
        { x: 0.3, y: 1 },
      ],
    }),
  ).toBeCloseTo(0.1);
  expect(
    measure({
      mode: 'shoulderSlope',
      width: 2000,
      height: 1000,
      points: [
        { x: 0.2, y: 0.3 },
        { x: 0.3, y: 0.5 },
      ],
    }),
  ).toBeCloseTo(45);
  const invalid = {
    id: 'm',
    fileId: 'a'.repeat(64) + '.png',
    label: '검사',
    mode: 'headCount',
    width: 200,
    height: 100,
    landmarksVisible: true,
    points: [
      { x: 0.5, y: 0.1 },
      { x: 0.5, y: 0.1 },
      { x: 0.5, y: 0.9 },
    ],
  };
  expect(measurementSchema.safeParse(invalid).success).toBe(false);
  expect(
    measurementSchema.safeParse({
      ...invalid,
      points: [
        { x: 0.5, y: 0.1 },
        { x: 0.5, y: 0.2 },
        { x: 1.2, y: 0.9 },
      ],
    }).success,
  ).toBe(false);
  expect(measurementSchema.safeParse({ ...invalid, landmarksVisible: false }).success).toBe(false);
});
it('측면 외곽 돌출은 수평 픽셀 차이를 머리 높이로 나누고 측면만 허용한다', () => {
  const measurement = {
    id: 'profile',
    fileId: 'a'.repeat(64) + '.png',
    label: '가슴 앞 외곽 / 가슴 아래 몸통 앞 외곽',
    mode: 'profileOffset' as const,
    view: 'side' as const,
    width: 1000,
    height: 2000,
    landmarksVisible: true as const,
    points: [
      { x: 0.60, y: 0.4 },
      { x: 0.55, y: 0.5 },
      { x: 0.4, y: 0.1 },
      { x: 0.4, y: 0.2 },
    ],
  };
  expect(measure(measurement)).toBeCloseTo(0.25);
  expect(measurementSchema.safeParse(measurement).success).toBe(true);
  expect(measurementSchema.safeParse({ ...measurement, view: 'quarter' }).success).toBe(false);
  expect(measure({ ...measurement, points: [measurement.points[0], measurement.points[1], measurement.points[2], measurement.points[2]] })).toBeNull();
});
