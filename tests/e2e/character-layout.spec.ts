import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('긴 제작 설정을 내려도 원본과 제출문을 함께 볼 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page
    .getByLabel('캐릭터 참조 파일')
    .setInputFiles('old/temp/character-e2e-ceaccf8e/reference.jpg');
  await page.getByLabel('참조 1 역할').fill('원본에서 확인할 수 있는 얼굴·머리·상체');
  await page.getByLabel('이번 제작의 기준복').fill('화면 배치 검사용 기준복');
  await expect(page.getByLabel('캐릭터 제출문')).toContainText('화면 배치 검사용 기준복');
  const settings = page.getByRole('region', { name: '제작 설정 패널', exact: true });
  const references = page.getByRole('region', { name: '기준 이미지 패널', exact: true });
  const preview = page.getByRole('region', { name: '제출문 미리보기 패널', exact: true });
  await settings.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => settings.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  expect(await references.evaluate((el) => el.scrollTop)).toBe(0);
  expect(await preview.evaluate((el) => el.scrollTop)).toBe(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(references.locator('img')).toBeInViewport();
  await expect(settings.getByRole('heading', { name: '제작 설정', exact: true })).toBeInViewport();
  await expect(preview).toBeInViewport();
  await mkdir('docs/validation/character-layout', { recursive: true });
  await page.screenshot({ path: 'docs/validation/character-layout/desktop.png' });

  for (const size of [
    { width: 1440, height: 600 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    expect(await settings.evaluate((el) => getComputedStyle(el).overflowY)).toBe('hidden');
    await page.getByRole('button', { name: '항목 추가', exact: true }).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.screenshot({ path: 'docs/validation/character-layout/mobile.png' });
});
