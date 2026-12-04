import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fixtureBytes, goStep, openWorkById } from './helpers.ts';

// 값이 든 textarea는 라벨 글자에 내용이 섞이므로 역할과 이름으로 찾습니다.
const tagBox = (page: Page) =>
  page.getByRole('textbox', { name: '기준 이미지에서 확인한 태그·가중치', exact: true });

/** 첫 단계에서 레퍼런스 한 장을 넣고 참고할 부분을 적습니다. 요청문 검사가 둘 다 요구합니다. */
async function addReference(page: Page, name: string, region: string) {
  await page.getByLabel('근거 이미지 파일 선택').setInputFiles({
    name: 'reference.png',
    mimeType: 'image/png',
    buffer: await fixtureBytes(name),
  });
  await page.getByLabel('참고할 부분', { exact: true }).fill(region);
}

test('가이드 원문·버전·오류 위치·미리보기와 사본 계보를 보존한다', async ({ page, request }) => {
  await page.goto('/guides');
  const name = `동작 가이드 ${Date.now()}`;
  const raw = '  {{standing}}, [from above]\n1.3::holding hands::  ';
  await page.getByLabel('가이드 이름', { exact: true }).fill(name);
  await addReference(page, 'pose-reference', '두 사람의 손 위치');
  await goStep(page, '동작·구도 작성');
  await page.getByLabel('적용 대상', { exact: true }).fill('인물 A와 인물 B');
  await page.getByRole('combobox', { name: '손에 든 소품', exact: true }).selectOption('none');
  await tagBox(page).fill(raw);
  await page
    .getByLabel(/^관계·범위 보완/)
    .fill('A의 왼손으로 B의 오른손을 잡음. 두 사람 모두 바닥에 섬.');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  const works = await (await request.get('/api/guides')).json();
  const work = works.find((w: { name: string }) => w.name === name);
  const first = await (await request.get(`/api/guides/${work.id}`)).json();
  expect(first.draft.text).toBe(raw);
  await goStep(page, '기준 이미지 준비');
  const download = page.getByRole('button', { name: '요청문 파일 저장', exact: true });
  await expect(download).toBeEnabled();
  await expect(page.getByLabel('가이드 제출문')).toContainText('약화는 제외가 아니며');
  const downloaded = page.waitForEvent('download');
  await download.click();
  expect((await downloaded).suggestedFilename()).toBe('포즈·구도-가이드.txt');
  await goStep(page, '동작·구도 작성');
  await tagBox(page).fill('{미완성');
  await goStep(page, '기준 이미지 준비');
  await expect(download).toBeDisabled();
  await goStep(page, '동작·구도 작성');
  await page.getByText(/^문법 검사 상세/).click();
  await page.getByRole('button', { name: /1행 1열 · 가중치 구간이 닫히지/ }).click();
  expect(
    await tagBox(page).evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]),
  ).toEqual([0, 1]);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 2 저장됨');
  await page.reload();
  await openWorkById(page, work.id);
  await goStep(page, '동작·구도 작성');
  await expect(tagBox(page)).toHaveValue('{미완성');
  await openWorkById(page, work.id, 1);
  await goStep(page, '동작·구도 작성');
  await expect(tagBox(page)).toHaveValue(raw);
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
  await expect(page.getByText('과거 버전입니다. 수정한 내용은 사본으로 저장하세요.')).toBeVisible();
  await page.getByRole('button', { name: '사본 저장', exact: true }).click();
  await expect(page.getByLabel('가이드 이름', { exact: true })).toHaveValue(`${name} · 사본`);
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  // 화면은 출발한 가이드를 따로 보여 주지 않으므로 저장된 사본에서 확인합니다.
  const copies = await (await request.get('/api/guides')).json();
  const copy = copies.find((w: { name: string }) => w.name === `${name} · 사본`);
  const copyData = await (await request.get(`/api/guides/${copy.id}`)).json();
  expect(copyData.draft.basedOn).toEqual({ guideId: work.id, revision: 1 });
  await goStep(page, '기준 이미지 준비');
  await expect(download).toBeEnabled();
  await mkdir('.cache/e2e-captures/weighted-guides', { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({
    path: '.cache/e2e-captures/weighted-guides/desktop.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.cache/e2e-captures/weighted-guides/mobile.png', fullPage: true });
  const original = await (await request.get(`/api/guides/${work.id}`)).json();
  expect(original.revision).toBe(2);
  expect(original.draft.text).toBe('{미완성');
});

