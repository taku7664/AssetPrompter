import { afterEach, expect, test } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../../server/store.ts';
import { makeTag } from '../../src/core/model.ts';

const stores: Store[] = [];
afterEach(() => {
  for (const store of stores.splice(0)) store.close();
});
test('같은 버전을 읽은 두 창이 서로 덮어쓰지 않는다', () => {
  const store = new Store(':memory:');
  stores.push(store);
  const { work, revision } = store.getDraft();
  expect(store.putDraft({ ...work, name: '첫 창' }, revision)).toBe(1);
  expect(store.putDraft({ ...work, name: '다른 창' }, revision)).toBe(null);
  expect(store.getDraft().work.name).toBe('첫 창');
});
test('디스크 저장 후 다시 열어도 조건과 이름 붙인 작업을 복원한다', () => {
  const directory = mkdtempSync(join(tmpdir(), 'assetprompter-store-'));
  const path = join(directory, 'test.sqlite');
  let store = new Store(path);
  try {
    const { work, revision } = store.getDraft();
    const tag = makeTag('wings', 'scene', 'body');
    tag.enabled = false;
    tag.required = true;
    tag.details = { count: 2, side: 'pair', attachment: '등', value: null, unit: '' };
    work.tags = [tag];
    work.name = '복원 검증';
    store.putDraft(work, revision);
    store.saveWork(work);
    store.close();
    store = new Store(path);
    expect(store.getDraft().work).toEqual(work);
    expect(store.getWork(work.id)).toEqual(work);
    expect(store.listWorks()).toHaveLength(1);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
