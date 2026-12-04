import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { characterTab, fixturePng } from './helpers.ts';

test('긴 제작 설정을 내려도 단계 목록과 작업 도구가 화면에 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page
    .getByLabel('캐릭터 참조 파일')
    .setInputFiles(await fixturePng('layout-reference', 800, 1200));
  await page.getByLabel('참조 1 역할').fill('원본에서 확인할 수 있는 얼굴·머리·상체');
  // 요청문 영역은 ‘제출 자료 준비’ 단계에서만 보이지만, 입력은 어느 단계에서든 요청문에 반영됩니다.
  await expect(page.getByLabel('캐릭터 제출문')).toContainText(
    '원본에서 확인할 수 있는 얼굴·머리·상체',
  );
  await characterTab(page, '캐릭터');
  // 원본·설정·요청문은 단계마다 따로 보이고, 단계 내용만 한 영역 안에서 스크롤됩니다.
  const content = page.getByRole('region', { name: '작업 내용', exact: true });
  const settings = page.getByRole('region', { name: '제작 설정 패널', exact: true });
  const steps = page.getByRole('region', { name: '캐릭터 기준 만들기 단계', exact: true });
  const save = page.getByRole('button', { name: '저장', exact: true });
  const bottom = settings.getByRole('button', { name: '체형 기준 추가', exact: true });
  await expect(settings.getByRole('heading', { name: '제작 설정', exact: true })).toBeInViewport();
  await expect(bottom).not.toBeInViewport();
  await content.focus();
  await page.keyboard.press('PageDown');
  await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(steps.locator('.flow-step').first()).toBeInViewport();
  await expect(save).toBeInViewport();
  await mkdir('.cache/e2e-captures/character-layout', { recursive: true });
  await page.screenshot({ path: '.cache/e2e-captures/character-layout/desktop.png' });

  for (const size of [
    { width: 1440, height: 600 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await content.evaluate((el) => (el.scrollTop = 0));
    // 작은 창에서도 페이지 전체가 아니라 단계 내용만 스크롤되어 작업 도구가 남습니다.
    await bottom.scrollIntoViewIfNeeded();
    await expect(bottom).toBeInViewport();
    expect(await content.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(save).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(await content.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.screenshot({ path: '.cache/e2e-captures/character-layout/mobile.png' });
});
