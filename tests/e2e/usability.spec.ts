import { expect, test } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { fieldTool, fixtureBytes, goStep } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('조건을 복사해 붙여넣은 뒤 순서를 옮겨 저장한다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const name = `사용성 검사 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await fieldTool(page, '항목 추가');
  await page.getByLabel('항목 이름', { exact: true }).fill('머리색');
  await page.getByLabel('값 상태', { exact: true }).selectOption('value');
  await page.getByLabel('값', { exact: true }).fill('흰색');
  // 조건 목록은 우클릭 메뉴와 끌기 손잡이 대신 항목마다 버튼을 둡니다.
  await page.getByRole('button', { name: '머리색 복사', exact: true }).click();
  await fieldTool(page, '복사한 조건 붙여넣기');
  await expect(page.getByLabel('값', { exact: true }).nth(1)).toHaveValue('흰색');
  await fieldTool(page, '모두 접기');
  await expect(page.locator('.character-fields details[open]')).toHaveCount(0);
  const labels = page.locator('.character-fields .item-action-label');
  await expect(labels).toHaveText(['머리색', '머리색 사본']);
  await expect(page.getByRole('button', { name: '머리색 위로 이동', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '머리색 사본 위로 이동', exact: true }).click();
  await expect(labels).toHaveText(['머리색 사본', '머리색']);
  await page.getByRole('button', { name: '머리색 사본 아래로 이동', exact: true }).click();
  await expect(labels).toHaveText(['머리색', '머리색 사본']);
  await page.getByLabel('작업 이름', { exact: true }).press('Control+s');
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  await expect(page.getByText('입력 확인 중…', { exact: true })).toHaveCount(0);
  await mkdir('.cache/e2e-captures/usability-20261030', { recursive: true });
  await page.screenshot({ path: '.cache/e2e-captures/usability-20261030/character-desktop.png' });
  await page.reload();
  await page.getByRole('button', { name: '열기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.click({ position: { x: 8, y: 8 } });
  await expect(dialog).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click();
  // 다시 열면 첫 단계부터 시작하므로 부가 요소 목록으로 돌아갑니다.
  await fieldTool(page, '모두 펼치기');
  await expect(page.getByLabel('값', { exact: true })).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await fieldTool(page, '모두 접기');
  await page.screenshot({ path: '.cache/e2e-captures/usability-20261030/character-mobile.png' });
});

test('텍스트 붙여넣기를 보존하고 변경 전 제출문 복사를 차단한다', async ({ page }) => {
  await page.goto('/guides');
  await page.getByLabel('근거 이미지 파일 선택').setInputFiles({
    name: 'reference.png',
    mimeType: 'image/png',
    buffer: await fixtureBytes('usability-pose-reference'),
  });
  await page.getByLabel('참고할 부분', { exact: true }).fill('선 자세');
  await goStep(page, '동작·구도 작성');
  await page.getByLabel('적용 대상', { exact: true }).fill('인물 A');
  await page.getByRole('combobox', { name: '손에 든 소품', exact: true }).selectOption('none');
  const input = page.getByRole('textbox', {
    name: '기준 이미지에서 확인한 태그·가중치',
    exact: true,
  });
  await input.fill('{{standing}}, front view');
  await input.press('Control+a');
  await input.press('Control+c');
  await page.getByLabel(/^관계·범위 보완/).press('Control+v');
  await expect(page.getByLabel(/^관계·범위 보완/)).toHaveValue('{{standing}}, front view');
  // 요청문 검사 응답을 붙잡아 두어, 바뀐 입력의 검사가 끝나기 전 상태를 확실히 만듭니다.
  let release = () => {};
  let held = Promise.resolve();
  const hold = () => {
    held = new Promise<void>((resolve) => (release = resolve));
  };
  await page.route('**/api/guide-preview', async (route) => {
    await held;
    await route.continue();
  });
  hold();
  await input.fill('{{standing}}, side view');
  await goStep(page, '기준 이미지 준비');
  const copy = page.getByRole('button', { name: '요청문 복사', exact: true });
  await expect(copy).toBeDisabled();
  release();
  await copy.click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('[포즈·구도 기준 이미지 제작');
  expect(copied).toContain('{{standing}}, side view');
  await goStep(page, '동작·구도 작성');
  hold();
  await input.fill('sitting');
  await input.press('Control+s');
  await expect(page.getByText(/버전 1 저장/).first()).toBeVisible();
  await goStep(page, '기준 이미지 준비');
  await expect(copy).toBeDisabled();
  release();
  await expect(copy).toBeEnabled();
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
  // 역할 칸은 파일 이름으로 채우지 않고 비워 둡니다. 가져올 특징은 사람이 적습니다.
  await expect(page.getByLabel('참조 2 역할')).toHaveValue('');
  await page.getByLabel('참조 2 역할').fill('끌어 놓은 원본');
  await page.screenshot({ path: '.cache/playwright/results/reference-actions.png' });
  await expect(page.getByRole('button', { name: '참조 1 위로 이동' })).toBeDisabled();
  await page.getByRole('button', { name: '참조 2 위로 이동' }).click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('끌어 놓은 원본');
  await page.getByRole('button', { name: '참조 1 목록에서 제외' }).click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('붙여넣은 원본');
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('끌어 놓은 원본');
});
