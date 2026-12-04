const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 다른 2D 원본 가면 인물';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.locator('input').first().fill(name);
    await page.getByLabel('근거 이미지 파일 선택').setInputFiles(path.join(root, 'reference-other-2d-masked-figure.jpg'));
    await page.getByLabel('참고할 부분').fill('한 인물이 몸을 뒤로 젖히고 두 팔과 다리를 벌린 자세, 비스듬한 시점, 화면 안에 보이는 두 발');
    await page.getByRole('button', { name: '조건 작성', exact: true }).click();
    await page.getByLabel('적용 대상').fill('인물 A');
    await page.getByRole('button', { name: '제작 요청', exact: true }).click();
    const prompt = page.getByLabel('가이드 제출문');
    await page.getByText('요청문과 레퍼런스 순서를 확인했습니다.').waitFor();
    const content = await prompt.textContent();
    fs.writeFileSync(path.join(root, 'app-exported-pose-prompt-masked-figure.txt'), content, 'utf8');
    await page.screenshot({ path: path.join(root, 'other-masked-app-request.png'), fullPage: true });
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    console.log(JSON.stringify({ name, promptCharacters: [...content].length, promptBytes: Buffer.byteLength(content, 'utf8') }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
