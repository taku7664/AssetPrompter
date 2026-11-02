import { expect, test } from 'vitest';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join, sep } from 'node:path';
import { createApp } from '../../server/app.ts';
import { SceneStore } from '../../server/scenes.ts';
import { ImageStore } from '../../server/images.ts';
import { sceneSchema } from '../../src/core/scene.ts';

test('편집 분기의 중복 보완은 제출을 막고 수정본·과거 버전·검수 목표를 보존한다', async () => {
  const cache = resolve('.cache');
  mkdirSync(cache, { recursive: true });
  const directory = mkdtempSync(join(cache, 'backend-edit-'));
  const scenes = new SceneStore(join(directory, 'scenes.sqlite'));
  const images = new ImageStore(join(directory, 'images'));
  const image = await images.save(readFileSync('public/ui/panel-border-001.png'), '검사용 이미지');
  const app = createApp(undefined, images, undefined, undefined, undefined, scenes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((done) => server.once('listening', done));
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
    const scene = sceneSchema.parse({
      schemaVersion: 1,
      id: 'original',
      name: '원본',
      goal: '나무 한 그루',
      subjects: [],
      assets: [],
      guides: [],
      relations: [],
    });
    expect((await post('/scenes', { draft: scene, revision: 0 })).status).toBe(201);
    const parent = await (await post('/scenes/original/runs', { revision: 1 })).json();
    expect(
      (
        await post(`/scene-runs/${parent.id}/submission`, {
          prompt: parent.prompt,
          fileIds: [],
          service: '격리 검사',
          model: '',
          note: '',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(`/scene-runs/${parent.id}/outcome`, {
          status: 'images',
          fileIds: [image.fileId],
          note: '',
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post(`/scene-runs/${parent.id}/reviews`, {
          revision: 0,
          review: {
            candidateFileId: image.fileId,
            referenceFileIds: [],
            items: [
              {
                targetId: 'goal',
                input: 'present',
                verdict: 'mismatch',
                region: '전체',
                observation: '검사용 불일치',
                nextChange: '가지 수 유지',
              },
            ],
            note: '',
          },
        })
      ).status,
    ).toBe(201);
    const branch = await (
      await post(`/scene-runs/${parent.id}/branch`, { candidateFileId: image.fileId })
    ).json();
    branch.goal = '색상만 변경';
    branch.editBranch.preserve = '가지 수 유지\n나무 위치 유지';
    branch.editBranch.confirmed = true;
    const followup = {
      id: 'same',
      runId: parent.id,
      reviewRevision: 1,
      targetId: 'goal',
      instruction: '가지 수 유지',
      included: true,
    };
    branch.reviewFollowups = [followup, { ...followup, instruction: '나무 위치 유지' }];
    expect((await post('/scenes', { draft: branch, revision: 0 })).status).toBe(201);
    const preview = await (await post('/scene-preview', { draft: branch })).json();
    expect(preview.ok).toBe(false);
    expect(preview.errors.join('\n')).toContain('중복');
    expect((await post(`/scenes/${branch.id}/runs`, { revision: 1 })).status).toBe(400);
    expect(scenes.runs(branch.id)).toHaveLength(0);
    branch.reviewFollowups[1].id = 'second';
    expect((await post('/scenes', { draft: branch, revision: 1 })).status).toBe(201);
    expect((await post('/scenes', { draft: branch, revision: 1 })).status).toBe(409);
    const prepared = await post(`/scenes/${branch.id}/runs`, { revision: 2 });
    expect(prepared.status).toBe(201);
    const run = await prepared.json();
    expect(run.images.map((i: { fileId: string }) => i.fileId)).toEqual([image.fileId]);
    expect(run.prompt).toContain('가지 수 유지');
    expect(run.prompt).toContain('나무 위치 유지');
    expect(new Set(run.reviewTargets.map((t: { id: string }) => t.id)).size).toBe(
      run.reviewTargets.length,
    );
    const reopened = new SceneStore(join(directory, 'scenes.sqlite'));
    try {
      expect(reopened.load(branch.id, 1)!.draft.reviewFollowups!.map((f) => f.id)).toEqual([
        'same',
        'same',
      ]);
      expect(reopened.load(branch.id, 2)!.draft).toEqual(branch);
      expect(reopened.run(run.id)!.prompt).toBe(run.prompt);
      expect(reopened.load('original')!.draft).toEqual(scene);
    } finally {
      reopened.close();
    }
  } finally {
    await new Promise<void>((done, reject) =>
      server.close((error) => (error ? reject(error) : done())),
    );
    for (const key of ['store', 'characters', 'costumes', 'guides', 'scenes'])
      app.locals[key].close();
    assert.ok(directory.startsWith(cache + sep), '검사 폴더 범위 확인 실패');
    rmSync(directory, { recursive: true, force: true });
  }
});
