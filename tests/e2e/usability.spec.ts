import { expect, test } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('조건을 우클릭 복사하고 붙여넣은 뒤 손잡이로 옮겨 저장한다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const name = `사용성 검사 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page.getByRole('button', { name: '항목 추가', exact: true }).click();
  await page.getByLabel('항목 이름', { exact: true }).fill('머리색');
  await page.getByLabel('값 상태', { exact: true }).selectOption('value');
  await page.getByLabel('값', { exact: true }).fill('흰색');
  await page.locator('.character-fields summary').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: '복사', exact: true }).click();
  await page.getByRole('button', { name: '조건 붙여넣기', exact: true }).click();
  await expect(page.getByLabel('값', { exact: true }).nth(1)).toHaveValue('흰색');
  await page.getByRole('button', { name: '모두 접기', exact: true }).click();
  await expect(page.locator('.character-fields details[open]')).toHaveCount(0);
  const handles = page.locator('.character-fields .item-grip');
  await handles.nth(1).dragTo(handles.first());
  await expect(handles.first()).toHaveAttribute('aria-label', '머리색 사본 순서 이동');
  await handles.first().press('Alt+ArrowDown');
  await expect(handles.first()).toHaveAttribute('aria-label', '머리색 순서 이동');
  await page.getByLabel('작업 이름', { exact: true }).press('Control+s');
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  await expect(page.getByText('입력 확인 중…', { exact: true })).toHaveCount(0);
  await mkdir('docs/validation/usability-20261030', { recursive: true });
  await page.getByRole('button', { name: '캐릭터 조건', exact: true }).click();
  await page.screenshot({ path: 'docs/validation/usability-20261030/character-desktop.png' });
  await page.reload();
  await page.getByRole('button', { name: '열기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.click({ position: { x: 8, y: 8 } });
  await expect(dialog).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await expect(page.getByLabel('값', { exact: true })).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: '캐릭터 조건', exact: true }).click();
  await page.getByRole('button', { name: '모두 접기', exact: true }).click();
  await page.screenshot({ path: 'docs/validation/usability-20261030/character-mobile.png' });
});

test('텍스트 붙여넣기를 보존하고 변경 전 제출문 복사를 차단한다', async ({ page }) => {
  await page.goto('/guides');
  await page.getByLabel('적용 대상', { exact: true }).fill('인물 A');
  const input = page.getByLabel('가중치 원문', { exact: true });
  await input.fill('{{standing}}, front view');
  await input.press('Control+a');
  await input.press('Control+c');
  await page.getByLabel('관계·범위 보완', { exact: true }).press('Control+v');
  await expect(page.getByLabel('관계·범위 보완', { exact: true })).toHaveValue(
    '{{standing}}, front view',
  );
  const copy = page.getByRole('button', { name: '제출문 복사', exact: true });
  await expect(copy).toBeDisabled();
  await copy.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('[포즈·구도 가이드');
  await input.fill('sitting');
  await expect(copy).toBeDisabled();
  await input.press('Control+s');
  await expect(page.getByText(/버전 1 저장/).first()).toBeVisible();
});

test('이미지 붙여넣기와 파일 드롭 뒤 참조 순서와 제외를 조작한다', async ({ page }) => {
  await page.goto('/');
  const png = (await readFile('public/ui/panel-border-001.png')).toString('base64');
  await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) }),
    ]);
  }, png);
  const panel = page.getByRole('region', { name: '기준 이미지 패널', exact: true });
  await panel.focus();
  await page.keyboard.press('Control+v');
  await expect(page.getByLabel('참조 1 역할')).toBeVisible();
  await page.getByLabel('참조 1 역할').fill('붙여넣은 원본');
  const transfer = await page.evaluateHandle((base64) => {
    const data = new DataTransfer();
    data.items.add(
      new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'drop.png', {
        type: 'image/png',
      }),
    );
    return data;
  }, png);
  await panel.dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.getByLabel('참조 2 역할')).toHaveValue('drop.png');
  await page.screenshot({ path: '.cache/playwright/results/reference-actions.png' });
  await expect(page.getByRole('button', { name: '참조 1 위로 이동' })).toBeDisabled();
  await page.getByRole('button', { name: '참조 2 위로 이동' }).click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('drop.png');
  await page.getByRole('button', { name: '참조 1 목록에서 제외' }).click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('붙여넣은 원본');
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('drop.png');
});
