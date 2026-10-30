import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { imageSize } from 'image-size';

test('캐릭터 등록부터 조립·판정·재시도·재열기까지 이어진다', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const name = `사용 흐름 검사 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page
    .getByLabel('캐릭터 참조 파일')
    .setInputFiles(['public/ui/panel-border-001.png', 'public/ui/divider-003.png']);
  await page
    .getByLabel('이번 제작의 기준복', { exact: true })
    .fill('화면 검사 전용 복장 · 실제 시각 합격 판정 아님');
  await page.getByText('체형 가이드', { exact: true }).click();
  await page.getByLabel('가이드 이미지', { exact: true }).selectOption({ index: 2 });
  await page.getByLabel('완성된 4면도와 가이드 조립', { exact: true }).check();
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  await page.getByRole('button', { name: '제출·결과 기록', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '제출과 결과 기록' });
  await dialog.getByRole('button', { name: '현재 저장 버전으로 제출 준비' }).click();
  await dialog.getByLabel('사용한 서비스', { exact: true }).fill('자동 화면 검사 · 외부 생성 없음');
  await dialog.getByLabel('위 입력과 이미지 순서로 실제 제출했습니다').check();
  await dialog.getByRole('button', { name: '실제 제출 기록', exact: true }).click();
  const candidatePath = 'docs/validation/character-case-a/2026-10-27-four-view-retry-result.png';
  await dialog.getByLabel('생성 결과 이미지 추가').setInputFiles(candidatePath);
  await dialog.getByRole('button', { name: '결과 기록', exact: true }).click();
  await dialog.getByText('가이드와 결과 조립', { exact: true }).click();
  await dialog.getByRole('button', { name: '조립 미리보기 만들기' }).click();
  await expect(dialog.getByAltText('결과와 가이드 조립 미리보기')).toBeVisible();
  const download = page.waitForEvent('download');
  await dialog.getByRole('link', { name: '조립 PNG 내려받기' }).click();
  const assembled = imageSize(readFileSync((await (await download).path())!));
  const candidateSize = imageSize(readFileSync(candidatePath));
  const guideSize = imageSize(readFileSync('public/ui/divider-003.png'));
  expect(assembled.width).toBe(candidateSize.width + 24 + guideSize.width);
  expect(assembled.height).toBe(Math.max(candidateSize.height, guideSize.height));
  await dialog.getByText('제출 당시 제작·필수·핵심 조건 확인', { exact: true }).click();
  const addTargets = dialog.getByRole('button', { name: /검수에 추가$/ });
  const count = await addTargets.count();
  expect(count).toBeGreaterThan(5);
  for (let i = 0; i < count; i++) {
    await addTargets.nth(i).click();
    await dialog
      .getByLabel(`검수 ${i + 1} 비교 위치`, { exact: true })
      .fill('검사 데이터 · 실제 시각 판정 아님');
    await dialog
      .getByLabel(`검수 ${i + 1} 관찰`, { exact: true })
      .fill('채택 흐름을 확인하기 위한 모의 검수');
    await dialog.getByLabel(`검수 ${i + 1} 판정`, { exact: true }).selectOption('match');
    await dialog.getByLabel('실제 제출문·첨부에 이 조건이 있음을 확인했습니다').nth(i).check();
  }
  await dialog.getByRole('button', { name: '검수 기록 저장', exact: true }).click();
  await dialog.getByLabel('검수 후 판정').selectOption('accepted');
  await dialog.getByLabel('판정 근거').fill('화면 검사에 한한 모의 채택');
  await dialog.getByRole('button', { name: '판정 저장', exact: true }).click();
  await expect(dialog.getByRole('link', { name: '채택한 기준 이미지 내려받기' })).toBeVisible();
  await dialog.getByLabel('검수 후 판정').selectOption('rejected');
  await dialog.getByLabel('판정 근거').fill('모의 채택을 정정하고 반려 흐름 확인');
  await dialog.getByRole('button', { name: '판정 저장', exact: true }).click();
  await expect(dialog.getByText(/현재 기록: 반려/)).toBeVisible();
  await expect(dialog.getByRole('link', { name: '채택한 기준 이미지 내려받기' })).toHaveCount(0);
  await dialog.getByRole('heading', { name: '검수 후 처리' }).scrollIntoViewIfNeeded();
  await page.screenshot({
    path: '.cache/playwright/results/character-final-flow.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('heading', { name: '검수 후 처리' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.cache/playwright/results/character-final-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await dialog.getByRole('button', { name: '이 제출 설정으로 수정·재시도' }).click();
  await expect(page.getByLabel('작업 이름', { exact: true })).toHaveValue(`${name} · 재시도`);
  await expect(page.getByLabel('이번 제작의 기준복', { exact: true })).toHaveValue(
    '화면 검사 전용 복장 · 실제 시각 합격 판정 아님',
  );
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  await page.reload();
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`${name} · 재시도`) })
    .click();
  await expect(page.getByLabel('작업 이름', { exact: true })).toHaveValue(`${name} · 재시도`);
});
