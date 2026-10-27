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
