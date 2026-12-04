import { mkdir } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const screens = [
  ['캐릭터', '/'],
  ['의상', '/costume'],
  ['기본 4면도', '/turnaround'],
  ['포즈·구도', '/pose'],
  ['표정', '/expression'],
  ['스타일', '/style'],
  ['장면 조합', '/scene'],
  ['태그', '/tags'],
] as const;

/** 화면을 오갈 때 들썩이면 안 되는 틀의 위치입니다. */
const frame = (page: Page) =>
  page.evaluate(() =>
    ['.flow-rail', '.flow-brand', '.workspace-header', '.workspace-nav', '.workspace-toolbar']
      .map((selector) => {
        const box = document.querySelector(selector)!.getBoundingClientRect();
        return [box.x, box.y, box.width, box.height].map(Math.round).join(',');
      })
      .join(' | '),
  );

test('화면 전환에서 현재 위치를 표시하고 틀이 움직이지 않으며 모바일에서 넘치지 않는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: '화면 이동', exact: true });
  await expect(navigation.getByRole('link')).toHaveText(screens.map(([label]) => label));
  const expected = await frame(page);
  for (const [label, path] of screens) {
    await navigation.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(navigation.locator('[aria-current="page"]')).toHaveText(label);
    await expect(page.locator('.workspace-toolbar')).toBeVisible();
    expect(await frame(page), `${label} 화면의 틀 위치`).toBe(expected);
    await expect(page).toHaveTitle(`AssetPrompter · ${label}`);
  }
  // 이전 주소는 같은 화면으로 이어집니다.
  await page.goto('/legacy');
  await expect(navigation.locator('[aria-current="page"]')).toHaveText('태그');
  await page.goto('/guides');
  await expect(navigation.locator('[aria-current="page"]')).toHaveText('포즈·구도');
  await mkdir('.cache/e2e-captures/workspace-navigation', { recursive: true });
  await page.screenshot({ path: '.cache/e2e-captures/workspace-navigation/desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  const picker = page.getByRole('combobox', { name: '다른 화면으로 이동', exact: true });
  for (const [label, path] of screens) {
    await page.goto(path);
    await expect(picker).toBeVisible();
    await expect(picker.locator('option:checked')).toHaveText(label);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.screenshot({ path: '.cache/e2e-captures/workspace-navigation/mobile.png' });
});
