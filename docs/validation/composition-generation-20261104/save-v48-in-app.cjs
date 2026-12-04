// Browser-level diagnostic: preserve the existing failed guide and save a copy.
const { chromium } = require('playwright');
const path = require('path');

const root = __dirname;
const name = '포즈 진단 · 수동 축 보정 결과';

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const response = await page.goto('http://127.0.0.1:4317/pose');
    if (response.status() !== 200) throw new Error(`pose HTTP ${response.status()}`);

    await page.getByRole('button', { name: '열기', exact: true }).click();
    const original = page.locator('button').filter({ hasText: '구도 Goal 검증 · 미합격 후보 보관' });
    await original.waitFor();
    await original.click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    await page.locator('input').first().fill(name);
    await page.getByLabel('결과 이미지 파일 선택').setInputFiles(path.join(root, 'preview-v48-manual-geometry-polish.png'));
    const note = page.getByLabel('결과 2 비교 메모');
    await note.waitFor();
    await note.fill('수동 축 합성·이미지 다듬기 결과입니다. 원본 자세와 대체로 맞고 매끈한 중립 몸체, 세로 손잡이 접촉, 곧은 검 축과 화면 아래 잘림을 확인했습니다. 정확한 관절 위치와 범용 자동 재현은 검증하지 않았습니다.');
    await page.getByRole('button', { name: '결과 2 채택' }).click();
    await page.screenshot({ path: path.join(root, 'v48-app-before-save.png'), fullPage: true });
    await page.getByRole('button', { name: '사본 저장', exact: true }).click();
    await page.getByText('사본으로 저장했습니다.').waitFor();
    await page.screenshot({ path: path.join(root, 'v48-app-saved.png'), fullPage: true });

    // Read the saved copy back through the ordinary Open control.
    await page.getByRole('button', { name: '열기', exact: true }).click();
    const savedName = `${name} · 사본`;
    const copy = page.locator('button').filter({ hasText: savedName });
    await copy.waitFor();
    await copy.click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const candidateImage = page.getByRole('img', { name: '비교할 결과 이미지' });
    const imageLoaded = await candidateImage.evaluate((img) => img.complete && img.naturalWidth > 0);
    const selected = await page.getByRole('combobox', { name: '비교할 결과' }).inputValue();
    const adopted = await page.getByRole('button', { name: '결과 2 채택 취소' }).getAttribute('aria-pressed');
    const noteRestored = await page.getByLabel('결과 2 비교 메모').inputValue();
    await page.screenshot({ path: path.join(root, 'v48-app-reopened.png'), fullPage: true });
    console.log(JSON.stringify({ savedName, imageLoaded, selected, adopted, noteRestored }, null, 2));
    if (!imageLoaded || adopted !== 'true' || !noteRestored.includes('수동 축 합성')) {
      throw new Error('Saved copy did not restore the accepted manual candidate.');
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
