import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fixtureBytes, goStep, openWork } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('의상 원본·구성품·조건을 저장하고 재열어 요청문과 충돌을 확인한다', async ({ page }) => {
  await page.goto('/costume');
  const name = `의상 흐름 ${Date.now()}`;
  await page.getByLabel('의상 이름', { exact: true }).fill(name);
  await page.getByLabel('의상 원본 이미지').setInputFiles({
    name: 'source.png',
    mimeType: 'image/png',
    buffer: await fixtureBytes('costume-source'),
  });
  await expect(page.getByAltText('1번째 의상 참조')).toBeVisible();
  await goStep(page, '구성품 정리');
  await page.getByRole('button', { name: '구성품 추가', exact: true }).click();
  await page.getByLabel('구성품 1', { exact: true }).fill('외투');
  await goStep(page, '보완 조건');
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
  await goStep(page, '보완 조건');
  await expect(page.getByLabel('총개수')).toHaveValue('2');
  await expect(page.getByLabel('유지할 구조·디자인', { exact: true })).toHaveValue(
    '앞섶을 겹쳐 여미고 새 트임을 만들지 않음',
  );
  // 새 의상은 구성품별 앞뒤 시트로 만들어지고, 요청문은 시트마다 하나씩 복사합니다.
  await goStep(page, '요청문 복사');
  const prompt = page.getByLabel('1번째 시트 요청문', { exact: true });
  await expect(prompt).toContainText('외투: 총 2개');
  await expect(prompt).toContainText('구조·디자인 유지: 앞섶을 겹쳐 여미고 새 트임을 만들지 않음');
  const copy = page.getByRole('button', { name: '1번째 시트 요청문 복사', exact: true });
  await expect(copy).toBeEnabled();
  await copy.click();
  await expect(page.getByRole('status').first()).toContainText('1번째 시트 요청문을 복사했습니다');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('외투: 총 2개');
  await goStep(page, '보완 조건');
  await page.getByLabel('총개수').fill('3');
  await goStep(page, '요청문 복사');
  await expect(prompt).toContainText('외투: 총 3개');
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(prompt).toContainText('외투: 총 2개');
  await goStep(page, '보완 조건');
  await expect(page.getByLabel('총개수')).toHaveValue('2');
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await expect(page.getByRole('dialog').getByText(name, { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await mkdir('.cache/e2e-captures/costume-workflow', { recursive: true });
  await page.screenshot({
    path: '.cache/e2e-captures/costume-workflow/desktop.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: '.cache/e2e-captures/costume-workflow/mobile.png',
    fullPage: true,
  });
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
