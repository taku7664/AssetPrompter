import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../../src/core/character.ts';
import { openWorkById } from './helpers.ts';

test('캐릭터 작업별 변경의 숫자·범위·없음과 원본 보존을 확인한다', async ({ page, request }) => {
  const post = async (path: string, data: unknown) => {
    const response = await request.post(`/api${path}`, { data });
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  };
  const pixels = await page.evaluate((text) => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 60;
    const ctx = canvas.getContext('2d')!;
    ctx.fillText(text, 0, 30);
    return canvas.toDataURL('image/png').split(',')[1];
  }, randomUUID());
  const response = await request.post('/api/images', {
    headers: { 'Content-Type': 'image/png', 'X-File-Name': 'fixture.png' },
    data: Buffer.from(pixels, 'base64'),
  });
  expect(response.ok()).toBe(true);
  const fileId = (await response.json()).fileId;
  const id = randomUUID();
  const name = `캐릭터 변경 ${id.slice(0, 8)}`;
  const field: CharacterField = {
    id: 'scar',
    label: '흉터',
    section: '고유 특징',
    scope: '왼쪽 볼',
    unit: '',
    original: { state: 'value', value: '세로 흉터' },
    evidence: [{ imageId: 'source', region: '왼쪽 볼' }],
    candidates: [],
    acceptedId: null,
    included: true,
    required: true,
    critical: true,
    delivery: 'text',
    rangeMode: 'range',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
  };
  // 기준 제작은 원본에 연결된 체형 항목이 하나 이상 있어야 제출할 수 있습니다.
  const build: CharacterField = {
    ...field,
    id: 'build',
    label: '체격',
    section: '체형',
    scope: '전신',
    original: { state: 'value', value: '마른 체형' },
    evidence: [{ imageId: 'source', region: '전신' }],
    critical: false,
  };
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id,
    name,
    sections: [...CHARACTER_SECTIONS],
    fields: [build, field],
    images: [{ id: 'source', fileId, role: '원본', ignore: '' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  await post('/characters', { draft, revision: 0 });
  const { run } = await post(`/characters/${id}/runs`, { revision: 1 });
  await post(`/character-runs/${run.id}/submission`, {
    prompt: run.prompt,
    fileIds: [fileId],
    service: '기능 검사',
    model: '',
    note: '',
  });
  await post(`/character-runs/${run.id}/outcome`, {
    status: 'images',
    fileIds: [fileId],
    note: '',
  });
  const targets = await (await request.get(`/api/character-runs/${run.id}/review-targets`)).json();
  await post(`/character-runs/${run.id}/reviews`, {
    revision: 0,
    review: {
      candidateFileId: fileId,
      referenceFileIds: [fileId],
      note: '이미지 품질 증거가 아닌 모의 검수',
      items: targets.map((t: { id: string; label: string; target: string }) => ({
        id: t.id,
        requirementId: t.id,
        label: t.label,
        target: t.target,
        region: '기능 검사',
        observation: '모의 일치',
        verdict: 'match',
        inputConfirmed: true,
      })),
    },
  });
  await post(`/character-runs/${run.id}/decisions`, {
    revision: 0,
    decision: { status: 'accepted', reviewRevision: 1, reason: '모의 채택' },
  });
  await page.goto('/scene');
  await page.getByLabel('장면 이름', { exact: true }).fill(name);
  await page.getByLabel('이번 생성 목표').fill('캐릭터 변경 검증');
  await page.getByRole('button', { name: '대상 추가', exact: true }).click();
  await page.getByLabel('자료 검색').fill(name);
  await page.getByText(/^캐릭터·의상 목록 \(/).click();
  await page.getByRole('button', { name: '대상에 추가' }).click();
  const title = `${name} · v1 · 인물 1`;
  await page.getByText(`${title}의 변경 추가`, { exact: true }).click();
  await page.getByLabel(`${title} 변경할 캐릭터 항목`).selectOption('scar');
  await expect(
    page.getByLabel(`${title} 변경할 캐릭터 항목`).locator('option[value="scar"]'),
  ).toHaveJSProperty('disabled', true);
  await page.getByLabel('이번 값', { exact: true }).fill('가로 흉터');
  await page.getByLabel('변경 1 이유').fill('이번 변형에서 방향 변경');
  await expect(page.getByLabel('조합 제출문')).toContainText('가로 흉터');
  await expect(page.getByLabel('조합 제출문')).not.toContainText('세로 흉터');
  await page.getByLabel('이번 값의 종류').selectOption('number');
  await page.getByLabel('이번 값', { exact: true }).fill('0');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  const scene = (await (await request.get('/api/scenes')).json()).find(
    (s: { name: string }) => s.name === name,
  );
  expect(
    (await (await request.get(`/api/scenes/${scene.id}`)).json()).draft.changes[0].value.value,
  ).toBe(0);
  await page.getByLabel('이번 값의 종류').selectOption('boolean');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 2 저장됨');
  expect(
    (await (await request.get(`/api/scenes/${scene.id}`)).json()).draft.changes[0].value.value,
  ).toBe(false);
  await page.getByLabel('이번 값의 종류').selectOption('range');
  await page.getByLabel('이번 최솟값').fill('3');
  await page.getByLabel('이번 최댓값').fill('1');
  await expect(page.getByRole('alert')).toContainText('범위 순서');
  await page.getByLabel('이번 최댓값').fill('5');
  await expect(page.getByLabel('조합 제출문')).toContainText('3');
  await page.getByLabel('이번 값의 종류').selectOption('absent');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 3 저장됨');
  await page.reload();
  await openWorkById(page, scene.id);
  await expect(page.getByLabel('이번 값의 종류')).toHaveValue('absent');
  await expect(page.getByLabel('조합 제출문')).toContainText('없음');
  expect((await (await request.get(`/api/characters/${id}`)).json()).draft).toEqual(draft);
  await mkdir('.cache/e2e-captures/scene-changes', { recursive: true });
  await page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '이번 작업에서 바꿀 조건' }) })
    .screenshot({ path: '.cache/e2e-captures/scene-changes/character.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '이번 작업에서 바꿀 조건' }) })
    .screenshot({ path: '.cache/e2e-captures/scene-changes/character-mobile.png' });
});
