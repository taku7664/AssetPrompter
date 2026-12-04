import { expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { ImageStore } from '../../server/images.ts';

it('원본의 지정 픽셀을 그대로 잘라 저장하고 원본을 보존하며 범위 밖 요청은 거부한다', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'guide-crop-'));
  try {
    const store = new ImageStore(directory);
    const pixels = Buffer.from(Array.from({ length: 8 * 6 * 3 }, (_, i) => i % 256));
    const source = await sharp(pixels, { raw: { width: 8, height: 6, channels: 3 } })
      .png()
      .toBuffer();
    const original = await store.save(source, '원본');
    const cropped = await store.crop(original.fileId, { left: 2, top: 1, width: 3, height: 4 });
    const actual = await sharp(store.path(cropped.fileId)!).raw().toBuffer();
    const expected = Buffer.concat(
      Array.from({ length: 4 }, (_, y) =>
        pixels.subarray(((y + 1) * 8 + 2) * 3, ((y + 1) * 8 + 5) * 3),
      ),
    );
    expect(actual).toEqual(expected);
    expect(readFileSync(store.path(original.fileId)!)).toEqual(source);
    await expect(
      store.crop(original.fileId, { left: 7, top: 0, width: 2, height: 1 }),
    ).rejects.toThrow('범위');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
