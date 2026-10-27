import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SceneStore } from '../../server/scenes.ts';
import { CharacterStore } from '../../server/characters.ts';
import { CostumeStore } from '../../server/costumes.ts';
import { WeightedGuideStore } from '../../server/weighted-guides.ts';
import { type Scene } from '../../src/core/scene.ts';
import { characterExport } from '../../src/core/character-export.ts';
import { createApp } from '../../server/app.ts';

it('조합 API에서 저장·미리보기·제출 준비·실제 기록·HTML 내보내기를 연결한다', async () => {
  const s = setup();
  const scenes = new SceneStore(':memory:');
  const app = createApp(
    undefined,
    undefined,
    s.stores.characters,
    s.stores.costumes,
    s.stores.guides,
    scenes,
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('서버 주소 없음');
  const base = `http://127.0.0.1:${address.port}/api`;
  const post = (path: string, body: unknown) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    const catalog = await (await fetch(base + '/scene-sources')).json();
    expect(catalog.assets).toEqual([]);
    expect(catalog.guides[0].draft.text).toBe('{{watercolor}}');
    expect(catalog.guides[0].reasons).toEqual([]);
    expect(
      (
        await fetch(base + '/scene-sources', {
          headers: { Origin: 'https://example.com' },
        })
      ).status,
    ).toBe(403);
    expect(
      (await fetch(base + '/scenes', { headers: { Origin: 'https://example.com' } })).status,
    ).toBe(403);
    expect((await post('/scenes', { draft: s.scene, revision: 0 })).status).toBe(201);
    expect((await post('/scenes', { draft: s.scene, revision: 0 })).status).toBe(409);
    const preview = await (await post('/scene-preview', { draft: s.scene })).json();
    expect(preview.ok).toBe(true);
    const preparedResponse = await post('/scenes/scene/runs', { revision: 1 });
    expect(preparedResponse.status).toBe(201);
    const run = await preparedResponse.json();
    expect(run.prompt).toBe(preview.prompt);
    expect((await fetch(`${base}/scene-runs/${run.id}/export?mode=submitted`)).status).toBe(400);
    const preparedHtml = await fetch(`${base}/scene-runs/${run.id}/export?mode=prepared`);
    expect(preparedHtml.headers.get('content-disposition')).toContain('attachment');
    expect(await preparedHtml.text()).toContain('watercolor');
    expect(
      (await post(`/scene-runs/${run.id}/outcome`, { status: 'no_image', reason: '미제출' }))
        .status,
    ).toBe(400);
    const submission = {
      prompt: '실제 수정 문구',
      fileIds: [],
      service: '수동 검사',
      model: '',
      note: '',
    };
    expect((await post(`/scene-runs/${run.id}/submission`, submission)).status).toBe(200);
    expect((await post(`/scene-runs/${run.id}/submission`, submission)).status).toBe(400);
    expect(
      (
        await post(`/scene-runs/${run.id}/outcome`, {
          status: 'no_image',
          reason: '서비스 응답 없음',
        })
      ).status,
    ).toBe(200);
    expect(
      await (await fetch(`${base}/scene-runs/${run.id}/export?mode=submitted`)).text(),
    ).toContain('실제 수정 문구');
    const restored = await (await fetch(`${base}/scene-runs/${run.id}`)).json();
    expect(restored.prompt).toBe(run.prompt);
    expect(restored.outcome.status).toBe('no_image');
    const retry = await (await fetch(`${base}/scene-runs/${run.id}/retry`)).json();
    expect(retry.retryOf).toBe(run.id);
    expect((await (await fetch(base + '/scenes')).json()).length).toBe(1);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    scenes.close();
    s.close();
    app.locals.store.close();
  }
});

function setup() {
  const stores = {
    characters: new CharacterStore(':memory:'),
    costumes: new CostumeStore(':memory:'),
    guides: new WeightedGuideStore(':memory:'),
  };
  const guide = {
    schemaVersion: 1,
    id: 'g',
    name: '스타일',
    kind: 'style',
    text: '{{watercolor}}',
    target: '장면 전체',
    supplement: '',
    references: [],
  };
  stores.guides.save(guide, 0);
  const scene: Scene = {
    schemaVersion: 1,
    id: 'scene',
    name: '수채화 풍경',
    goal: '나무 한 그루',
    maxCharacters: 3000,
    subjects: [],
    assets: [],
    guides: [
      { id: 'g1', guideId: 'g', revision: 1, sceneWide: true, subjectIds: [], reviewed: true },
    ],
    relations: [],
  };
  return {
    stores,
    scene,
    guide,
    close: () => {
      stores.characters.close();
      stores.costumes.close();
      stores.guides.close();
    },
  };
}

