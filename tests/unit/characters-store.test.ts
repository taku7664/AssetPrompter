import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CharacterStore } from '../../server/characters.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { createApp } from '../../server/app.ts';

function draft() {
  return newCharacterProduction({
    schemaVersion: 1,
    id: 'character',
    name: '저장 검사',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
}
it('미완성 작업도 저장·재열기하고 이전 버전과 충돌 내용을 보존한다', () => {
  const directory = mkdtempSync(join(tmpdir(), 'asset-character-'));
  const path = join(directory, 'characters.sqlite');
  let store = new CharacterStore(path);
  try {
    const first = draft();
    expect(store.save(first, 0)?.revision).toBe(1);
    const second = structuredClone(first);
    second.garment = '작업별 복장';
    expect(store.save(second, 1)?.revision).toBe(2);
    expect(store.save(first, 1)).toBeNull();
    expect(store.load(first.character.id, 1)?.draft.garment).toBe(first.garment);
    expect(store.load(first.character.id, 1)?.latestRevision).toBe(2);
    expect(store.versions(first.character.id).map((v) => v.revision)).toEqual([2, 1]);
    store.close();
    store = new CharacterStore(path);
    expect(store.load(first.character.id)?.draft).toEqual(second);
    expect(store.list()).toHaveLength(1);
    expect(store.load('missing')).toBeNull();
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
it('API에서 버전 충돌·파일 없는 미리보기·잘못된 입력을 구분한다', async () => {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('서버 주소 없음');
  const url = `http://127.0.0.1:${address.port}`;
  const post = (path: string, body: unknown) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    expect((await post('/api/characters', { draft: draft(), revision: 0 })).status).toBe(200);
    expect((await post('/api/characters', { draft: draft(), revision: 0 })).status).toBe(409);
    const preview = await (await post('/api/characters/preview', { draft: draft() })).json();
    expect(preview.ok).toBe(false);
    expect(preview.errors.join()).toContain('참조 이미지');
    expect((await post('/api/characters', { draft: {}, revision: 1 })).status).toBe(400);
    expect((await fetch(url + '/api/characters/character?revision=1')).status).toBe(200);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    app.locals.store.close();
    app.locals.characters.close();
  }
});
