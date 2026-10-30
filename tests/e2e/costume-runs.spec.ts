import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openWorkById } from './helpers.ts';

test('의상 제출 묶음·결과·반려·재시도를 화면에서 기록한다', async ({ page }) => {
  test.setTimeout(60000);
  const basePng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==',
    'base64',
  );
  // 반복 검사 저장소에서 과거 반려 후보와 같은 해시를 재사용하지 않습니다.
  const png = Buffer.concat([basePng, Buffer.from(`source-${Date.now()}`)]);
  const candidatePng = Buffer.concat([basePng, Buffer.from(`candidate-${Date.now()}`)]);
  const upload = await page.request.post('/api/images', {
    headers: { 'Content-Type': 'image/png', 'X-File-Name': 'fixture.png' },
    data: png,
  });
  const image = await upload.json();
  const id = `costume-runs-${Date.now()}`;
  const draft = {
    schemaVersion: 1,
    id,
    name: id,
    references: [{ id: 'ref', fileId: image.fileId, useFor: '기능 검사용 참조' }],
    components: [{ id: 'coat', name: '외투' }],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: ['앞', '뒤', '허리', '팔', '밑단', '분리'].map((title) => ({
      title,
      componentIds: ['coat'],
      unknownIds: [],
    })),
  };
  expect(
    (await page.request.post('/api/costumes', { data: { draft, revision: 0 } })).status(),
  ).toBe(201);
  await page.goto('/costume');
  await openWorkById(page, id);
  await page.getByRole('button', { name: '의상 제출·결과 기록' }).click();
  await page.getByRole('button', { name: '현재 저장 버전으로 제출 준비' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '준비한 의상 제출 자료 내려받기' }).click();
  expect((await download).suggestedFilename()).toMatch(/^costume-.*-prepared.html$/);
  await page
    .getByText('실제 제출 내용 · 외부 서비스에 보낸 뒤 기록하세요', { exact: true })
    .click();
  await page.getByLabel('사용한 서비스').fill('모의 기능 검사');
  await page.getByRole('button', { name: '실제 의상 제출 기록', exact: true }).click();
  await page
    .getByLabel('의상 후보 이미지 등록')
    .setInputFiles({ name: 'candidate.png', mimeType: 'image/png', buffer: candidatePng });
  await page.getByRole('button', { name: '의상 결과 이미지 기록' }).click();
  await expect(page.getByAltText('의상 검수 후보')).toBeVisible();
  await page.getByText(/제출 당시 검수 목표 ·/).click();
  await page.getByRole('button', { name: '검수에 추가', exact: true }).first().click();
  await page.getByLabel('입력 전달 확인').selectOption('present');
  await page.getByLabel('검수 부위', { exact: true }).fill('전체 시트');
  await page.getByLabel('의상 검수 판정', { exact: true }).selectOption('mismatch');
  await page.getByLabel('관찰 근거').fill('모의 후보는 흰 이미지여서 여섯 패널이 없음');
  await page.getByRole('button', { name: '의상 검수 저장' }).click();
  await page.getByLabel('최종 의상 판정').selectOption('accepted');
  await page.getByLabel('판정 이유').fill('미검수 채택 차단 검사');
  await page.getByRole('button', { name: '의상 판정 저장' }).click();
  await expect(page.getByRole('alert')).toContainText('채택할 수 없습니다');
  await page.getByLabel('최종 의상 판정').selectOption('rejected');
  await page.getByLabel('판정 이유').fill('시트 구성 불일치');
  await page.getByRole('button', { name: '의상 판정 저장' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: '의상 판정을 기록했습니다' }),
  ).toBeVisible();
  await page.getByText('검수·판정 이력', { exact: true }).click();
  await expect(page.getByText('반려 · 검수 v1 · 시트 구성 불일치')).toBeVisible();
  await mkdir('docs/validation/costume-workflow', { recursive: true });
  await page.getByText(/제출 당시 검수 목표 ·/).click();
  await page.getByAltText('의상 검수 후보').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/costume-workflow/review-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByAltText('의상 검수 후보').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/validation/costume-workflow/review-mobile.png' });
  await page.getByRole('button', { name: '이 제출 설정으로 의상 재시도' }).click();
  await expect(page.getByLabel('의상 이름', { exact: true })).toHaveValue(`${id} · 재시도`);
  await expect(page.getByAltText('1번째 의상 참조')).toHaveCount(1);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
});
