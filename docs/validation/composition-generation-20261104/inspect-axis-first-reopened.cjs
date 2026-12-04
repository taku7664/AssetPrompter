const { chromium } = require('playwright');
const path = require('path');
const copyName = '포즈 진단 · 이미지 축 먼저 지정 · 사본';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: copyName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.getByLabel('비교할 결과').selectOption({ label: '결과 3' });
    const image = page.getByRole('img', { name: '비교할 결과 이미지' });
    await image.evaluate(async (element) => { if (!element.complete) await new Promise((resolve) => element.addEventListener('load', resolve, { once: true })); });
    const state = await image.evaluate((element) => ({ loaded: element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(__dirname, 'axis-first-result3-reopened.png'), fullPage: true });
    console.log(JSON.stringify(state));
    if (!state.loaded) throw new Error('Corrected result image did not load.');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
