import { expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createApp } from '../../server/app.ts';
import { ImageStore } from '../../server/images.ts';
import { CharacterStore } from '../../server/characters.ts';
import { Store } from '../../server/store.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';
import { viewAreasFromSpans } from '../../src/core/character-view-crops.ts';
import { measurementSchema } from '../../src/core/character-measurements.ts';
import { completeBodyFixture } from '../character-fixture.ts';

it('인물 구간으로 시점 영역과 같은 크기의 캔버스를 정하고, 구간이 모자라면 임의로 나누지 않는다', () => {
  const views = ['front', 'left', 'back', 'right'] as const;
  // 기사 4면도에서 잰 구간입니다. 정면·후면은 넓고 측면은 좁습니다.
  const knight = viewAreasFromSpans(
    { width: 1672, height: 941 },
    [
      [24, 577],
      [610, 755],
      [821, 1376],
      [1435, 1580],
    ],
    views,
  );
  expect(knight.parts.map((p) => [p.view, p.area.left, p.area.width])).toEqual([
    ['front', 24, 554],
    ['left', 610, 146],
    ['back', 821, 556],
    ['right', 1435, 146],
  ]);
  expect(knight.canvas).toEqual({ width: 941, height: 941 });
  // 본체에서 살짝 떨어진 조각은 가까운 인물에 붙이고 점 같은 구간은 버립니다.
  const noisy = viewAreasFromSpans(
    { width: 1000, height: 400 },
    [
      [10, 200],
      [203, 230],
      [300, 400],
      [450, 451],
      [500, 700],
      [800, 950],
    ],
    views,
  );
  expect(noisy.parts.map((p) => [p.area.left, p.area.width])).toEqual([
    [10, 221],
    [300, 101],
    [500, 201],
    [800, 151],
  ]);
  expect(() =>
    viewAreasFromSpans(
      { width: 1000, height: 400 },
      [
        [10, 480],
        [520, 990],
      ],
      views,
    ),
  ).toThrow('직접 고르세요');
});

it('측면 돌출 측정은 좌측면·우측면에서만 받는다', () => {
  const measurement = {
    id: 'm',
    fileId: 'a'.repeat(64) + '.png',
    label: '가슴 돌출',
    mode: 'profileOffset' as const,
    width: 100,
    height: 100,
    points: [
      { x: 0.6, y: 0.3 },
      { x: 0.5, y: 0.4 },
      { x: 0.5, y: 0.1 },
      { x: 0.5, y: 0.2 },
    ],
    landmarksVisible: true as const,
  };
  expect(measurementSchema.safeParse({ ...measurement, view: 'left' }).success).toBe(true);
  expect(measurementSchema.safeParse({ ...measurement, view: 'right' }).success).toBe(true);
  expect(measurementSchema.safeParse({ ...measurement, view: 'front' }).success).toBe(false);
});

