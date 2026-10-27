import { expect, test } from '@playwright/test';
import { makeTag, newWork } from '../../src/core/model.ts';

test('선택을 프리셋으로 저장하고 다른 대상에 적용·되돌리기·재열기를 한다', async ({
  page,
  request,
}) => {
  const { revision } = await (await request.get('/api/draft')).json();
  const work = newWork();
  work.targets.push({ id: 'b', name: '인물 B', kind: 'person' });
  work.tags = [makeTag('black_hair', 'scene', 'hair'), makeTag('forest', 'scene', 'bg')];
  work.tags[0].enabled = false;
  expect((await request.put('/api/draft', { data: { work, revision } })).ok()).toBe(true);
  const name = `검증용 프리셋 ${crypto.randomUUID()}`;
  await page.goto('/legacy');
  await page.getByRole('row').filter({ hasText: 'black_hair' }).click();
  await page.getByRole('button', { name: '선택을 프리셋으로', exact: true }).click();
  await page.getByLabel('프리셋 이름').fill(name);
  await page.getByRole('button', { name: '프리셋 버전 저장' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /^인물 B/ }).click();
  async function apply() {
    await page.getByRole('button', { name: '프리셋 불러오기', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: `${name} · v1 · 태그 1개 · 이미지 0장`, exact: true })
      .click();
    await page.getByRole('button', { name: '이 버전을 현재 대상에 추가' }).click();
    await expect(page.getByRole('row')).toHaveCount(1);
  }
  await apply();
  await expect(page.getByRole('button', { name: 'black_hair 켜기', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.getByRole('row')).toHaveCount(0);
  await apply();
  await expect(page.locator('.local-badge')).toContainText('자동 저장됨');
  await page.reload();
  await page.getByRole('button', { name: /^인물 B/ }).click();
  await expect(page.getByRole('row')).toHaveCount(1);
  await expect(page.getByText(`${name} · v1 적용본`, { exact: true })).toBeVisible();
});
