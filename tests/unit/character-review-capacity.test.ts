import { completeBodyFixture } from '../character-fixture.ts';
import { expect, test } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import assert from 'node:assert/strict';
import { createApp } from '../../server/app.ts';
import { ImageStore } from '../../server/images.ts';
import { CHARACTER_OUTPUT_DEFAULTS } from '../../src/core/character.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { characterReviewTargets } from '../../src/core/character-review-targets.ts';

test('191개 필수 조건의 236개 검수 목표를 누락 없이 저장·채택하며 중복과 미검수는 거절한다', async () => {
  const root = resolve(tmpdir());
  const directory = mkdtempSync(join(root, 'assetprompter-review-'));
  const images = new ImageStore(directory);
  const app = createApp(undefined, images);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((done) => server.once('listening', done));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}/api`;
    const post = (path: string, body: unknown) =>
      fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const image = await images.save(readFileSync('public/ui/panel-border-001.png'), 'valid');
    const draft = newCharacterProduction({
      schemaVersion: 1,
      id: 'many-fields',
      name: 'review limit',
      sections: ['출력', '참조', '고유 특징'],
      images: [{ id: 'ref', fileId: image.fileId, role: 'reference', ignore: '' }],
      options: { ...CHARACTER_OUTPUT_DEFAULTS },
      fields: Array.from({ length: 191 }, (_, i) => ({
        id: `f${i}`,
        section: '고유 특징',
        label: `feature ${i}`,
        scope: 'character',
        unit: '',
        original: { state: 'value', value: `mark ${i}` },
        evidence: [{ imageId: 'ref', region: 'whole' }],
        candidates: [],
        acceptedId: null,
        included: true,
        required: true,
        critical: false,
        delivery: 'text',
        rangeMode: 'range',
        chosenValue: null,
        unresolvedAction: '',
        derived: null,
      })),
    });
    completeBodyFixture(draft);
    expect((await post('/characters', { draft, revision: 0 })).status).toBe(200);
    const prepared = await post('/characters/many-fields/runs', { revision: 1 });
    expect(prepared.status).toBe(201);
    const { run } = await prepared.json();
    expect(
      (
        await post(`/character-runs/${run.id}/submission`, {
          prompt: run.prompt,
          fileIds: [image.fileId],
          service: 'probe',
          model: '',
          note: '',
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await post(`/character-runs/${run.id}/outcome`, {
          status: 'images',
          fileIds: [image.fileId],
          note: '',
        })
      ).status,
    ).toBe(201);
    const targets = characterReviewTargets(draft);
    expect(targets).toHaveLength(236);
    const review = {
      candidateFileId: image.fileId,
      referenceFileIds: [image.fileId],
      note: '',
      items: targets.map((t, i) => ({
        id: `r${i}`,
        requirementId: t.id,
        label: t.label,
        target: t.target,
        inputConfirmed: true,
        inputMissing: false,
        region: 'whole',
        verdict: 'match',
        observation: 'test fixture',
      })),
    };
    const path = `/character-runs/${run.id}`;
    expect((await post(`${path}/reviews`, { revision: 0, review })).status).toBe(201);
    const saved = await (await fetch(base + path + '/reviews')).json();
    expect(saved[0].items).toEqual(review.items);
    expect(
      (
        await post(`${path}/decisions`, {
          revision: 0,
          decision: {
            reviewRevision: 1,
            status: 'accepted',
            reason: '검증용 관찰 기록',
          },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await post(`${path}/reviews`, {
          revision: 1,
          review: {
            ...review,
            items: [...review.items, { ...review.items[0], id: 'duplicate-target' }],
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(`${path}/reviews`, {
          revision: 1,
          review: {
            ...review,
            items: review.items.slice(0, -1),
          },
        })
      ).status,
    ).toBe(201);
    const incomplete = await post(`${path}/decisions`, {
      revision: 1,
      decision: {
        reviewRevision: 2,
        status: 'accepted',
        reason: '누락 검증',
      },
    });
    expect(incomplete.status).toBe(409);
    expect((await incomplete.json()).error).toContain('미검수');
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
