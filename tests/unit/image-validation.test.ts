import { expect, test } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { ImageStore } from '../../server/images.ts';
import { createApp } from '../../server/app.ts';

test('손상 이미지는 저장하지 않고 정상 PNG·JPEG·WebP는 원본 그대로 보존한다', async () => {
  const root = resolve(tmpdir());
  const directory = mkdtempSync(join(root, 'assetprompter-images-'));
  const images = new ImageStore(directory);
  const app = createApp(undefined, images);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((done) => server.once('listening', done));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}/api/images`;
    const png = readFileSync('public/ui/panel-border-001.png');
    const samples = [
      { bytes: png, mime: 'image/png' },
      { bytes: await sharp(png).jpeg().toBuffer(), mime: 'image/jpeg' },
      { bytes: await sharp(png).webp().toBuffer(), mime: 'image/webp' },
    ];
    const upload = (bytes: Buffer, mime: string) =>
      fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': mime },
        body: new Uint8Array(bytes),
      });
    // 코드 리뷰에서 통과했던 동일한 24바이트 입력입니다.
    expect((await upload(png.subarray(0, 24), 'image/png')).status).toBe(400);
    expect(readdirSync(directory)).toEqual([]);
    for (const { bytes, mime } of samples) {
      const response = await upload(bytes, mime);
      expect(response.status).toBe(200);
      const image = await response.json();
      expect(image).toMatchObject({ mime, width: 48, height: 48 });
      expect(Buffer.from(await (await fetch(`${base}/${image.fileId}`)).arrayBuffer())).toEqual(
        bytes,
      );
      expect((await (await upload(bytes, mime)).json()).fileId).toBe(image.fileId);
      const count = readdirSync(directory).length;
      expect((await upload(bytes.subarray(0, Math.floor(bytes.length / 2)), mime)).status).toBe(
        400,
      );
      expect(readdirSync(directory)).toHaveLength(count);
    }
    expect(readdirSync(directory)).toHaveLength(3);
  } finally {
    await new Promise<void>((done, reject) =>
      server.close((error) => (error ? reject(error) : done())),
    );
    for (const key of ['store', 'characters', 'costumes', 'guides', 'scenes'])
      app.locals[key].close();
    assert.ok(directory.startsWith(root + sep));
    rmSync(directory, { recursive: true, force: true });
  }
});
