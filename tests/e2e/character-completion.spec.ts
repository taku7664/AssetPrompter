import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { imageSize } from 'image-size';
import { BODY_REFERENCE_GARMENT } from '../../src/core/character-garment.ts';
import { addBodyBaseline, characterTab, fixturePng, goStep, openWorkById } from './helpers.ts';

test('캐릭터 등록부터 조립·판정·재시도·재열기까지 이어진다', async ({ page, request }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const name = `사용 흐름 검사 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page
    .getByLabel('캐릭터 참조 파일')
    .setInputFiles(['public/ui/panel-border-001.png', 'public/ui/divider-003.png']);
  await page.getByLabel('참조 1 역할').fill('검사용 원본');
  await page.getByLabel('참조 2 역할').fill('검사용 체형 가이드');
  await addBodyBaseline(page);
  await characterTab(page, '기타');
  await page.getByText('체형 가이드', { exact: true }).click();
  await page.getByLabel('가이드 이미지', { exact: true }).selectOption({ index: 2 });
  await page.getByLabel('완성된 4면도와 가이드 조립', { exact: true }).check();
  await goStep(page, '제출 자료 준비');
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');

  await goStep(page, '결과 검수·판정');
  await page.getByRole('button', { name: '결과 이미지 붙여넣기', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '결과 이미지 저장' });
  await dialog.getByText('보낸 내용 수정·기록 (선택)', { exact: true }).click();
  await dialog.getByLabel('사용한 서비스', { exact: true }).fill('자동 화면 검사 · 외부 생성 없음');
  const candidatePath = await fixturePng('four-view-result', 1536, 1024);
  await dialog.getByLabel('생성 결과 이미지 파일').setInputFiles(candidatePath);
  await dialog.getByRole('button', { name: '결과 이미지 저장하고 검수하기', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText(
    '결과 이미지 등록됨 · 아래 검수와 판정을 확인하세요',
  );
  await dialog.getByText('가이드와 결과 조립', { exact: true }).click();
  await dialog.getByRole('button', { name: '조립 미리보기 만들기' }).click();
  await expect(dialog.getByAltText('결과와 가이드 조립 미리보기')).toBeVisible();
  const download = page.waitForEvent('download');
  await dialog.getByRole('link', { name: '조립 PNG 내려받기' }).click();
  const assembled = imageSize(readFileSync((await (await download).path())!));
  const candidateSize = imageSize(readFileSync(candidatePath));
  const guideSize = imageSize(readFileSync('public/ui/divider-003.png'));
  expect(assembled.width).toBe(candidateSize.width + 24 + guideSize.width);
  expect(assembled.height).toBe(Math.max(candidateSize.height, guideSize.height));
  await dialog.getByText('제출 당시 제작·필수·핵심 조건 확인', { exact: true }).click();
  const addTargets = dialog.getByRole('button', { name: /검수에 추가$/ });
  const count = await addTargets.count();
  expect(count).toBeGreaterThan(5);
  for (let i = 0; i < count; i++) {
    await addTargets.nth(i).click();
    await dialog
      .getByLabel(`검수 ${i + 1} 비교 위치`, { exact: true })
      .fill('검사 데이터 · 실제 시각 판정 아님');
    await dialog
      .getByLabel(`검수 ${i + 1} 관찰`, { exact: true })
      .fill('채택 흐름을 확인하기 위한 모의 검수');
    await dialog.getByLabel(`검수 ${i + 1} 판정`, { exact: true }).selectOption('match');
    await dialog.getByLabel('실제 제출문·첨부에 이 조건이 있음을 확인했습니다').nth(i).check();
  }
  await dialog.getByRole('button', { name: '검수 기록 저장', exact: true }).click();
  await dialog.getByLabel('검수 후 판정').selectOption('accepted');
  await dialog.getByLabel('판정 근거').fill('화면 검사에 한한 모의 채택');
  await dialog.getByRole('button', { name: '판정 저장', exact: true }).click();
  await expect(dialog.getByRole('link', { name: '채택한 기준 이미지 내려받기' })).toBeVisible();
  await dialog.getByLabel('검수 후 판정').selectOption('rejected');
  await dialog.getByLabel('판정 근거').fill('모의 채택을 정정하고 반려 흐름 확인');
  await dialog.getByRole('button', { name: '판정 저장', exact: true }).click();
  await expect(dialog.getByText(/현재 기록: 반려/)).toBeVisible();
  await expect(dialog.getByRole('link', { name: '채택한 기준 이미지 내려받기' })).toHaveCount(0);
  await dialog.getByRole('heading', { name: '검수 후 처리' }).scrollIntoViewIfNeeded();
  await page.screenshot({
    path: '.cache/e2e-captures/character-completion/final-flow.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('heading', { name: '검수 후 처리' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.cache/e2e-captures/character-completion/final-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();

  // 결과 창에는 재시도 버튼이 없습니다. 같은 제출 설정으로 다시 시작하는 초안은
  // 서버 경로(CLI가 쓰는 경로)로 받아 저장한 뒤 화면에서 열어 확인합니다.
  const work = (await (await request.get('/api/characters')).json()).find(
    (entry: { name: string }) => entry.name === name,
  );
  const [run] = await (await request.get(`/api/characters/${work.id}/runs`)).json();
  const retry = await (await request.get(`/api/character-runs/${run.id}/retry`)).json();
  expect(retry.draft.character.name).toBe(`${name} · 재시도`);
  expect(retry.draft.character.id).not.toBe(work.id);
  expect(
    (await request.post('/api/characters', { data: { draft: retry.draft, revision: 0 } })).ok(),
  ).toBe(true);
  await page.reload();
  await openWorkById(page, retry.draft.character.id);
  await expect(page.getByLabel('작업 이름', { exact: true })).toHaveValue(`${name} · 재시도`);
  await characterTab(page, '기준복');
  await expect(page.getByLabel('이번 제작의 기준복', { exact: true })).toContainText(
    BODY_REFERENCE_GARMENT.text.split('\n')[0],
  );
  await goStep(page, '제출 자료 준비');
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeEnabled();
});
