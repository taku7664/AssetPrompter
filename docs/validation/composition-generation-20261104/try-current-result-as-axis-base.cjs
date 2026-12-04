const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const sourceName = '포즈 진단 · 직접 무소품 바탕 축 보정';
const copyName = '포즈 진단 · 현재 결과 바로 축 보정';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: sourceName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.locator('.guide-result-row').first().getByRole('button', { name: '소품 축 보정' }).click();
    await page.getByRole('dialog', { name: '소품 축 보정' }).waitFor();
    await page.getByRole('button', { name: '현재 결과 사용' }).click();
    const canvas = page.locator('.prop-axis-canvas');
    await canvas.waitFor();
    await page.getByText('가드 위치를 먼저 찍으세요.').waitFor();
    const map = (x, y, box) => ({ x: box.x + x / 880 * box.width, y: box.y + y / 1788 * box.height });
    const box = await canvas.boundingBox();
    await page.mouse.click(map(215, 916, box).x, map(215, 916, box).y);
    await page.mouse.click(map(675, 1640, box).x, map(675, 1640, box).y);
    await page.getByRole('button', { name: '손 영역 드래그' }).click();
    await page.waitForFunction(() => document.querySelector('.prop-axis-stage')?.scrollTop > 0);
    const zoom = await canvas.boundingBox();
    const a = map(92, 755, zoom);
    const b = map(235, 920, zoom);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
    await page.screenshot({ path: path.join(root, 'v62-current-result-axis-editor.png'), fullPage: true });
    await page.getByRole('button', { name: '보정 이미지를 새 결과로 등록' }).click();
    await page.getByText('보정 이미지를 새 결과로 등록했습니다. 비교한 뒤 저장하세요.').waitFor();
    const img = page.getByRole('img', { name: '비교할 결과 이미지' });
    await page.waitForFunction(() => { const image = document.querySelector('img[alt="비교할 결과 이미지"]'); return image && image.complete && image.naturalWidth > 0; });
    const url = await img.getAttribute('src');
    const response = await page.request.get(`http://127.0.0.1:4317${url}`);
    if (!response.ok()) throw new Error(`output HTTP ${response.status()}`);
    fs.writeFileSync(path.join(root, 'preview-v62-current-result-axis.png'), await response.body());
    await page.getByLabel('결과 3 비교 메모').fill('소품이 없는 현재 결과를 다시 업로드하지 않고 바탕으로 선택한 실사용 검사입니다. 같은 축과 손 영역을 지정했습니다.');
    await page.locator('input').first().fill(copyName);
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${copyName} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const count = await page.locator('.guide-result-row').count();
    const note = await page.getByLabel('결과 3 비교 메모').inputValue();
    await page.screenshot({ path: path.join(root, 'v62-current-result-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ count, note, size: (await response.body()).length }));
    if (count !== 3 || !note.includes('다시 업로드하지 않고')) throw new Error('Current-result correction was not restored.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
