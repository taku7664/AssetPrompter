const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const copyName = '포즈 진단 · 매끈한 바탕 손잡이 길이 조절 · 사본';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: copyName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const count = await page.locator('.guide-result-row').count();
    const note = await page.getByLabel('결과 3 비교 메모').inputValue();
    await page.getByLabel('비교할 결과').selectOption({ label: '결과 4' });
    const image = page.getByRole('img', { name: '비교할 결과 이미지' });
    await image.evaluate((element) => element.decode());
    const src = await image.getAttribute('src');
    const response = await page.request.get(`http://127.0.0.1:4317${src}`);
    const hash = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
    const actual = hash(await response.body());
    const expected = hash(fs.readFileSync(path.join(__dirname, 'preview-v64-direct-smooth-handle9.png')));
    console.log(JSON.stringify({ count, loaded: response.ok(), imageMatchesSavedFile: actual === expected, note }));
    if (count !== 4 || !note.includes('손잡이 길이를 9로') || !response.ok() || actual !== expected) throw new Error('Saved correction was not restored.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
