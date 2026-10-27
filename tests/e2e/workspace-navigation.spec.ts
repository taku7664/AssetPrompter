import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('작업실 전환에서 현재 위치와 에셋을 표시하고 모바일에서 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: '작업실 이동', exact: true });
  for (const [label, path] of [
    ['캐릭터 작업실', '/'],
    ['의상 작업실', '/costume'],
    ['가중치 가이드', '/guides'],
    ['장면 조합', '/scene'],
  ]) {
    await navigation.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(navigation.locator('[aria-current="page"]')).toHaveText(label);
    const frame = await navigation
      .getByRole('link', { name: label, exact: true })
      .evaluate((el) => getComputedStyle(el).borderImageSource);
    expect(frame).toContain('panel-border-001.png');
    await expect(navigation.getByRole('link')).toHaveCount(5);
  }
  for (const asset of ['panel-border-000.png', 'panel-border-001.png', 'divider-003.png']) {
    const response = await page.request.get(`/ui/${asset}`);
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toContain('image/png');
  }
  await mkdir('docs/validation/workspace-navigation', { recursive: true });
  await page.screenshot({ path: 'docs/validation/workspace-navigation/desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/costume', '/guides', '/scene']) {
    await page.goto(path);
    await expect(navigation).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(
    await navigation
      .locator('a')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration),
  ).toBe('0s');
  await page.screenshot({ path: 'docs/validation/workspace-navigation/mobile.png' });
});
