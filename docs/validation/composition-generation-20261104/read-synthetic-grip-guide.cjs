const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const name = process.argv[3] || '포즈 진단 · 선명한 손잡이 합성 원본';
const outputName = process.argv[2] || 'app-exported-pose-prompt-synthetic-grip.txt';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /기준 이미지 준비/ }).click();
    await page.waitForFunction(() => (document.querySelector('pre[aria-label="가이드 제출문"]')?.textContent?.length ?? 0) > 500);
    const prompt = await page.getByLabel('가이드 제출문').textContent();
    fs.writeFileSync(path.join(root, outputName), prompt, 'utf8');
    await page.screenshot({ path: path.join(root, 'synthetic-grip-app-request-loaded.png'), fullPage: true });
    console.log(JSON.stringify({ characters: [...prompt].length, busy: await page.getByLabel('가이드 제출문').getAttribute('aria-busy') }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
