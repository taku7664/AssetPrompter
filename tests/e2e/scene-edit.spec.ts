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
  await page.getByLabel('유지할 내용', { exact: true }).fill('가슴 외곽·허리 대비·얼굴·의상 유지');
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
    '가슴 외곽·허리 대비·얼굴·의상 유지',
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
});
