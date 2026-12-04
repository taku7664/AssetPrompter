const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 선명한 손잡이 합성 원본';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    let delayed = 0;
    await page.route('**/api/guide-preview', async (route) => {
      delayed++;
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /기준 이미지 준비/ }).click();
    await page.getByText('요청문과 레퍼런스 순서를 확인하고 있습니다.').waitFor();
    const prematureSuccess = await page.getByText('요청문과 레퍼런스 순서를 확인했습니다.').count();
    const busy = await page.getByLabel('가이드 제출문').getAttribute('aria-busy');
    await page.screenshot({ path: path.join(root, 'synthetic-grip-preview-pending.png'), fullPage: true });
    await page.getByText('요청문과 레퍼런스 순서를 확인했습니다.').waitFor();
    const content = await page.getByLabel('가이드 제출문').textContent();
    console.log(JSON.stringify({ delayed, prematureSuccess, busy, characters: [...content].length }));
    if (!delayed || prematureSuccess || busy !== 'true' || content.length < 500) throw new Error('Preview pending state failed.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
