import { expect, test } from '@playwright/test';

test('태그 화면의 기본 배치와 좁은 화면을 확인한다', async ({ page }) => {
  await page.goto('/tags');
  await expect(page.getByRole('heading', { name: '태그', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '태그 편집', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
