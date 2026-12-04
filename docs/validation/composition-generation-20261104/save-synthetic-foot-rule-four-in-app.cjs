const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const sourceName = '포즈 진단 · 선명한 손잡이 합성 원본';
const name = '포즈 진단 · 보이는 발 보존 요청문 4회';
const outputs = [
  'preview-synthetic-foot-rule-first.png',
  'preview-synthetic-foot-rule-repeat1.png',
  'preview-synthetic-foot-rule-repeat2.png',
  'preview-synthetic-foot-rule-repeat3.png',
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
      await page.getByLabel(`결과 ${i + 2} 비교 메모`).fill(`같은 합성 2D 원본과 앱 요청문으로 독립 생성한 ${i + 1}/4 결과입니다. 보이는 발 보존 문장 하나를 공통 규칙에 추가했습니다. 두 발·손의 길이 방향 파지·곧은 검을 시각 확인했으며, 실제 다른 원본과 정밀 관절 위치는 미검증입니다.`);
    }
    await page.getByRole('button', { name: '결과 2 채택' }).click();
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${name} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const rows = await page.locator('.guide-result-row').count();
    const accepted = await page.getByRole('button', { name: '결과 2 채택 취소' }).getAttribute('aria-pressed');
    await page.getByLabel('비교할 결과').selectOption({ label: '결과 2 · 채택됨' });
    const image = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((element) => ({ loaded: element.complete && element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(root, 'synthetic-foot-rule-four-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ rows, accepted, image }));
    if (rows !== 5 || accepted !== 'true' || !image.loaded) throw new Error('New prompt results did not restore.');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
