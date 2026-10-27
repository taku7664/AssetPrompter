import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test('가이드 원문·버전·오류 위치·미리보기와 사본 계보를 보존한다', async ({ page, request }) => {
  await page.goto('/guides');
  const name = `동작 가이드 ${Date.now()}`;
  const raw = '  {{standing}}, [from above]\n1.3::holding hands::  ';
  await page.getByLabel('가이드 이름', { exact: true }).fill(name);
  await page.getByLabel('적용 대상', { exact: true }).fill('인물 A와 인물 B');
  await page.getByLabel('가중치 원문', { exact: true }).fill(raw);
  await page
    .getByLabel('관계·범위 보완', { exact: true })
    .fill('A의 왼손으로 B의 오른손을 잡음. 두 사람 모두 바닥에 섬.');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  const works = await (await request.get('/api/guides')).json();
  const work = works.find((w: { name: string }) => w.name === name);
  const first = await (await request.get(`/api/guides/${work.id}`)).json();
  expect(first.draft.text).toBe(raw);
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('button', { name: '요청문 내려받기' })).toBeEnabled();
  await expect(page.locator('pre')).toContainText('약화는 제외가 아니며');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '요청문 내려받기' }).click();
  expect((await downloaded).suggestedFilename()).toBe('포즈·구도-가이드.txt');
  await page.getByLabel('가중치 원문', { exact: true }).fill('{미완성');
  await expect(page.getByRole('button', { name: '요청문 내려받기' })).toBeDisabled();
  await page.getByText('문법 검사와 오류 위치', { exact: true }).click();
  await page.getByRole('button', { name: /1행 1열: 가중치 구간이 닫히지/ }).click();
  expect(
    await page
      .getByLabel('가중치 원문', { exact: true })
      .evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]),
  ).toEqual([0, 1]);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 2 저장됨');
  await page.reload();
  await page.getByLabel('저장한 가이드 열기').selectOption(work.id);
  await expect(page.getByLabel('가중치 원문', { exact: true })).toHaveValue('{미완성');
  await page.getByLabel('가이드 저장 버전').selectOption('1');
  await expect(page.getByLabel('가중치 원문', { exact: true })).toHaveValue(raw);
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '사본 저장', exact: true }).click();
  await expect(page.getByText(`출발한 가이드: ${work.id} · v1`)).toBeVisible();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('button', { name: '요청문 내려받기' })).toBeEnabled();
  await mkdir('docs/validation/weighted-guides', { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: 'docs/validation/weighted-guides/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/validation/weighted-guides/mobile.png', fullPage: true });
  const original = await (await request.get(`/api/guides/${work.id}`)).json();
  expect(original.revision).toBe(2);
  expect(original.draft.text).toBe('{미완성');
});

test('가이드 저장 충돌·되돌리기·전환 취소·분량 초과와 없는 근거를 검사한다', async ({
  page,
  request,
}) => {
  const draft = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '표정 검사',
    kind: 'expression',
    text: '{{smile}}, [blush]',
    target: '인물 A',
    supplement: '',
    references: [],
  };
  await request.post('/api/guides', { data: { draft, revision: 0 } });
  await page.goto('/guides');
  await page.getByLabel('저장한 가이드 열기').selectOption(draft.id);
  await expect(page.getByLabel('가중치 원문', { exact: true })).toHaveValue(draft.text);
  await page.getByLabel('가중치 원문', { exact: true }).fill('{{smile}}, closed mouth');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: '새 가이드', exact: true }).click();
  await expect(page.getByLabel('가중치 원문', { exact: true })).toHaveValue(
    '{{smile}}, closed mouth',
  );
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.getByLabel('가중치 원문', { exact: true })).toHaveValue(draft.text);
  await request.post('/api/guides', {
    data: { draft: { ...draft, text: 'other window' }, revision: 1 },
  });
  await page.getByLabel('가중치 원문', { exact: true }).fill('local edit');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('다른 창에서 저장');
  await expect(page.getByLabel('가중치 원문', { exact: true })).toHaveValue('local edit');
  await page.getByLabel('문자 수 상한 (선택)').fill('5');
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(
    page.getByText('분량 기준을 초과했습니다. 원문을 자르지 않았습니다.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('pre')).toContainText('local edit');
  await expect(page.getByRole('button', { name: '요청문 내려받기' })).toBeDisabled();
  const missing = await request.post('/api/guide-preview', {
    data: { draft: { ...draft, references: [{ id: 'ref', fileId: 'missing', region: '표정' }] } },
  });
  expect((await missing.json()).errors.join()).toContain('근거 파일');
  const forbidden = await request.post('/api/guides', {
    headers: { origin: 'https://example.com' },
    data: { draft, revision: 2 },
  });
  expect(forbidden.status()).toBe(403);
});

test('스타일의 근거 이미지를 저장·재열기하되 요청문에 자동 첨부하지 않는다', async ({
  page,
  request,
}) => {
  await page.goto('/guides');
  await page.getByLabel('종류', { exact: true }).selectOption('style');
  await page.getByLabel('가이드 이름', { exact: true }).fill(`스타일 근거 ${Date.now()}`);
  await page.getByLabel('적용 대상', { exact: true }).fill('장면 전체');
  await page.getByLabel('가중치 원문', { exact: true }).fill('{{watercolor}}, [lineart]');
  await page
    .getByLabel('근거 이미지 등록', { exact: true })
    .setInputFiles({
      name: 'reference.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    });
  await page.getByLabel('근거 1의 참고 영역', { exact: true }).fill('색 번짐과 선 처리만');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  const name = await page.getByLabel('가이드 이름', { exact: true }).inputValue();
  const works = await (await request.get('/api/guides')).json();
  const id = works.find((w: { name: string }) => w.name === name).id;
  await page.reload();
  await page.getByLabel('저장한 가이드 열기').selectOption(id);
  await expect(page.getByLabel('근거 1의 참고 영역', { exact: true })).toHaveValue(
    '색 번짐과 선 처리만',
  );
  await expect(page.getByRole('img', { name: '근거 이미지 1' })).toBeVisible();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('button', { name: '요청문 내려받기' })).toBeEnabled();
  await expect(page.locator('pre')).toContainText('[스타일 가이드 / 적용 대상: 장면 전체]');
  await expect(page.locator('pre')).not.toContainText('색 번짐과 선 처리만');
  const saved = await (await request.get(`/api/guides/${id}`)).json();
  await expect(page.locator('pre')).not.toContainText(saved.draft.references[0].fileId);
});
