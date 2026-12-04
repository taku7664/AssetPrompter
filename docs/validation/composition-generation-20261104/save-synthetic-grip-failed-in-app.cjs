const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 선명한 손잡이 합성 원본';
const note = '진단용으로 만든 선명한 2D 원본과 앱 요청문만 사용했습니다. 손은 세로 손잡이를 감싸고 검 축은 이어지지만, 원본의 지지 발과 머리 위 여백을 보존하지 못해 전체 미합격입니다. 실제 다운로드 원본의 성공으로 세지 않습니다.';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(path.join(root, 'preview-synthetic-clear-grip-app-prompt.png'));
    await page.getByLabel('결과 1 비교 메모').fill(note);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const restored = await page.getByLabel('결과 1 비교 메모').inputValue();
    const unaccepted = await page.getByText('아직 채택한 결과가 없습니다.').count();
    const image = await page.getByRole('img', { name: '비교할 결과 이미지' }).evaluate((element) => ({ loaded: element.complete && element.naturalWidth > 0, src: element.getAttribute('src') }));
    await page.screenshot({ path: path.join(root, 'synthetic-grip-failed-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ restored: restored === note, unaccepted, image }));
    if (restored !== note || !unaccepted || !image.loaded) throw new Error('Failed candidate was not restored.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
