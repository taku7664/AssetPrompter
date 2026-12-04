import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { fixtureBytes, goStep } from './helpers.ts';

test('긴 요청문 아래의 파일 저장에 접근하고 작은 창에서는 자연스럽게 스크롤한다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/guides');
  await page.getByLabel('가이드 이름', { exact: true }).fill('긴 원문 화면 검사');
  await page.getByLabel('근거 이미지 파일 선택').setInputFiles({
    name: 'reference.png',
    mimeType: 'image/png',
    buffer: await fixtureBytes('layout-pose-reference'),
  });
  await page.getByLabel('참고할 부분', { exact: true }).fill('선 자세');
  await goStep(page, '동작·구도 작성');
  await page.getByLabel('적용 대상', { exact: true }).fill('인물 A');
  await page.getByRole('combobox', { name: '손에 든 소품', exact: true }).selectOption('none');
  await page
    .getByRole('textbox', { name: '기준 이미지에서 확인한 태그·가중치', exact: true })
    .fill(Array(80).fill('{{standing}}, [from above]').join('\n'));
  await goStep(page, '기준 이미지 준비');
  // 가이드 작업실은 따로 붙은 미리보기 패널 없이 단계 내용 전체가 한 영역에서 스크롤됩니다.
  const content = page.getByRole('region', { name: '포즈·구도 기준 만들기 내용', exact: true });
  const download = content.getByRole('button', { name: '요청문 파일 저장', exact: true });
  await expect(download).toBeEnabled();
  expect(await content.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect(download).not.toBeInViewport();
  await content.focus();
  await page.keyboard.press('End');
  await expect(download).toBeInViewport();
  const event = page.waitForEvent('download');
  await download.click();
  expect((await event).suggestedFilename()).toBe('포즈·구도-가이드.txt');
  await mkdir('.cache/e2e-captures/preview-layout', { recursive: true });
  await page.screenshot({ path: '.cache/e2e-captures/preview-layout/guide-desktop.png' });

  // 의상은 단계 흐름 안의 요청문 영역, 장면은 옆에 붙어 따라오는 제출 확인 패널입니다.
  for (const [path, step, wide] of [
    ['/costume', '요청문 복사', 'relative'],
    ['/scene', '', 'sticky'],
  ] as const) {
    page.once('dialog', (dialog) => dialog.accept());
    await page.goto(path);
    if (step) await goStep(page, step);
    const panel = page.locator('.workspace-preview');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe(wide);
    expect(await panel.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(868);
    for (const size of [
      { width: 1440, height: 600 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      // 작은 창에서는 패널이 따라오지 않고, 패널 안에 따로 갇힌 스크롤도 없어야 합니다.
      expect(await panel.evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
      expect(await panel.evaluate((el) => getComputedStyle(el).overflowY)).toBe('visible');
      expect(await panel.evaluate((el) => getComputedStyle(el).maxHeight)).toBe('none');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
  }
  // 가이드 작업실도 작은 창에서 가로로 넘치지 않습니다.
  page.once('dialog', (dialog) => dialog.accept());
  await page.goto('/guides');
  for (const size of [
    { width: 1440, height: 600 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
