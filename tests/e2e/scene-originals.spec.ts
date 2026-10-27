import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';

test('원본 시험의 확인·순서·저장·내보내기와 모드 전환 취소를 검사한다', async ({
  page,
  request,
}) => {
  const id = randomUUID();
  const name = `원본 시험 ${id.slice(0, 8)}`;
  const pixels = await page.evaluate((text) => {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 120;
    const ctx = canvas.getContext('2d')!;
    return ['#dbeafe', '#fde68a'].map((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 240, 120);
      ctx.fillStyle = '#111';
      ctx.fillText(`${text}-${i}`, 10, 60);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  }, id);
  const fileIds: string[] = [];
  for (const data of pixels) {
    const response = await request.post('/api/images', {
      headers: { 'Content-Type': 'image/png', 'X-File-Name': 'original-fixture.png' },
      data: Buffer.from(data, 'base64'),
    });
    expect(response.ok()).toBe(true);
    fileIds.push((await response.json()).fileId);
  }
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id,
    name,
    sections: [...CHARACTER_SECTIONS],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
    images: [
      { id: 'front', fileId: fileIds[0], role: '얼굴 앞면', ignore: '옷' },
      { id: 'back', fileId: fileIds[1], role: '머리 후면', ignore: '배경' },
    ],
    fields: [
      {
        id: 'scar',
        section: '고유 특징',
        label: '흉터',
        scope: '왼쪽 볼',
        unit: '',
        original: { state: 'value', value: '세로 흉터' },
        evidence: [{ imageId: 'front', region: '왼쪽 볼' }],
        candidates: [],
        acceptedId: null,
        included: true,
        required: true,
        critical: true,
        delivery: 'both',
        rangeMode: 'range',
        chosenValue: null,
        unresolvedAction: '',
        derived: null,
      },
    ],
  });
  expect((await request.post('/api/characters', { data: { draft, revision: 0 } })).ok()).toBe(true);
  await page.goto('/scene');
  await page.getByLabel('장면 이름', { exact: true }).fill(name);
  await page.getByLabel('이번 생성 목표').fill('인물 한 명이 서 있는 장면');
  await page.getByRole('button', { name: '대상 추가', exact: true }).click();
  await page.getByLabel('조합 방식').selectOption('original_trial');
  const originals = page.getByRole('region', { name: '원본 시험 선택' });
  await originals.getByLabel('원본 자료 검색').fill(name.replaceAll(' ', ''));
  await originals.getByText('저장한 원본 자료 목록', { exact: true }).click();
  await originals.getByRole('button', { name: '시험에 원본 추가' }).click();
  const confirmed = originals.getByLabel('첨부가 원본이며 대상·적용 범위를 확인했습니다');
  await expect(confirmed).not.toBeChecked();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('첨부가 원본');
  await confirmed.check();
  await originals.getByLabel('원본 1 참조 1 적용 범위').fill('얼굴과 볼 흉터만');
  await expect(confirmed).not.toBeChecked();
  await originals
    .getByRole('button', { name: '이 원본 이미지 앞으로', exact: true })
    .nth(1)
    .click();
  await confirmed.check();
  await page.getByLabel('대상 1 이름').fill('주인공');
  await expect(confirmed).not.toBeChecked();
  await confirmed.check();
  page.once('dialog', (d) => d.dismiss());
  await page.getByLabel('조합 방식').selectOption('accepted');
  await expect(page.getByLabel('조합 방식')).toHaveValue('original_trial');
  await expect(originals.getByAltText('원본 1 참조 1', { exact: true })).toHaveAttribute(
    'src',
    `/api/images/${fileIds[1]}`,
  );
  await originals.getByLabel('원본 1 참조 2 제출', { exact: true }).uncheck();
  await expect(confirmed).not.toBeChecked();
  await confirmed.check();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('첨부에서 제외');
  await originals.getByLabel('원본 1 참조 1 제출', { exact: true }).uncheck();
  await confirmed.check();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('하나 이상');
  await originals.getByLabel('원본 1 참조 2 제출', { exact: true }).check();
  await confirmed.check();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  const saved = (await (await request.get('/api/scenes')).json()).find(
    (s: { name: string }) => s.name === name,
  );
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await page.getByRole('button', { name: '제출 준비 기록 만들기' }).click();
  await expect(page.getByRole('status')).toContainText('제출 준비 기록');
  const runs = await (await request.get(`/api/scenes/${saved.id}/runs`)).json();
  expect(runs[0].snapshot.mode).toBe('original_trial');
  expect(runs[0].images.map((r: { fileId: string }) => r.fileId)).toEqual([fileIds[0]]);
  expect(runs[0].prompt).toContain('이미지 1 왼쪽 볼');
  expect(
    runs[0].report.some(
      (r: { conditionId: string; status: string }) =>
        r.conditionId === 'reference:back' && r.status === 'excluded',
    ),
  ).toBe(true);
  expect(runs[0].prompt).not.toContain('검수된');
  const html = await (
    await request.get(`/api/scene-runs/${runs[0].id}/export?mode=prepared`)
  ).text();
  expect(html).toContain('<h1>원본 시험 ·');
  expect(html).toContain(fileIds[0]);
  expect(html).not.toContain(fileIds[1]);
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption(saved.id);
  await expect(page.getByLabel('조합 방식')).toHaveValue('original_trial');
  await expect(confirmed).toBeChecked();
  await expect(originals.getByLabel('원본 1 참조 1 제출', { exact: true })).not.toBeChecked();
  await mkdir('docs/validation/scene-originals', { recursive: true });
  await originals.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/validation/scene-originals/desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/validation/scene-originals/mobile.png' });
  await page
    .locator('summary')
    .filter({ hasText: /^v1 · 원본 시험/ })
    .click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  await expect(page.getByRole('dialog')).toContainText('원본 시험 기록');
  await page.getByRole('button', { name: '이 기록에서 재시도 시작' }).click();
  await expect(page.getByLabel('조합 방식')).toHaveValue('original_trial');
  await expect(confirmed).toBeChecked();
  expect((await (await request.get(`/api/characters/${id}`)).json()).draft).toEqual(draft);
});
