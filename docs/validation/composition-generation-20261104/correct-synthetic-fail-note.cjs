const { chromium } = require('playwright');

const name = '포즈 진단 · 선명한 손잡이 합성 원본';
const note = '진단용 합성 2D 원본과 앱 요청문만 사용했습니다. 손은 세로 손잡이를 감싸고 검 축은 이어지지만, 원본에서 보이던 지지 발이 사라져 기본 결과는 미합격입니다. 머리 위 차이는 머리카락 제거 영향이 있어 별도 구도 오류로 단정하지 않습니다. 실제 다운로드 원본의 성공으로 세지 않습니다.';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto('http://127.0.0.1:4317/pose');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    if (await page.locator('.guide-result-row').count() !== 1) throw new Error('Unexpected source guide state.');
    await page.getByLabel('결과 1 비교 메모').fill(note);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.getByText('저장했습니다.').waitFor();
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.locator('button').filter({ hasText: name }).first().click();
    await page.getByText('저장한 가이드를 열었습니다.').waitFor();
    await page.getByRole('button', { name: /결과 비교·보관/ }).click();
    const restored = await page.getByLabel('결과 1 비교 메모').inputValue();
    const unaccepted = await page.getByText('아직 채택한 결과가 없습니다.').count();
    console.log(JSON.stringify({ restored: restored === note, unaccepted }));
    if (restored !== note || !unaccepted) throw new Error('Corrected note did not restore.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
