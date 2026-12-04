const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const sourceName = '포즈 진단 · 선명한 손잡이 합성 원본';
const name = '포즈 진단 · 선명 손잡이 발 복원 4회';
const outputs = [
  'preview-synthetic-foot-restored.png',
  'preview-synthetic-foot-repeat1.png',
  'preview-synthetic-foot-repeat2.png',
  'preview-synthetic-foot-repeat3.png',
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
    if (await page.locator('.guide-result-row').count() !== 1) throw new Error('Unexpected source candidate count.');
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(outputs.map((filename) => path.join(root, filename)));
    await page.locator('.guide-result-row').nth(4).waitFor();
    for (let i = 0; i < outputs.length; i++) {
      await page.getByLabel(`결과 ${i + 2} 비교 메모`).fill(`합성 2D 원본의 앱 요청문 결과와 원본 이미지에 같은 발 복원 편집 요청문을 독립 적용한 ${i + 1}/4 결과입니다. 손·검 축·지지 발은 시각 확인했습니다. 원본부터 최종 생성 반복이나 실제 다운로드 원본의 범용성 검증은 아닙니다.`);
    }
    await page.getByRole('button', { name: '결과 2 채택' }).click();
    await page.locator('input').first().fill(name);
    await page.screenshot({ path: path.join(root, 'synthetic-foot-four-before-save.png'), fullPage: true });
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${name} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const rows = await page.locator('.guide-result-row').count();
    const accepted = await page.getByRole('button', { name: '결과 2 채택 취소' }).getAttribute('aria-pressed');
    const image = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((element) => ({ loaded: element.complete && element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(root, 'synthetic-foot-four-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ rows, accepted, image }));
    if (rows !== 5 || accepted !== 'true' || !image.loaded) throw new Error('Four foot edits did not restore.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
