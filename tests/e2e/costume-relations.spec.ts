import { expect, test } from '@playwright/test';
import { fixtureBytes, goStep, openWork } from './helpers.ts';

test('신체 사용 관계와 배타 변형의 버전 범위를 저장하고 다시 연다', async ({ page }) => {
  const name = `관계 검사 ${Date.now()}`;
  const png = await fixtureBytes('costume-relations-reference');
  const image = await (
    await page.request.post('/api/images', {
      headers: { 'Content-Type': 'image/png', 'X-File-Name': 'reference.png' },
      data: png,
    })
  ).json();
  const draft = {
    schemaVersion: 1,
    id: name,
    name,
    references: [{ id: 'ref', fileId: image.fileId, useFor: '의상 구조' }],
    components: [{ id: 'prop', name: '지팡이' }],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: ['앞', '뒤', '허리', '손잡이', '끝부분', '분리'].map((title) => ({
      title,
      componentIds: ['prop'],
      unknownIds: [],
    })),
  };
  expect(
    (await page.request.post('/api/costumes', { data: { draft, revision: 0 } })).status(),
  ).toBe(201);
  const variant = { ...draft, id: `${name}-other`, name: `${name} 다른 변형` };
  expect(
    (await page.request.post('/api/costumes', { data: { draft: variant, revision: 0 } })).status(),
  ).toBe(201);
  await page.goto('/costume');
  await openWork(page, name);
  await goStep(page, '보완 조건');
  await page.getByRole('button', { name: '조건 추가', exact: true }).click();
  await page.getByLabel('조건 종류').selectOption('body_use');
  await page.getByLabel('착용자', { exact: true }).fill('인물 A');
  await page.getByLabel('신체 부위', { exact: true }).fill('손');
  await page.getByLabel('사용 관계의 해부학적 좌우', { exact: true }).selectOption('right');
  await page.getByLabel('신체 부위와의 관계', { exact: true }).fill('손으로 잡음');
  await page.getByRole('button', { name: '함께 쓰지 않는 변형', exact: true }).click();
  await page.getByRole('button', { name: '배타 관계 추가', exact: true }).click();
  await page.getByLabel('함께 쓰지 않는 의상', { exact: true }).selectOption(variant.id);
  await page.getByLabel('배타 관계 버전 범위', { exact: true }).selectOption('version');
  await page.getByLabel('함께 쓰지 않는 이유').fill('교체용 지팡이');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 2 저장됨');
  await page.reload();
  await openWork(page, name);
  await goStep(page, '보완 조건');
  await expect(page.getByLabel('착용자', { exact: true })).toHaveValue('인물 A');
  await expect(page.getByLabel('사용 관계의 해부학적 좌우', { exact: true })).toHaveValue('right');
  await page.getByRole('button', { name: '함께 쓰지 않는 변형', exact: true }).click();
  await expect(page.getByLabel('배타 관계 버전 범위')).toHaveValue('version');
  await expect(page.getByLabel('상대 의상 버전', { exact: true })).toHaveValue('1');
  await goStep(page, '요청문 복사');
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeEnabled();
  await expect(page.getByLabel('의상 제출문')).toContainText(
    '인물 A의 손 (인물의 오른쪽): 손으로 잡음',
  );
  await expect(page.getByLabel('의상 제출문')).not.toContainText('다른 변형');
  await goStep(page, '보완 조건');
  await page.getByRole('button', { name: '보완 조건', exact: true }).click();
  await page.getByLabel('사용 관계의 해부학적 좌우', { exact: true }).selectOption('unknown');
  await goStep(page, '요청문 복사');
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeDisabled();
  await expect(page.getByText('지팡이: 좌우를 결정하거나 미확정 항목으로 옮기세요.')).toBeVisible();
});
