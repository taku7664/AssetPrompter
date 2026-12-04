import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('새 제출에서 결과 이미지를 붙여넣고 기록한다', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('작업 이름', { exact: true }).fill(`결과 입력 검사 ${Date.now()}`);
  await page.getByLabel('캐릭터 참조 파일').setInputFiles('public/ui/panel-border-001.png');
  await page.getByLabel('참조 1 역할').fill('원본 인물의 얼굴과 체형');
  await page.getByRole('button', { name: /3 제작 조건 정리/ }).click();
  await page.getByRole('button', { name: '기준복', exact: true }).click();
  await page.getByRole('button', { name: '체형 기준복 적용' }).click();
  await page.getByRole('button', { name: '캐릭터', exact: true }).click();
  await page.getByRole('textbox', { name: '관찰한 체형' }).fill('원본에서 몸통 외곽이 보임');
  await page.getByRole('textbox', { name: '사진에서 보이는 영역' }).fill('몸통 외곽');
  await page.getByRole('button', { name: '체형 기준 추가' }).click();
  await page.getByRole('button', { name: /4 제출 자료 준비/ }).click();
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeEnabled();
  await page.screenshot({ path: '.cache/e2e-captures/usability-20261103/step4-simple-flow.png' });
  await page.getByRole('button', { name: '결과 이미지를 받았어요 →' }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  await page.getByRole('button', { name: '결과 이미지 붙여넣기' }).click();
  const dialog = page.getByRole('dialog', { name: '결과 이미지 저장' });
  await expect(dialog.getByRole('heading', { name: '결과 이미지 붙여넣기' })).toBeVisible();
  await page.screenshot({
    path: '.cache/e2e-captures/usability-20261103/step5-simple-result-input.png',
  });
  const png = (await readFile('public/ui/panel-border-001.png')).toString('base64');
  await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) }),
    ]);
  }, png);
  await dialog.getByLabel('결과 이미지 넣기').focus();
  await page.keyboard.press('Control+v');
  await expect(dialog.locator('.run-details > fieldset > .run-images img')).toHaveCount(1);
  await dialog.getByRole('button', { name: '결과 이미지 저장하고 검수하기' }).click();
  await expect(dialog.getByRole('status')).toContainText('결과 이미지 등록됨');
});
