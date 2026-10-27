import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('긴 제출문 아래의 내려받기에 접근하고 작은 창에서는 자연스럽게 스크롤한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/guides');
  await page.getByLabel('가이드 이름', { exact: true }).fill('긴 원문 화면 검사');
  await page.getByLabel('적용 대상', { exact: true }).fill('인물 A');
  await page
    .getByLabel('가중치 원문', { exact: true })
    .fill(Array(80).fill('{{standing}}, [from above]').join('\n'));
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  const preview = page.getByRole('complementary', { name: '가이드 제출 확인', exact: true });
  const download = preview.getByRole('button', { name: '요청문 내려받기', exact: true });
  await expect(download).toBeEnabled();
  expect(await preview.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await preview.focus();
  await page.keyboard.press('End');
  await expect(download).toBeInViewport();
  const event = page.waitForEvent('download');
  await download.click();
  expect((await event).suggestedFilename()).toBe('포즈·구도-가이드.txt');
  await mkdir('docs/validation/preview-layout', { recursive: true });
  await page.screenshot({ path: 'docs/validation/preview-layout/guide-desktop.png' });

  for (const path of ['/costume', '/guides', '/scene']) {
    page.once('dialog', (dialog) => dialog.accept());
    await page.goto(path);
    const panel = page.locator('.workspace-preview');
    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
    expect(await panel.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(868);
    for (const size of [
      { width: 1440, height: 600 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe('static');
      expect(await panel.evaluate((el) => getComputedStyle(el).maxHeight)).toBe('none');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
});
