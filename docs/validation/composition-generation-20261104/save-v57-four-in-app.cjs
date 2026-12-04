// Save all four same-input polish outputs in a new diagnostic copy, preserving source work.
const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const sourceName = '포즈 진단 · 앱 축 보정 실사용 v8 · 사본';
const name = '포즈 진단 · 축 보정 다듬기 4회';
const outputs = [
  'preview-v57-app-axis-polish.png',
  'preview-v57-repeat1.png',
  'preview-v57-repeat2.png',
  'preview-v57-repeat3.png',
];

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: sourceName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(outputs.map((filename) => path.join(root, filename)));
    await page.locator('.guide-result-row').nth(6).waitFor();
    for (let i = 0; i < outputs.length; i++) {
      await page.getByLabel(`결과 ${i + 4} 비교 메모`).fill(`동일한 앱 수동 축 보정 이미지와 같은 다듬기 요청문의 독립 결과 ${i + 1}/4. 손·검 축·중립 몸통·하단 잘림을 시각 확인했습니다. 원본부터의 자동 생성 안정성은 미검증입니다.`);
    }
    await page.getByRole('button', { name: '결과 4 채택' }).click();
    await page.locator('input').first().fill(name);
    await page.screenshot({ path: path.join(root, 'v57-four-app-before-save.png'), fullPage: true });
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${name} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const rows = await page.locator('.guide-result-row').count();
    const accepted = await page.getByRole('button', { name: '결과 4 채택 취소' }).getAttribute('aria-pressed');
    const image = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((element) => ({ loaded: element.complete && element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(root, 'v57-four-app-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ rows, accepted, image }));
    if (rows !== 7 || accepted !== 'true' || !image.loaded) throw new Error('Four polished outputs did not restore as expected.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
