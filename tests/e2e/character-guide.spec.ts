import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../../src/core/character.ts';

test('수치 가이드를 등록하고 값 변경 후 재작도를 안내한다', async ({ page, request }) => {
  const upload = await request.post('/api/images', {
    headers: { 'Content-Type': 'image/png', 'X-File-Name': 'fixture.png' },
    data: readFileSync('public/ui/panel-border-001.png'),
  });
  const image = await upload.json();
  const fields: CharacterField[] = [
    ['scale', 0.1],
    ['height', 0.5],
    ['width', 2],
  ].map(([id, value]) => ({
    id: String(id),
    label: String(id),
    original: { state: 'value', value: Number(value) },
    section: '체형',
    scope: '정면',
    unit: '',
    evidence: [],
    candidates: [],
    acceptedId: null,
    included: true,
    required: false,
    critical: false,
    delivery: 'text',
    rangeMode: 'range',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
  }));
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: `작도 검사 ${Date.now()}`,
    fields,
    sections: [...CHARACTER_SECTIONS],
    images: [{ id: image.id, fileId: image.fileId, role: '검사 참조', ignore: '' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  draft.garment = '검사 복장';
  expect((await request.post('/api/characters', { data: { draft, revision: 0 } })).ok()).toBe(true);
  await page.goto('/');
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(draft.character.name) })
    .click();
  await page.getByText('체형 가이드', { exact: true }).click();
  await page.getByText('수치로 가이드 작도', { exact: true }).click();
  await expect(
    page.getByRole('button', { name: '가이드 이미지로 등록', exact: true }),
  ).toBeDisabled();
  await page.getByLabel('가이드 축 비율 항목').selectOption('scale');
  await page.getByRole('button', { name: '가이드 기준점 추가' }).click();
  await page.getByLabel('가이드 1 이름').fill('작도 검사 기준점');
  await page.getByLabel('가이드 1 세로 위치').selectOption('height');
  await page.getByLabel('가이드 1 너비').selectOption('width');
  await expect(page.getByAltText('선택한 수치로 작도한 가이드 미리보기')).toBeVisible();
  await page.getByRole('button', { name: '가이드 이미지로 등록', exact: true }).click();
  await expect(
    page.getByText('가이드를 등록했습니다. 첨부·결과 조립 여부를 각각 선택하고 작업을 저장하세요.'),
  ).toBeVisible();
  await page.getByLabel('생성 요청에 가이드 첨부', { exact: true }).check();
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  const saved = await (await request.get(`/api/characters/${draft.character.id}`)).json();
  const guide = saved.draft.character.images.find(
    (i: { id: string }) => i.id === saved.draft.guide.imageId,
  );
  writeFileSync(
    '.cache/playwright/results/character-guide.png',
    await (await request.get(`/api/images/${guide.fileId}`)).body(),
  );
  await page.getByLabel('값', { exact: true }).nth(2).fill('3');
  await expect(page.locator('.character-issues')).toContainText('다시 작도');
  await expect(page.getByRole('button', { name: '제출문 복사', exact: true })).toBeDisabled();
});
