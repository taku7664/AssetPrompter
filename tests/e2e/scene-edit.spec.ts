import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir } from 'node:fs/promises';

test('결과 선택부터 보조 참조·저장·재열기·편집 HTML까지 연결한다', async ({ page, request }) => {
  const upload = async (path: string) =>
    (
      await request.post('/api/images', {
        headers: { 'Content-Type': 'image/png', 'X-File-Name': 'validation.png' },
        data: await readFile(path),
      })
    ).json();
  const source = await upload('docs/validation/guide-matrix-20261029/baseline/result.png');
  const id = randomUUID();
  await request.post('/api/scenes', {
    data: {
      revision: 0,
      draft: {
        schemaVersion: 1,
        id,
        name: '편집 경로 검사 ' + id,
        goal: '원래 검수 목표',
        subjects: [],
        assets: [],
        guides: [],
        relations: [],
      },
    },
  });
  const parent = await (
    await request.post(`/api/scenes/${id}/runs`, { data: { revision: 1 } })
  ).json();
  await request.post(`/api/scene-runs/${parent.id}/submission`, {
    data: {
      prompt: '화면 검사 자료',
      fileIds: [],
      service: '기능 검사',
      model: '',
      note: '실제 생성 아님',
    },
  });
  await request.post(`/api/scene-runs/${parent.id}/outcome`, {
    data: { status: 'images', fileIds: [source.fileId], note: '기능 검사 자료' },
  });
  const invalid = await request.post(`/api/scene-runs/${parent.id}/branch`, {
    data: { candidateFileId: 'f'.repeat(64) + '.png' },
  });
  expect(invalid.status()).toBe(400);
  await page.goto('/scene');
  await page.getByLabel('저장한 장면 열기').selectOption(id);
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  await page.getByRole('button', { name: '결과 후보 1에서 계속' }).click();
  await expect(page.getByAltText('선택한 편집 출발 이미지')).toBeVisible();
  await page.getByLabel('이번에 바꿀 내용', { exact: true }).fill('양팔만 수평으로 벌림');
  await page
    .getByLabel('유지할 내용', { exact: true })
    .fill('가슴 외곽·허리 대비 유지\n얼굴 유지\n의상 유지');
  await page
    .getByLabel('보조 참조 이미지 추가')
    .setInputFiles('docs/validation/pose-guide-20261029/guide.png');
  await expect(page.getByAltText('보조 참조 1', { exact: true })).toBeVisible();
  await page.getByLabel('보조 참조 1 역할').fill('자세와 외곽');
  await page.getByLabel('보조 참조 1 제외').fill('회색 채색');
  const confirmation = page.getByLabel(
    '출발 이미지와 변경·유지 조건, 보조 참조 역할을 확인했습니다',
  );
  await confirmation.check();
  await page.getByLabel('보조 참조 1 제외').fill('회색 채색과 생략된 무늬');
  await expect(confirmation).not.toBeChecked();
  await confirmation.check();
  const name = '선택 이미지 분기 ' + randomUUID();
  await page.getByLabel('장면 이름', { exact: true }).fill(name);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1');
  const works = await (await request.get('/api/scenes')).json();
  const childId = works.find((w: { name: string }) => w.name === name).id;
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption(childId);
  await expect(page.getByLabel('유지할 내용', { exact: true })).toHaveValue(
    '가슴 외곽·허리 대비 유지\n얼굴 유지\n의상 유지',
  );
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('제출문을 확인했습니다');
  const prepared = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/scenes/${childId}/runs`) &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '제출 준비 기록 만들기', exact: true }).click();
  const preparedResponse = await prepared;
  expect(preparedResponse.ok()).toBe(true);
  const child = await preparedResponse.json();
  expect(child.images[0].fileId).toBe(source.fileId);
  expect(child.images).toHaveLength(2);
  expect(
    child.reviewTargets.filter((t: { id: string }) => t.id.startsWith('edit-preserve-')),
  ).toHaveLength(3);
  expect(child.reviewTargets.some((t: { target: string }) => t.target === '원래 검수 목표')).toBe(
    true,
  );
  const html = await (await request.get(`/api/scene-runs/${child.id}/export?mode=prepared`)).text();
  expect(html).toContain('양팔만 수평으로 벌림');
  expect(html).toContain('data:image/png;base64');
  const original = await (await request.get(`/api/scenes/${id}`)).json();
  expect(original.draft.editBranch).toBeUndefined();
  await mkdir('docs/validation/scene-edit', { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: 'docs/validation/scene-edit/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/validation/scene-edit/mobile.png', fullPage: true });
  const candidate = await upload(
    'docs/validation/controlled-edit-20261029/costume-reference/result.png',
  );
  await request.post(`/api/scene-runs/${child.id}/submission`, {
    data: {
      prompt: child.prompt,
      fileIds: child.images.map((i: { fileId: string }) => i.fileId),
      service: '화면 검증 자료',
      model: '',
      note: '실제 실행을 주장하는 기록 아님',
    },
  });
  await request.post(`/api/scene-runs/${child.id}/outcome`, {
    data: { status: 'images', fileIds: [candidate.fileId], note: '비교 화면 검사 자료' },
  });
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption(childId);
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  const panel = page.getByRole('region', { name: '장면 항목별 검수' });
  await panel.getByLabel('참조 1 · 실제 첨부 1', { exact: true }).check();
  await panel.getByLabel('비교 참조 1 위 기준점').fill('2');
  await panel.getByLabel('비교 참조 1 아래 기준점').fill('98');
  await panel.getByLabel('검수 후보 위 기준점').fill('2');
  await panel.getByLabel('검수 후보 아래 기준점').fill('98');
  await panel.getByRole('button', { name: '검수 새 버전 저장' }).click();
  await expect(panel.getByRole('status')).toHaveText('검수 1 저장됨');
  await panel.getByRole('button', { name: '최신 검수 다시 읽기' }).click();
  await expect(panel.getByLabel('비교 참조 1 위 기준점')).toHaveValue('2');
  await expect(panel.getByLabel('검수 후보 아래 기준점')).toHaveValue('98');
  const comparison = panel.getByRole('region', { name: '표시 높이 맞춰 비교' });
  await mkdir('docs/validation/scene-comparison', { recursive: true });
  await page.setViewportSize({ width: 1280, height: 1000 });
  await comparison.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-comparison/desktop.png' });
  const heights = await comparison
    .locator('.scene-comparison-frame')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  expect(heights[0]).toBe(heights[1]);
  const imageHeights = await comparison
    .locator('.scene-comparison-frame img')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  expect(imageHeights[0]).toBeGreaterThan(420);
  expect(imageHeights[0]).toBeCloseTo(imageHeights[1], 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await comparison.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-comparison/mobile.png' });
  expect(
    await page
      .getByRole('dialog', { name: '장면 제출·결과 기록' })
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