it('결과 4면도를 인물별로 같은 크기로 잘라 저장하고 한 시점만 다시 자를 수 있으며 원본은 그대로 둔다', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'view-crops-'));
  const images = new ImageStore(directory);
  const characters = new CharacterStore(':memory:');
  const app = createApp(new Store(':memory:'), images, characters);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('서버 주소 없음');
  const url = `http://127.0.0.1:${address.port}/api`;
  const post = async (path: string, body: unknown) => {
    const response = await fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    // 흰 배경에 너비가 다른 색 막대 네 개를 둔 60×10 합성 이미지입니다. 실제 생성 결과가 아닙니다.
    const colors = [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 0],
    ];
    const blocks = [
      [2, 13],
      [18, 21],
      [26, 41],
      [48, 51],
    ];
    const white = [255, 255, 255];
    const colorAt = (x: number) => {
      const index = blocks.findIndex(([start, end]) => x >= start && x <= end);
      return index < 0 ? white : colors[index];
    };
    const sheetBytes = await sharp(
      Buffer.from(
        Array.from({ length: 10 }, () =>
          Array.from({ length: 60 }, (_, x) => colorAt(x)).flat(),
        ).flat(),
      ),
      { raw: { width: 60, height: 10, channels: 3 } },
    )
      .png()
      .toBuffer();
    const sheet = await images.save(sheetBytes, '합성 4면도');
    const draft = completeBodyFixture(
      newCharacterProduction({
        schemaVersion: 1,
        id: 'crop-case',
        name: '자르기 검사',
        sections: [...CHARACTER_SECTIONS],
        fields: [],
        images: [{ id: 'source', fileId: sheet.fileId, role: '원본', ignore: '의상' }],
        options: { ...CHARACTER_OUTPUT_DEFAULTS },
      }),
    );
    expect((await post('/characters', { draft, revision: 0 })).status).toBe(200);
    const { run } = (await post('/characters/crop-case/runs', { revision: 1 })).body;
    expect((await fetch(`${url}/character-runs/${run.id}/view-crops`)).status).toBe(404);
    await post(`/character-runs/${run.id}/submission`, {
      prompt: run.prompt,
      fileIds: [sheet.fileId],
      service: '검사',
      model: '',
      note: '',
    });
    await post(`/character-runs/${run.id}/outcome`, {
      status: 'images',
      fileIds: [sheet.fileId],
      note: '',
    });
    const split = await post(`/character-runs/${run.id}/view-crops`, {
      sourceFileId: sheet.fileId,
    });
    expect(split.status).toBe(201);
    expect(split.body.views).toEqual(['front', 'left', 'back', 'right']);
    expect(split.body.crops.map((c: { view: string }) => c.view)).toEqual([
      'front',
      'left',
      'back',
      'right',
    ]);
    // 가장 넓은 막대(16)에 맞춘 16×16 조각 네 장입니다. 막대는 가운데에 있고 나머지는 배경색입니다.
    const pixel = (data: Buffer, width: number, x: number, y: number) => [
      ...data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3),
    ];
    for (const [index, crop] of split.body.crops.entries()) {
      const { data, info } = await sharp(images.path(crop.fileId)!)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([16, 16]);
      expect(crop.area).toEqual({
        left: blocks[index][0],
        top: 0,
        width: blocks[index][1] - blocks[index][0] + 1,
        height: 10,
      });
      expect(pixel(data, 16, 8, 8)).toEqual(colors[index]);
      expect(pixel(data, 16, 8, 0)).toEqual(white);
      expect(pixel(data, 16, 8, 15)).toEqual(white);
      // 옆 인물의 색이 섞이지 않습니다.
      for (let x = 0; x < 16; x++)
        expect([colors[index], white]).toContainEqual(pixel(data, 16, x, 8));
    }
    // 좌측면만 직접 고른 영역으로 다시 자릅니다. 직접 고른 조각은 크기를 맞추지 않습니다.
    const again = await post(`/character-runs/${run.id}/view-crops`, {
      sourceFileId: sheet.fileId,
      view: 'left',
      area: { left: 16, top: 0, width: 8, height: 10 },
    });
    expect(again.status).toBe(201);
    expect(again.body.crops).toHaveLength(4);
    const left = again.body.crops.find((c: { view: string }) => c.view === 'left');
    expect(left.area.left).toBe(16);
    const recut = await sharp(images.path(left.fileId)!)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([recut.info.width, recut.info.height]).toEqual([8, 10]);
    expect(pixel(recut.data, 8, 0, 0)).toEqual(white);
    expect(pixel(recut.data, 8, 2, 0)).toEqual(colors[1]);
    // 작업실과 무관한 공용 나누기도 같은 결과를 냅니다.
    const shared = await post('/view-split', {
      fileId: sheet.fileId,
      views: ['front', 'left', 'back', 'right'],
    });
    expect(shared.status).toBe(201);
    expect(shared.body.canvas).toEqual({ width: 16, height: 16 });
    expect(shared.body.crops.map((c: { view: string }) => c.view)).toEqual([
      'front',
      'left',
      'back',
      'right',
    ]);
    // 인물이 붙어 빈 구간이 없으면 임의로 나누지 않고 사유를 알립니다.
    const joined = await images.save(
      await sharp({ create: { width: 40, height: 10, channels: 3, background: '#203040' } })
        .png()
        .toBuffer(),
      '붙은 이미지',
    );
    const refused = await post('/view-split', {
      fileId: joined.fileId,
      views: ['front', 'left', 'back', 'right'],
    });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toContain('직접 고르세요');
    expect(
      (
        await post(`/character-runs/${run.id}/view-crops`, {
          sourceFileId: 'f'.repeat(64) + '.png',
        })
      ).status,
    ).toBe(404);
    expect(readFileSync(images.path(sheet.fileId)!)).toEqual(sheetBytes);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    characters.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
