const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const sourceName = '포즈 진단 · 다른 2D 원본 가면 인물';
const copyName = '포즈 진단 · 다른 2D 가면 인물 첫 생성';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: sourceName }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(path.join(root, 'preview-other-masked-foot-rule-first.png'));
    await page.locator('.guide-result-row').first().waitFor();
    await page.getByLabel('결과 1 비교 메모').fill('다운로드 폴더의 다른 2D 전신 원본과 앱의 새 공통 요청문으로 처음 생성한 결과입니다. 두 발·벌린 다리·뒤로 젖힌 몸통·두 팔의 큰 방향은 보존됐습니다. 고개 각도·손가락·카메라의 정밀 일치는 미확인이고 독립 반복 3회도 아직 하지 않았습니다. 소품 없는 원본이므로 파지·소품 축은 검증 대상이 아닙니다.');
    await page.getByRole('button', { name: '결과 1 채택' }).click();
    await page.locator('input').first().fill(copyName);
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: `${copyName} · 사본` }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const rows = await page.locator('.guide-result-row').count();
    const accepted = await page.getByRole('button', { name: '결과 1 채택 취소' }).getAttribute('aria-pressed');
    const image = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((element) => ({ loaded: element.complete && element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(root, 'other-masked-foot-rule-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ rows, accepted, image }));
    if (rows !== 1 || accepted !== 'true' || !image.loaded) throw new Error('Result did not restore.');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