it('조합 저장 충돌을 막고 과거 버전과 준비 당시 문구·옵션을 재열기 후에도 유지한다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scene-store-'));
  const path = join(dir, 'scenes.sqlite');
  let store = new SceneStore(path);
  const s = setup();
  try {
    expect(store.save(s.scene, 0)?.revision).toBe(1);
    const run = store.prepare('scene', 1, s.stores, new Set());
    expect(run.images).toEqual([]);
    expect(run.maxCharacters).toBe(3000);
    expect(store.save({ ...s.scene, goal: '다른 목표' }, 0)).toBeNull();
    store.save({ ...s.scene, goal: '다른 목표' }, 1);
    s.stores.guides.save({ ...s.guide, text: 'oil painting' }, 1);
    store.close();
    store = new SceneStore(path);
    expect(store.run(run.id)).toEqual(run);
    expect(store.run(run.id)?.prompt).toContain('{{watercolor}}');
    expect(store.load('scene', 1)?.draft).toEqual(s.scene);
    expect(store.load('scene')?.draft.goal).toBe('다른 목표');
    expect(store.versions('scene')).toHaveLength(2);
    expect(store.list()).toHaveLength(1);
    const retry = store.retry(run.id);
    expect(retry.id).not.toBe('scene');
    expect(retry.goal).toBe('나무 한 그루');
    expect(retry.basedOn).toEqual({ sceneId: 'scene', revision: 1 });
    expect(retry.retryOf).toBe(run.id);
    expect(retry.guides[0].revision).toBe(1);
  } finally {
    store.close();
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it('실제 제출과 결과를 한 번씩 별도로 기록하고 준비 문구를 덮어쓰지 않는다', () => {
  const store = new SceneStore(':memory:');
  const s = setup();
  const image = `${'a'.repeat(64)}.png`;
  try {
    store.save(s.scene, 0);
    const prepared = store.prepare('scene', 1, s.stores, new Set());
    expect(() =>
      store.outcome(prepared.id, { status: 'no_image', reason: '미제출' }, new Set()),
    ).toThrow('실제 제출');
    const submission = {
      prompt: '외부에서 수정한 실제 문구',
      fileIds: [] as string[],
      service: '수동 기록',
      model: '사용자가 적은 모델',
      note: '첨부 없이 실제 제출',
    };
    expect(() => store.submit(prepared.id, { ...submission, fileIds: [image] }, new Set())).toThrow(
      '실제 첨부',
    );
    const submitted = store.submit(prepared.id, submission, new Set());
    expect(submitted.prompt).toBe(prepared.prompt);
    expect(submitted.submission?.promptSha256).not.toBe(prepared.promptSha256);
    expect(() => store.submit(prepared.id, submission, new Set())).toThrow('이미 기록');
    expect(() =>
      store.outcome(prepared.id, { status: 'images', fileIds: [image], note: '' }, new Set()),
    ).toThrow('결과 파일');
    store.outcome(
      prepared.id,
      { status: 'images', fileIds: [image], note: '검수 전 후보' },
      new Set([image]),
    );
    expect(() =>
      store.outcome(prepared.id, { status: 'no_image', reason: '덮어쓰기' }, new Set()),
    ).toThrow('이미 기록');
    const run = store.run(prepared.id)!;
    expect(run.snapshot).toEqual(prepared.snapshot);
    expect(run.report).toEqual(prepared.report);
    expect(store.retry(run.id).assets).toEqual([]);
    expect(characterExport(run, 'submitted', new Map())).toContain(submission.prompt);
    expect(characterExport(run, 'prepared', new Map())).toContain('watercolor');
  } finally {
    store.close();
    s.close();
  }
});

it('미완성 조합은 저장하되 제출 준비 실패 시 실행 기록을 만들지 않는다', () => {
  const store = new SceneStore(':memory:');
  const s = setup();
  try {
    store.save({ ...s.scene, goal: '' }, 0);
    expect(() => store.prepare('scene', 1, s.stores, new Set())).toThrow('목표');
    expect(store.runs('scene')).toEqual([]);
    store.save({ ...s.scene, maxCharacters: 1 }, 1);
    expect(() => store.prepare('scene', 2, s.stores, new Set())).toThrow('분량');
    expect(store.runs('scene')).toEqual([]);
    store.save(s.scene, 2);
    const run = store.prepare('scene', 3, s.stores, new Set());
    store.submit(
      run.id,
      { prompt: run.prompt, fileIds: [], service: '기능 검사', model: '', note: '' },
      new Set(),
    );
    const outcome = store.outcome(
      run.id,
      { status: 'no_image', reason: '이미지가 반환되지 않음' },
      new Set(),
    );
    expect(outcome.outcome?.status).toBe('no_image');
  } finally {
    store.close();
    s.close();
  }
});