test('가이드 저장 충돌·되돌리기·전환 취소·분량 초과와 없는 근거를 검사한다', async ({
  page,
  request,
}) => {
  const image = await (
    await request.post('/api/images', {
      headers: { 'Content-Type': 'image/png', 'X-File-Name': 'expression.png' },
      data: await fixtureBytes('expression-reference'),
    })
  ).json();
  const draft = {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '표정 검사',
    kind: 'expression',
    text: '{{smile}}, [blush]',
    target: '인물 A',
    supplement: '',
    references: [{ id: 'ref', fileId: image.fileId, region: '입꼬리와 볼' }],
  };
  expect((await request.post('/api/guides', { data: { draft, revision: 0 } })).status()).toBe(201);
  await page.goto('/expression');
  await openWorkById(page, draft.id);
  await goStep(page, '표정 작성');
  await expect(tagBox(page)).toHaveValue(draft.text);
  await tagBox(page).fill('{{smile}}, closed mouth');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: '새 작업', exact: true }).click();
  await expect(tagBox(page)).toHaveValue('{{smile}}, closed mouth');
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(tagBox(page)).toHaveValue(draft.text);
  await request.post('/api/guides', {
    data: { draft: { ...draft, text: 'other window' }, revision: 1 },
  });
  await tagBox(page).fill('local edit');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('다른 창에서 저장');
  await expect(tagBox(page)).toHaveValue('local edit');
  await goStep(page, '기준 이미지 준비');
  const download = page.getByRole('button', { name: '요청문 파일 저장', exact: true });
  await expect(download).toBeEnabled();
  await page.getByText('문자 수 상한 설정', { exact: true }).click();
  await page.getByLabel('상한 문자 수', { exact: true }).fill('5');
  await expect(
    page.getByText('분량 기준을 초과했습니다. 원문을 자르지 않았습니다.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('가이드 제출문')).toContainText('local edit');
  await expect(download).toBeDisabled();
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

test('스타일의 근거 이미지를 저장·재열기하고 요청문에는 참고할 부분만 싣는다', async ({
  page,
  request,
}) => {
  await page.goto('/style');
  await page.getByLabel('가이드 이름', { exact: true }).fill(`스타일 근거 ${Date.now()}`);
  await addReference(page, 'style-reference', '색 번짐과 선 처리만');
  await goStep(page, '스타일 작성');
  await page.getByLabel('적용 대상', { exact: true }).fill('장면 전체');
  await tagBox(page).fill('{{watercolor}}, [lineart]');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  const name = await page.getByLabel('가이드 이름', { exact: true }).inputValue();
  const works = await (await request.get('/api/guides')).json();
  const id = works.find((w: { name: string }) => w.name === name).id;
  await page.reload();
  await openWorkById(page, id);
  await expect(page.getByLabel('참고할 부분', { exact: true })).toHaveValue('색 번짐과 선 처리만');
  await expect(page.getByRole('img', { name: '화풍 근거 1' })).toBeVisible();
  // 스타일 작업실은 요청문을 화면에 띄우지 않으므로 같은 저장본으로 요청문 검사를 직접 부릅니다.
  const saved = await (await request.get(`/api/guides/${id}`)).json();
  const preview = await (
    await request.post('/api/guide-preview', { data: { draft: saved.draft } })
  ).json();
  expect(preview.ok).toBe(true);
  expect(preview.prompt).toContain('[스타일 기준 이미지 선택 / 적용 대상: 장면 전체]');
  // 첨부할 레퍼런스는 번호와 참고할 부분으로만 적히고, 파일 자체는 요청문에 들어가지 않습니다.
  expect(preview.prompt).toContain('이미지 1: 색 번짐과 선 처리만');
  expect(preview.prompt).not.toContain(saved.draft.references[0].fileId);
});
