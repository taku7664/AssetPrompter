const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 다른 2D 원본 킥';
const note = '큰 원근과 발차기 배치는 따라왔으나 가슴 쪽 돌출과 발가락 형태가 남았습니다. 중립 체형·세부 형태 검수 미합격이며 채택하지 않습니다.';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(path.join(root, 'preview-other-kick-app-prompt.png'));
    await page.getByLabel('결과 1 비교 메모').fill(note);
    const accepted = await page.getByRole('button', { name: '결과 1 채택' }).getAttribute('aria-pressed');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const noteRestored = await page.getByLabel('결과 1 비교 메모').inputValue();
    const unaccepted = await page.getByText('아직 채택한 결과가 없습니다.').count();
    await page.screenshot({ path: path.join(root, 'other-kick-app-unaccepted-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ accepted, unaccepted, noteRestored }));
    if (accepted !== 'false' || !unaccepted || noteRestored !== note) throw new Error('Rejected candidate was not restored.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
