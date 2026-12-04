const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 다른 2D 원본 킥';
const note = '원본 요청문 결과를 별도 이미지 편집으로 보정한 진단 후보입니다. 몸통 돌출은 줄었으나 가까운 발의 형태가 원본과 달라 채택하지 않습니다. 앱 기본 생성 결과가 아닙니다.';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(path.join(root, 'preview-other-kick-torso-foot-edit-v2.png'));
    await page.getByLabel('결과 2 비교 메모').fill(note);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const restored = await page.getByLabel('결과 2 비교 메모').inputValue();
    const unaccepted = await page.getByText('아직 채택한 결과가 없습니다.').count();
    await page.screenshot({ path: path.join(root, 'other-kick-two-unaccepted-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ restored, unaccepted }));
    if (restored !== note || !unaccepted) throw new Error('Diagnostic candidate was not restored.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
