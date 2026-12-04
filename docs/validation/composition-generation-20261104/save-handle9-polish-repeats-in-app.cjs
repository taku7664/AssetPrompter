const { chromium } = require('playwright');
const path = require('path');

const files = [
  'preview-v65-smooth-handle9-polish.png',
  'preview-v65-repeat1.png',
  'preview-v65-repeat2.png',
  'preview-v65-repeat3.png',
];
const sourceName = '포즈 진단 · 매끈한 바탕 손잡이 길이 조절 · 사본';
const copyName = '포즈 진단 · 손잡이 길이 보정 후 다듬기 4회';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: sourceName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    if (await page.locator('.guide-result-row').count() !== 4) throw new Error('Source candidate count changed.');
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(files.map((file) => path.join(__dirname, file)));
    await page.waitForFunction(() => document.querySelectorAll('.guide-result-row').length === 8);
    for (let index = 0; index < files.length; index++) {
      await page.getByLabel(`결과 ${index + 5} 비교 메모`).fill(`같은 보정 이미지와 같은 다듬기 요청문으로 만든 ${index + 1}/4회 결과입니다. 원본에서 한 번에 자동 생성된 결과가 아닙니다.`);
    }
    await page.locator('input').first().fill(copyName);
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${copyName} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const count = await page.locator('.guide-result-row').count();
    await page.getByLabel('비교할 결과').selectOption({ label: '결과 8' });
    const image = page.getByRole('img', { name: '비교할 결과 이미지' });
    await image.evaluate((element) => element.decode());
    const src = await image.getAttribute('src');
    const response = await page.request.get(`http://127.0.0.1:4317${src}`);
    const notes = await Promise.all(files.map((_, index) => page.getByLabel(`결과 ${index + 5} 비교 메모`).inputValue()));
    await page.screenshot({ path: path.join(__dirname, 'v65-four-polish-in-app-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ count, notes, imageLoaded: response.ok(), imageSize: (await response.body()).length }));
    if (count !== 8 || !response.ok() || notes.some((note) => !note.includes('원본에서 한 번에 자동 생성된 결과가 아닙니다.'))) throw new Error('Saved repeat results were not restored.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
