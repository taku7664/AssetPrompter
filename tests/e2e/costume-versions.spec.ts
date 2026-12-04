import { expect, test } from '@playwright/test';
import { goStep, openWork } from './helpers.ts';

test('의상 과거 버전을 사본으로 이어가며 최신 작업과 출처를 보존한다', async ({ page }) => {
  await page.goto('/costume');
  const name = `의상 버전 ${Date.now()}`;
  await page.getByLabel('의상 이름', { exact: true }).fill(name);
  await goStep(page, '구성품 정리');
  await page.getByRole('button', { name: '구성품 추가', exact: true }).click();
  await page.getByLabel('구성품 1', { exact: true }).fill('첫 외투');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  await page.getByLabel('구성품 1', { exact: true }).fill('수정 외투');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('버전 2 저장됨');
  const list = await (await page.request.get('/api/costumes')).json();
  const original = list.find((entry: { name: string }) => entry.name === name);
  await openWork(page, name, 1);
  await expect(page.getByLabel('구성품 1', { exact: true })).toHaveValue('첫 외투');
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
  await expect(
    page.getByRole('status').filter({ hasText: '과거 버전 1을 열었습니다' }),
  ).toBeVisible();
  await page.getByLabel('구성품 1', { exact: true }).fill('과거에서 분기한 외투');
  page.once('dialog', (dialog) => dialog.dismiss());
  await openWork(page, name, 2);
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('구성품 1', { exact: true })).toHaveValue('과거에서 분기한 외투');
  await page.getByRole('button', { name: '사본 저장', exact: true }).click();
  await expect(page.getByLabel('의상 이름', { exact: true })).toHaveValue(`${name} · 사본`);
  await expect(page.getByRole('status').first()).toContainText('버전 1 저장됨');
  const copies = await (await page.request.get('/api/costumes')).json();
  const copy = copies.find((entry: { name: string }) => entry.name === `${name} · 사본`);
  const copyData = await (await page.request.get(`/api/costumes/${copy.id}`)).json();
  expect(copyData.draft.basedOn).toEqual({ costumeId: original.id, revision: 1 });
  const latest = await (await page.request.get(`/api/costumes/${original.id}`)).json();
  expect(latest.revision).toBe(2);
  expect(latest.draft.components[0].name).toBe('수정 외투');
  await page.reload();
  await openWork(page, `${name} · 사본`);
  await goStep(page, '구성품 정리');
  await expect(page.getByLabel('구성품 1', { exact: true })).toHaveValue('과거에서 분기한 외투');
});
