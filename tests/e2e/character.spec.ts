import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('캐릭터 이미지·설정·도움말·저장·다시 열기와 이전 작업실 이동', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const name = `캐릭터 검수 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page.getByLabel('캐릭터 참조 파일').setInputFiles({
    name: '검사 이미지.png',
    mimeType: 'image/png',
    buffer: readFileSync('public/ui/panel-border-001.png'),
  });
  await page.getByLabel('참조 1 역할').fill('얼굴과 머리');
  await page.getByLabel('이번 제작의 기준복').fill('무채색 긴팔 상의와 바지');
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeEnabled();
  await expect(page.getByLabel('캐릭터 제출문')).toContainText('얼굴과 머리');
  await page.route('**/api/characters/preview', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.continue();
  });
  await page.getByLabel('이번 제작의 기준복').fill('무채색 긴팔 상의와 바지, 무늬 없음');
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeDisabled();
  await expect(page.getByLabel('캐릭터 제출문')).toContainText('무늬 없음');
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeEnabled();
  await page.unroute('**/api/characters/preview');
  const help = page.getByRole('button', {
    name: '값을 입력하지 않은 항목 생략 도움말',
    exact: true,
  });
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('숫자 0');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await page.getByRole('button', { name: '항목 추가', exact: true }).click();
  await page.getByLabel('항목 이름', { exact: true }).fill('왼쪽 볼 표식');
  await page.getByLabel('값 상태', { exact: true }).selectOption('value');
  await page.getByLabel('값', { exact: true }).fill('작은 점 하나');
  await page.getByLabel('핵심 유지', { exact: true }).check();
  await page
    .getByLabel('선택한 ‘핵심 유지’ 조건을 입력 끝에 한 번 더 표시', { exact: true })
    .check();
  await expect(page.getByLabel('캐릭터 제출문')).toContainText('[핵심 유지 재확인]');
  await page.getByRole('button', { name: '캐릭터 되돌리기', exact: true }).click();
  await expect(page.getByLabel('캐릭터 제출문')).not.toContainText('[핵심 유지 재확인]');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.character-save-state')).toContainText('저장됨');
  await page.reload();
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await expect(page.getByLabel('이번 제작의 기준복')).toHaveValue(
    '무채색 긴팔 상의와 바지, 무늬 없음',
  );
  await expect(page.getByLabel('값', { exact: true })).toHaveValue('작은 점 하나');
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeEnabled();
  await page.screenshot({ path: 'test-results/character-workspace.png', fullPage: true });
  await page.getByRole('link', { name: '기존 태그 작업실' }).click();
  await expect(page.getByRole('heading', { name: '태그 편집', exact: true })).toBeVisible();
});

test('좁은 화면·모션 줄이기·필수 참조 누락 안내', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator('.character-panel')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none');
  await page.getByLabel('이번 제작의 기준복').fill('임시 기준복');
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeDisabled();
  await expect(page.locator('.character-issues')).toContainText('참조 이미지');
  await page.screenshot({ path: 'test-results/character-mobile.png', fullPage: true });
});
