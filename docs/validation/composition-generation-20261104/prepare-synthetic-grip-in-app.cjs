const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 선명한 손잡이 합성 원본';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.locator('input').first().fill(name);
    await page.getByLabel('근거 이미지 파일 선택').setInputFiles(path.join(root, 'reference-synthetic-clear-grip.png'));
    await page.getByLabel('참고할 부분').fill('한 인물의 자세, 낮은 시점, 손과 검의 접촉, 화면 아래에서 잘리는 다리');
    await page.getByRole('button', { name: '조건 작성', exact: true }).click();
    await page.getByLabel('적용 대상').fill('인물 A');
    await page.getByRole('button', { name: '제작 요청', exact: true }).click();
    await page.getByText('요청문과 레퍼런스 순서를 확인했습니다.').waitFor();
    await page.waitForFunction(() => (document.querySelector('pre[aria-label="가이드 제출문"]')?.textContent?.length ?? 0) > 500);
    const prompt = await page.getByLabel('가이드 제출문').textContent();
    fs.writeFileSync(path.join(root, 'app-exported-pose-prompt-synthetic-grip.txt'), prompt, 'utf8');
    await page.screenshot({ path: path.join(root, 'synthetic-grip-app-request.png'), fullPage: true });
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    console.log(JSON.stringify({ name, characters: [...prompt].length }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
