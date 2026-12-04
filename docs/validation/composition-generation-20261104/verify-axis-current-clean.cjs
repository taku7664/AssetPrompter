const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: '포즈 진단 · 직접 무소품 바탕 축 보정' }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.locator('.guide-result-row').first().getByRole('button', { name: '소품 축 보정' }).click();
    await page.getByRole('dialog', { name: '소품 축 보정' }).waitFor();
    await page.getByRole('button', { name: '현재 결과에 소품 없음' }).click();
    const canvas = page.locator('.prop-axis-canvas');
    await canvas.waitFor();
    const box = await canvas.boundingBox();
    const point = (x, y) => ({ x: box.x + x / 880 * box.width, y: box.y + y / 1788 * box.height });
    const start = point(215, 916);
    const end = point(675, 1640);
    await page.mouse.click(start.x, start.y);
    await page.mouse.click(end.x, end.y);
    const button = page.getByRole('button', { name: '보정 이미지를 새 결과로 등록' });
    if (!(await button.isEnabled())) throw new Error('Clean current result path did not enable correction.');
    console.log(JSON.stringify({ cleanCurrentResult: true, correctionEnabled: true }));
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
