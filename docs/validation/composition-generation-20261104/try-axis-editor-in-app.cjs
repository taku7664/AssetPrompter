// User-flow diagnostic. Opens a saved copy and writes a new copy, preserving the source guide.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const sourceName = '포즈 진단 · 수동 축 보정 결과 · 사본';
const testName = '포즈 진단 · 앱 축 보정 실사용 v8';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const response = await page.goto('http://127.0.0.1:4317/pose');
    if (response.status() !== 200) throw new Error(`pose HTTP ${response.status()}`);
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: sourceName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.locator('.guide-result-row').nth(1).getByRole('button', { name: '소품 축 보정' }).click();
    await page.getByRole('dialog', { name: '소품 축 보정' }).waitFor();
    await page.getByLabel('소품을 지운 이미지').setInputFiles(path.join(root, 'preview-v56-neutral-no-prop.png'));
    const canvas = page.locator('.prop-axis-canvas');
    await canvas.waitFor();
    await page.getByText('가드 위치를 먼저 찍으세요.').waitFor();
    const box = await canvas.boundingBox();
    const location = (x, y) => ({ x: box.x + x / 880 * box.width, y: box.y + y / 1787 * box.height });
    await page.mouse.click(location(215, 916).x, location(215, 916).y);
    await page.mouse.click(location(680, 1640).x, location(680, 1640).y);
    await page.getByRole('button', { name: '손 영역 드래그' }).click();
    await page.waitForFunction(() => document.querySelector('.prop-axis-stage')?.scrollTop > 0);
    const zoom = await canvas.boundingBox();
    const zoomLocation = (x, y) => ({ x: zoom.x + x / 880 * zoom.width, y: zoom.y + y / 1787 * zoom.height });
    const hand = [zoomLocation(119, 758), zoomLocation(238, 912)];
    const beforePaint = await canvas.evaluate((element) => element.toDataURL().length);
    await page.mouse.move(hand[0].x, hand[0].y);
    await page.mouse.down();
    await page.mouse.move(hand[1].x, hand[1].y, { steps: 8 });
    await page.mouse.up();
    const afterPaint = await canvas.evaluate((element) => element.toDataURL().length);
    console.log(JSON.stringify({ zoom, hand, beforePaint, afterPaint }));
    await page.screenshot({ path: path.join(root, 'axis-editor-live-before-save.png'), fullPage: true });
    if (process.env.DEBUG_AXIS) return;
    await page.getByRole('button', { name: '보정 이미지를 새 결과로 등록' }).click();
    await page.getByText('보정 이미지를 새 결과로 등록했습니다. 비교한 뒤 저장하세요.').waitFor();
    const result = page.getByRole('img', { name: '비교할 결과 이미지' });
    await page.waitForFunction(() => { const image = document.querySelector('img[alt="비교할 결과 이미지"]'); return image && image.complete && image.naturalWidth > 0; });
    const imageState = await result.evaluate((image) => ({ src: image.getAttribute('src'), loaded: image.complete && image.naturalWidth > 0 }));
    if (!imageState.loaded) throw new Error('Corrected candidate image did not load.');
    const imageResponse = await page.request.get(`http://127.0.0.1:4317${imageState.src}`);
    if (!imageResponse.ok()) throw new Error(`Corrected image HTTP ${imageResponse.status()}`);
    fs.writeFileSync(path.join(root, 'axis-editor-live-output.png'), await imageResponse.body());
    await page.locator('input').first().fill(testName);
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${testName} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const reopened = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((image) => image.complete && image.naturalWidth > 0);
    await page.screenshot({ path: path.join(root, 'axis-editor-live-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ imageState, reopened, resultRows: await page.locator('.guide-result-row').count() }));
    if (!reopened) throw new Error('Saved corrected image did not reopen.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
