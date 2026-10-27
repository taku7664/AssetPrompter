import { expect, test } from '@playwright/test';

test('기준복 규칙은 선택 시에만 넣고 직접 수정 시 전환을 알린다', async ({ page }) => {
  await page.goto('/');
  const garment = page.getByLabel('이번 제작의 기준복', { exact: true });
  await expect(garment).toHaveValue('');
  await page.getByRole('button', { name: '기존 크롭 상의·쇼츠 규칙 넣기' }).click();
  await expect(garment).toHaveValue(/자연 허리선보다 위/);
  await expect(
    page.getByRole('status').filter({ hasText: '이 복장 결과는 미리보기용' }),
  ).toBeVisible();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: '기존 크롭 상의·쇼츠 규칙 넣기' }).click();
  await expect(garment).toHaveValue(/대퇴 시작점 바로 아래/);
  await garment.fill('직접 정한 복장');
  await expect(
    page.getByRole('status').filter({ hasText: '이 복장 결과는 미리보기용' }),
  ).toHaveCount(0);
  await expect(garment).toHaveValue('직접 정한 복장');
});
