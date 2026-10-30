import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openWork } from './helpers.ts';

test('의상 원본·여섯 패널을 저장하고 재열어 제출문과 충돌을 확인한다', async ({ page }) => {
  await page.goto('/costume');
  const name = `의상 흐름 ${Date.now()}`;
  await page.getByLabel('의상 이름', { exact: true }).fill(name);
  await page.getByLabel('의상 원본 이미지').setInputFiles({
    name: 'source.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(page.getByAltText('1번째 의상 참조')).toBeVisible();
  await page.getByRole('button', { name: '구성품 추가', exact: true }).click();
  await page.getByLabel('구성품 1', { exact: true }).fill('외투');
  for (const checkbox of await page
    .locator('.costume-panels')
    .getByRole('checkbox', { name: '외투', exact: true })
    .all())
    await checkbox.check();
  await page.getByRole('button', { name: '조건 추가', exact: true }).click();
  await page.getByLabel('총개수').fill('2');
  await page.getByRole('button', { name: '조건 추가', exact: true }).click();
  await page.locator('.costume-condition').last().getByLabel('조건 종류').selectOption('design');
  await page
    .getByLabel('유지할 구조·디자인', { exact: true })
    .fill('앞섶을 겹쳐 여미고 새 트임을 만들지 않음');
  await expect(
    page.getByText('여러 문장의 의미 충돌은 직접 확인해야 합니다.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  await page.reload();
  await openWork(page, name);
  await expect(page.getByLabel('의상 이름', { exact: true })).toHaveValue(name);
  await expect(page.getByLabel('총개수')).toHaveValue('2');
  await expect(page.getByLabel('유지할 구조·디자인', { exact: true })).toHaveValue(
    '앞섶을 겹쳐 여미고 새 트임을 만들지 않음',
  );
  await expect(page.getByLabel('의상 제출문')).toContainText('외투: 총 2개');
  await expect(page.getByLabel('의상 제출문')).toContainText(
    '구조·디자인 유지: 앞섶을 겹쳐 여미고 새 트임을 만들지 않음',
  );
  await expect(page.getByRole('button', { name: '제출문 내려받기' })).toBeEnabled();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '제출문 내려받기' }).click();
  expect((await download).suggestedFilename()).toBe('의상-제출문.txt');
  await page.getByLabel('총개수').fill('3');
  await expect(page.getByLabel('의상 제출문')).toContainText('외투: 총 3개');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByLabel('총개수')).toHaveValue('2');
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await expect(page.getByRole('dialog').getByText(name, { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await mkdir('docs/validation/costume-workflow', { recursive: true });
  await page.screenshot({ path: 'docs/validation/costume-workflow/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/validation/costume-workflow/mobile.png', fullPage: true });
  const works = await (await page.request.get('/api/costumes')).json();
  const work = works.find((entry: { name: string }) => entry.name === name);
  const saved = await (await page.request.get(`/api/costumes/${work.id}`)).json();
  const concurrent = await page.request.post('/api/costumes', {
    data: { revision: saved.revision, draft: { ...saved.draft, name: `${name} 다른 창` } },
  });
  expect(concurrent.status()).toBe(201);
  await page.getByLabel('총개수').fill('4');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.costume-error')).toContainText('다른 창에서 저장');
  await expect(page.getByLabel('총개수')).toHaveValue('4');
});
