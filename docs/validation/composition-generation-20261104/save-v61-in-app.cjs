const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 직접 무소품 바탕 축 보정';
const note = '원본→소품 없는 자세 바탕→몸통 중립화→앱 수동 축 보정→표면 다듬기 결과입니다. 이 작업의 비교 후보로 선택했습니다. 원본에서 같은 조건 3회 반복은 출력 안전 검사로 완료하지 못했고 앱 기본 자동 생성 방식으로 검증되지 않았습니다.';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    if (await page.locator('.guide-result-row').count() !== 2) throw new Error('Unexpected candidate count before upload.');
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(path.join(root, 'preview-v61-direct-pipeline-polish.png'));
    await page.getByLabel('결과 3 비교 메모').fill(note);
    await page.getByRole('button', { name: '결과 3 채택' }).click();
    await page.screenshot({ path: path.join(root, 'v61-app-before-save.png'), fullPage: true });
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const count = await page.locator('.guide-result-row').count();
    const accepted = await page.getByRole('button', { name: '결과 3 채택 취소' }).getAttribute('aria-pressed');
    const restored = await page.getByLabel('결과 3 비교 메모').inputValue();
    const image = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((element) => ({ loaded: element.complete && element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(root, 'v61-app-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ count, accepted, noteRestored: restored === note, image }));
    if (count !== 3 || accepted !== 'true' || restored !== note || !image.loaded) throw new Error('Saved result did not restore.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
