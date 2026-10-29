import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';

test('실제 제출의 문구·이미지 순서와 결과를 보존하고 준비 조합에서 재시도한다', async ({
  page,
  request,
}) => {
  const id = randomUUID();
  const name = `장면 실행 ${id.slice(0, 8)}`;
  const draft = {
    schemaVersion: 1,
    id,
    name,
    goal: '준비 당시 목표',
    subjects: [],
    assets: [],
    guides: [],
    relations: [],
  };
  expect((await request.post('/api/scenes', { data: { draft, revision: 0 } })).ok()).toBe(true);
  const prepared = await (
    await request.post(`/api/scenes/${id}/runs`, { data: { revision: 1 } })
  ).json();
  await page.goto('/scene');
  await page.getByLabel('저장한 장면 열기').selectOption(id);
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  const dialog = page.locator('dialog[open][aria-label="장면 제출·결과 기록"]');
  await expect(dialog.getByLabel('실제로 보낸 문구')).toHaveValue('');
  await dialog.getByRole('button', { name: '준비한 문구·첨부를 입력 칸에 불러오기' }).click();
  await expect(dialog.getByLabel('실제로 보낸 문구')).toHaveValue(prepared.prompt);
  await dialog.getByLabel('실제로 보낸 문구').fill('외부에서 고쳐 보낸 실제 문구');
  await dialog.getByLabel('사용한 서비스', { exact: true }).fill('수동 기능 검사');
  await dialog.getByLabel('사용한 모델 (선택)').fill('시험 모델');
  const pixels = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 100;
    const context = canvas.getContext('2d')!;
    return ['#f00', '#00f', '#0f0'].map((color) => {
      context.fillStyle = color;
      context.fillRect(0, 0, 200, 100);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  });
  await dialog.getByLabel('실제로 첨부한 이미지 추가').setInputFiles(
    pixels.slice(0, 2).map((data, i) => ({
      name: `ref-${i}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })),
  );
  await expect(dialog.getByAltText('제출 첨부 2', { exact: true })).toBeVisible();
  const first = await dialog.getByAltText('제출 첨부 1', { exact: true }).getAttribute('src');
  const second = await dialog.getByAltText('제출 첨부 2', { exact: true }).getAttribute('src');
  await dialog.getByRole('button', { name: '제출 첨부 2 앞으로' }).click();
  await dialog.getByRole('button', { name: '실제 제출 기록', exact: true }).click();
  await expect(dialog.getByLabel('기록한 실제 제출문')).toHaveText('외부에서 고쳐 보낸 실제 문구');
  await expect(dialog.getByRole('button', { name: '실제 제출 기록', exact: true })).toHaveCount(0);
  const actual = await (await request.get(`/api/scene-runs/${prepared.id}`)).json();
  expect(actual.prompt).toBe(prepared.prompt);
  expect(actual.submission.fileIds).toEqual([second!.split('/').at(-1), first!.split('/').at(-1)]);
  const downloadEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '실제 제출 입력 내려받기' }).click();
  const downloaded = await downloadEvent;
  const html = await readFile((await downloaded.path())!, 'utf8');
  expect(html).toContain('외부에서 고쳐 보낸 실제 문구');
  expect(html.indexOf(`01-${actual.submission.fileIds[0]}`)).toBeLessThan(
    html.indexOf(`02-${actual.submission.fileIds[1]}`),
  );
  await dialog.getByLabel('결과 이미지 등록').setInputFiles({
    name: 'result.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pixels[2], 'base64'),
  });
  await expect(dialog.getByAltText('등록할 결과 1', { exact: true })).toBeVisible();
  await dialog.getByLabel('결과 메모', { exact: true }).fill('생성 품질 증거가 아닌 UI 검사');
  await dialog.getByRole('button', { name: '결과 기록', exact: true }).click();
  await expect(dialog.getByAltText('결과 후보 1', { exact: true })).toBeVisible();
  const reviewPanel = dialog.locator('section[aria-label="장면 항목별 검수"]');
  await reviewPanel.getByLabel('검수 후보 위 기준점').fill('5');
  await reviewPanel.getByLabel('검수 후보 아래 기준점').fill('95');
  await expect(reviewPanel.getByLabel('검수 집계')).toContainText('미검수 1');
  await reviewPanel.getByLabel('실제 입력 전달').selectOption('present');
  await reviewPanel.getByLabel('이미지 판정').selectOption('mismatch');
  await reviewPanel
    .getByLabel('관찰 내용·확인 불가 이유')
    .fill('기능 검사: 초록 단색이며 목표 장면이 아님');
  await reviewPanel.getByLabel('다음 시도에서 바꿀 내용').fill('목표 조건 다시 전달');
  await reviewPanel.getByRole('button', { name: '검수 새 버전 저장' }).click();
  await expect(reviewPanel.getByRole('status')).toHaveText('검수 1 저장됨');
  await expect(reviewPanel.getByLabel('검수 집계')).toContainText('결과 불일치 1');
  await reviewPanel.getByLabel('실제 입력 전달').selectOption('missing');
  await reviewPanel.getByRole('button', { name: '검수 새 버전 저장' }).click();
  await expect(reviewPanel.getByRole('status')).toHaveText('검수 2 저장됨');
  await expect(reviewPanel.getByLabel('검수 집계')).toContainText('입력 누락 1');
  await reviewPanel.getByLabel('검수 이력', { exact: true }).selectOption('1');
  await expect(reviewPanel.getByLabel('실제 입력 전달')).toHaveValue('present');
  await reviewPanel.getByLabel('검수 이력', { exact: true }).selectOption('2');
  const savedReviews = await (await request.get(`/api/scene-runs/${prepared.id}/reviews`)).json();
  expect(savedReviews.map((r: { revision: number }) => r.revision)).toEqual([2, 1]);
  expect(savedReviews[1].items[0].nextChange).toBe('목표 조건 다시 전달');
  expect(savedReviews[1].comparisonFrames[0]).toMatchObject({ top: 5, bottom: 95 });
  await reviewPanel.getByLabel('검수 메모', { exact: true }).fill('미저장 메모');
  page.once('dialog', (d) => d.dismiss());
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(reviewPanel.getByLabel('검수 메모', { exact: true })).toHaveValue('미저장 메모');
  page.once('dialog', (d) => d.accept());
  await reviewPanel.getByLabel('참조 1 · 실제 첨부 1', { exact: true }).check();
  await expect(reviewPanel.getByLabel('관찰 내용·확인 불가 이유')).toHaveValue('');
  await expect(reviewPanel.getByAltText('비교 참조 1', { exact: true })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await reviewPanel.getByRole('button', { name: '최신 검수 다시 읽기' }).click();
  await expect(reviewPanel.getByLabel('관찰 내용·확인 불가 이유')).toContainText('기능 검사');
  const { candidateFileId, referenceFileIds, items, note } = savedReviews[0];
  const otherReview = { candidateFileId, referenceFileIds, items, note };
  expect(
    (
      await request.post(`/api/scene-runs/${prepared.id}/reviews`, {
        data: { revision: 2, review: otherReview },
      })
    ).ok(),
  ).toBe(true);
  await reviewPanel.getByLabel('검수 메모', { exact: true }).fill('충돌해도 유지');
  await reviewPanel.getByRole('button', { name: '검수 새 버전 저장' }).click();
  await expect(reviewPanel.getByRole('alert')).toContainText('다른 창');
  await expect(reviewPanel.getByLabel('검수 메모', { exact: true })).toHaveValue('충돌해도 유지');
  page.once('dialog', (d) => d.accept());
  await reviewPanel.getByRole('button', { name: '최신 검수 다시 읽기' }).click();
  await expect(reviewPanel.getByLabel('검수 이력', { exact: true })).toHaveValue('3');
  await mkdir('docs/validation/scene-review', { recursive: true });
  await reviewPanel.getByRole('heading', { level: 3 }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-review/desktop.png' });
  await reviewPanel.getByLabel('검수 집계').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-review/desktop-items.png' });
  await mkdir('docs/validation/scene-runs', { recursive: true });
  await dialog.evaluate((el) => {
    el.scrollTop = 0;
  });
  await dialog.screenshot({ path: 'docs/validation/scene-runs/desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await reviewPanel.getByRole('heading', { level: 3 }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-review/mobile.png' });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.screenshot({ path: 'docs/validation/scene-runs/mobile.png' });
  await dialog.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  const closeBox = await dialog.getByRole('button', { name: '닫기', exact: true }).boundingBox();
  const dialogBox = await dialog.boundingBox();
  expect(closeBox!.y).toBeGreaterThanOrEqual(dialogBox!.y);
  expect(closeBox!.y + closeBox!.height).toBeLessThan(dialogBox!.y + dialogBox!.height);
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption(id);
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  await expect(dialog.getByAltText('결과 후보 1', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('기록한 실제 제출문')).toHaveText('외부에서 고쳐 보낸 실제 문구');
  await expect(reviewPanel.getByLabel('실제 입력 전달')).toHaveValue('missing');
  await reviewPanel.getByLabel('검수 이력', { exact: true }).selectOption('1');
  await reviewPanel.getByRole('button', { name: '이 검수의 수정 메모로 재시도' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('이번 생성 목표')).toHaveValue('준비 당시 목표');
  const followups = page.getByRole('region', { name: '검수 후 보완' });
  await expect(followups.getByLabel('보완 1을 이번 입력에 포함')).not.toBeChecked();
  await expect(followups.getByLabel('보완 1 문구')).toHaveValue('목표 조건 다시 전달');
  await followups.getByText('원래 목표와 검수 근거', { exact: true }).click();
  await expect(followups).toContainText('초록 단색이며 목표 장면이 아님');
  await followups.getByLabel('보완 1 문구').fill('원래 목표의 특징을 다시 확인하고 그리세요');
  await followups.getByLabel('보완 1을 이번 입력에 포함').check();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  const retry = (await (await request.get('/api/scenes')).json()).find(
    (s: { name: string }) => s.name === `${name} · 재시도`,
  );
  const retryDraft = (await (await request.get(`/api/scenes/${retry.id}`)).json()).draft;
  expect(retryDraft.retryOf).toBe(prepared.id);
  expect(retryDraft.assets).toEqual([]);
  expect(retryDraft.goal).toBe(draft.goal);
  expect(retryDraft.reviewFollowups[0]).toMatchObject({
    runId: prepared.id,
    reviewRevision: 1,
    instruction: '원래 목표의 특징을 다시 확인하고 그리세요',
    included: true,
  });
  const retryPreview = await (
    await request.post('/api/scene-preview', { data: { draft: retryDraft } })
  ).json();
  expect(retryPreview.ok).toBe(true);
  expect(retryPreview.prompt).toContain('원래 목표의 특징을 다시 확인하고 그리세요');
  expect(retryPreview.images).toEqual([]);
  await mkdir('docs/validation/scene-followups', { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await followups.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-followups/desktop.png' });
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption(retry.id);
  await expect(followups.getByLabel('보완 1 문구')).toHaveValue(
    '원래 목표의 특징을 다시 확인하고 그리세요',
  );
});

test('미기록 입력의 닫기를 취소하고 이미지 없는 결과 사유를 보관한다', async ({
  page,
  request,
}) => {
  const id = randomUUID();
  const draft = {
    schemaVersion: 1,
    id,
    name: `결과 없음 ${id}`,
    goal: '목표',
    subjects: [],
    assets: [],
    guides: [],
    relations: [],
  };
  await request.post('/api/scenes', { data: { draft, revision: 0 } });
  const prepared = await (
    await request.post(`/api/scenes/${id}/runs`, { data: { revision: 1 } })
  ).json();
  await page.goto('/scene');
  await page.getByLabel('저장한 장면 열기').selectOption(id);
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '장면 제출·결과 기록' });
  await dialog.getByLabel('실제로 보낸 문구').fill('작성 중인 실제 문구');
  page.once('dialog', (event) => event.dismiss());
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(dialog.getByLabel('실제로 보낸 문구')).toHaveValue('작성 중인 실제 문구');
  await dialog.getByLabel('사용한 서비스', { exact: true }).fill('수동 검사');
  await dialog.getByRole('button', { name: '실제 제출 기록', exact: true }).click();
  await dialog.getByLabel('결과 종류').selectOption('no_image');
  await dialog.getByLabel('이미지를 받지 못한 이유').fill('서비스에서 결과를 반환하지 않음');
  await dialog.getByRole('button', { name: '결과 기록', exact: true }).click();
  await expect(dialog.getByText('이미지 없음: 서비스에서 결과를 반환하지 않음')).toBeVisible();
  const saved = await (await request.get(`/api/scene-runs/${prepared.id}`)).json();
  expect(saved.submission.fileIds).toEqual([]);
  expect(saved.outcome.status).toBe('no_image');
});
