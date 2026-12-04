import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { characterExport } from '../../src/core/character-export.ts';
import { BODY_REFERENCE_GARMENT } from '../../src/core/character-garment.ts';
import { addBodyBaseline, fixturePng, goStep } from './helpers.ts';

test('준비·실제 제출·결과 없음과 검수 전 이미지를 구분해 다시 연다', async ({ page, request }) => {
  test.setTimeout(90000);
  const post = async (path: string, data: unknown) => {
    const response = await request.post(`/api${path}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const name = `제출 기록 검사 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page.getByLabel('캐릭터 참조 파일').setInputFiles('public/ui/panel-border-001.png');
  await page.getByLabel('참조 1 역할').fill('검사용 원본');
  await addBodyBaseline(page);
  await goStep(page, '제출 자료 준비');
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  const work = (await (await request.get('/api/characters')).json()).find(
    (entry: { name: string }) => entry.name === name,
  );

  // 화면은 결과 이미지를 넣을 때 제출과 결과를 한 번에 기록합니다.
  // 고쳐서 보냈지만 이미지를 받지 못한 기록은 같은 서버 경로(CLI가 쓰는 경로)로 만듭니다.
  const { run: failed } = await post(`/characters/${work.id}/runs`, { revision: 1 });
  expect(failed.prompt).toContain('검사용 원본');
  expect(failed.prompt).toContain(BODY_REFERENCE_GARMENT.text.split('\n')[0]);
  const html = characterExport(
    failed,
    'prepared',
    new Map([
      [
        failed.images[0].fileId,
        `data:image/png;base64,${readFileSync('public/ui/panel-border-001.png').toString('base64')}`,
      ],
    ]),
  );
  expect(html).toContain('실제 제출 전');
  const offlinePath = test.info().outputPath('submission.html');
  writeFileSync(offlinePath, html);
  const offline = await page.context().newPage();
  await offline.goto(pathToFileURL(offlinePath).href);
  await expect(offline.getByLabel('제출문')).toHaveValue(failed.prompt);
  const imageDownload = offline.waitForEvent('download');
  await offline.getByRole('link', { name: '이미지 1 내려받기' }).click();
  const exportedImage = await imageDownload;
  expect(readFileSync((await exportedImage.path())!)).toEqual(
    readFileSync('public/ui/panel-border-001.png'),
  );
  await offline.close();
  await post(`/character-runs/${failed.id}/submission`, {
    prompt: failed.prompt + '\n화면 검사에서 추가한 문구',
    fileIds: failed.images.map((image: { fileId: string }) => image.fileId),
    service: '브라우저 검사 · 실제 외부 제출 아님',
    model: '',
    note: '',
  });
  await post(`/character-runs/${failed.id}/outcome`, {
    status: 'no_image',
    reason: '검사용 실패 응답',
  });

  await goStep(page, '결과 검수·판정');
  await page.getByRole('button', { name: '결과 이미지 붙여넣기', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '결과 이미지 저장' });
  await expect(dialog.getByRole('status')).toHaveText('결과 이미지 없음 · 검사용 실패 응답');
  await dialog.getByRole('button', { name: '새 결과 이미지 등록', exact: true }).click();
  await dialog.getByText('보낸 내용 수정·기록 (선택)', { exact: true }).click();
  await dialog.getByText('요청문이나 첨부를 바꿔 제출했다면 수정', { exact: true }).click();
  // 새로 준비한 입력에는 앞 기록에서 고쳐 보낸 문구가 섞이지 않습니다.
  await expect(dialog.getByLabel('실제 제출한 입력', { exact: true })).toHaveValue(failed.prompt);
  await dialog.getByLabel('사용한 서비스', { exact: true }).fill('브라우저 검사');
  const record = dialog.getByRole('button', { name: '결과 이미지 저장하고 검수하기', exact: true });
  await expect(record).toBeDisabled();
  await dialog
    .getByLabel('생성 결과 이미지 파일')
    .setInputFiles(await fixturePng('shorts-result', 1536, 1024));
  await record.click();
  await expect(dialog.getByRole('status')).toHaveText(
    '결과 이미지 등록됨 · 아래 검수와 판정을 확인하세요',
  );
  await dialog.getByRole('button', { name: '검수 항목 추가', exact: true }).click();
  await dialog.getByLabel('검수 1 항목 이름').fill('시점 순서');
  await dialog.getByLabel('검수 1 목표 조건').fill('정면·좌측면·후면·우측면');
  await dialog.getByLabel('검수 1 비교 위치').fill('후보 전체 패널');
  await dialog.getByLabel('검수 1 판정').selectOption('match');
  await dialog.getByLabel('검수 1 관찰').fill('화면 검사에서 네 패널의 순서 확인');
  await dialog.getByRole('button', { name: '검수 기록 저장', exact: true }).click();
  await expect(
    dialog.getByText('검수 버전 1 저장됨 · 기준 자료 채택 아님', { exact: true }),
  ).toBeVisible();
  await dialog.getByLabel('검수 1 판정').selectOption('unverifiable');
  await dialog.getByLabel('검수 1 관찰').fill('정확한 측면 각도는 이미지에서 측정하지 않음');
  await dialog.getByRole('button', { name: '검수 기록 저장', exact: true }).click();
  await expect(
    dialog.getByText('검수 버전 2 저장됨 · 기준 자료 채택 아님', { exact: true }),
  ).toBeVisible();
  await dialog.getByText('이전 검수 기록 · 2개', { exact: true }).click();
  await expect(dialog.getByText('시점 순서 · 일치', { exact: true })).toBeVisible();
  await expect(dialog.getByText('시점 순서 · 확인 불가', { exact: true })).toBeVisible();
  await dialog.getByText('이전 검수 기록 · 2개', { exact: true }).click();
  await dialog.getByText('제출 당시 제작·필수·핵심 조건 확인', { exact: true }).click();
  await dialog.getByRole('button', { name: '기준복 검수에 추가', exact: true }).click();
  await expect(dialog.getByLabel('검수 2 목표 조건')).toHaveValue(BODY_REFERENCE_GARMENT.text);
  await expect(dialog.getByLabel('검수 2 목표 조건')).toHaveAttribute('readonly', '');
  await dialog.getByLabel('검수 2 비교 위치').fill('네 패널');
  await dialog.getByLabel('검수 2 판정').selectOption('match');
  await dialog.getByLabel('검수 2 관찰').fill('화면 검사용 판정');
  await expect(dialog.getByText('기준복 · 제출 내용 확인 필요', { exact: true })).toBeVisible();
  await dialog.getByLabel('실제 제출문·첨부에서 이 조건이 빠졌습니다').check();
  await expect(dialog.getByText('기준복 · 입력에서 누락', { exact: true })).toBeVisible();
  await dialog.getByLabel('실제 제출문·첨부에 이 조건이 있음을 확인했습니다').check();
  await expect(dialog.getByText('기준복 · 일치', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('실제 제출문·첨부에서 이 조건이 빠졌습니다')).not.toBeChecked();
  await dialog.getByRole('button', { name: '검수 기록 저장', exact: true }).click();
  await expect(
    dialog.getByText('검수 버전 3 저장됨 · 기준 자료 채택 아님', { exact: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: '항목 2 수치 측정', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '검수 기록 저장', exact: true })).toBeDisabled();
  await dialog
    .getByLabel('측정 이름', { exact: true })
    .fill('계산 검사 좌표 · 실제 체형 측정 아님');
  await dialog.getByAltText('기준점을 찍을 측정 이미지').click({ position: { x: 100, y: 40 } });
  await expect(dialog.locator('.measurement-point')).toHaveCount(1);
  await dialog
    .getByText('좌표 직접 입력 · 이미지 왼쪽 위 0, 오른쪽 아래 1', { exact: true })
    .click();
  for (const [index, y] of [0.1, 0.2, 0.9].entries()) {
    await dialog.getByLabel(`측정점 ${index + 1} x`, { exact: true }).fill('0.5');
    await dialog.getByLabel(`측정점 ${index + 1} y`, { exact: true }).fill(String(y));
  }
  await expect(dialog.getByText('측정값: 8.0000', { exact: true })).toBeVisible();
  await dialog
    .locator('.measurement-viewport')
    .evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: '.cache/e2e-captures/character-runs/measurement.png' });
  await expect(
    dialog.getByRole('button', { name: '측정값을 검수에 추가', exact: true }),
  ).toBeDisabled();
  await dialog
    .getByLabel('기준점이 실제로 보이고 같은 시점의 신체를 측정했음을 확인했습니다')
    .check();
  await dialog.getByRole('button', { name: '측정값을 검수에 추가', exact: true }).click();
  await dialog.getByRole('button', { name: '검수 기록 저장', exact: true }).click();
  await expect(
    dialog.getByText('검수 버전 4 저장됨 · 기준 자료 채택 아님', { exact: true }),
  ).toBeVisible();
  await dialog.getByText('제출 당시 제작·필수·핵심 조건 확인', { exact: true }).click();
  await dialog
    .getByRole('heading', { name: '원본·후보 비교', exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: '.cache/e2e-captures/character-runs/comparison.png',
    fullPage: true,
  });
  await page.screenshot({
    path: '.cache/e2e-captures/character-runs/run-record.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({
    path: '.cache/e2e-captures/character-runs/run-mobile.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await goStep(page, '결과 검수·판정');
  await page.getByRole('button', { name: '저장한 결과 검수하기', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText(
    '결과 이미지 등록됨 · 아래 검수와 판정을 확인하세요',
  );
  await expect(dialog.getByLabel('검수 1 판정')).toHaveValue('unverifiable');
  await expect(dialog.getByLabel('검수 1 관찰')).toHaveValue(
    '정확한 측면 각도는 이미지에서 측정하지 않음',
  );
  // 다시 열면 판정이 끝난 묶음은 접혀 있으므로 측정 근거가 든 묶음을 폅니다.
  await dialog.getByText(/^제작 설정 · 1개/).click();
  await expect(
    dialog
      .getByText('계산 검사 좌표 · 실제 체형 측정 아님 · 등신: 8.0000 · 근거 보기', { exact: true })
      .first(),
  ).toBeVisible();
  await dialog.getByText('이전 결과 보기', { exact: true }).click();
  await dialog.getByLabel('제출 기록 선택').selectOption({ label: '#1 · 버전 1 · 이미지 없음' });
  await expect(dialog.getByRole('status')).toContainText('검사용 실패 응답');
  await dialog.getByText('실제 제출한 입력·이미지 확인', { exact: true }).click();
  await expect(dialog.locator('pre')).toContainText('화면 검사에서 추가한 문구');
  await dialog
    .getByLabel('제출 기록 선택')
    .selectOption({ label: '#2 · 버전 1 · 결과 이미지 등록됨' });
  await dialog.getByText('실제 제출한 입력·이미지 확인', { exact: true }).click();
  await expect(dialog.locator('pre').first()).not.toContainText('화면 검사에서 추가한 문구');
});
