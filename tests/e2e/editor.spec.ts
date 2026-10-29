import { expect, test } from '@playwright/test';
import { makeTag, newWork } from '../../src/core/model.ts';

test('별칭과 단어 순서로 편집 목록을 찾고 사전의 전체 검색 결과를 보여 준다', async ({ page }) => {
  await page.goto('/legacy');
  const search = page.getByRole('textbox', { name: '태그 검색', exact: true });
  await search.fill('검정머리');
  await expect(page.getByRole('row')).toHaveCount(1);
  await expect(page.getByRole('row')).toContainText('black_hair');
  await search.fill('hair black');
  await expect(page.getByRole('row')).toHaveCount(1);
  await search.fill('a');
  await expect.poll(() => page.locator('.search-results button').count()).toBeGreaterThan(8);
  await search.fill('없는검색어');
  await expect(
    page.getByText('사전에 일치하는 항목이 없습니다. 직접 태그를 추가할 수 있습니다.'),
  ).toBeVisible();
});

test.beforeEach(async ({ request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { revision } = await (await request.get('/api/draft')).json();
  const work = newWork();
  work.targets.push({ id: 'a', name: '인물 A', kind: 'person' });
  work.tags = ['black_hair', 'long_hair', 'blue_eyes'].map((text) =>
    makeTag(text, 'scene', 'hair'),
  );
  work.tags[0].notes = '안쪽에만 밝은 색';
  work.tags[0].required = true;
  expect((await request.put('/api/draft', { data: { work, revision } })).ok()).toBe(true);
});

test('클릭·범위 선택 후 잘라내어 다른 대상에 붙이고 되돌린다', async ({ page }) => {
  await page.goto('/legacy');
  const rows = page.getByRole('row');
  await expect(rows).toHaveCount(3);
  await rows.nth(0).click();
  await rows.nth(2).click({ modifiers: ['Shift'] });
  await expect(page.locator('.tag-row[aria-selected="true"]')).toHaveCount(3);
  await rows.nth(1).click({ modifiers: ['Control'] });
  await expect(page.locator('.tag-row[aria-selected="true"]')).toHaveCount(2);
  await page.keyboard.press('Control+x');
  await expect(rows).toHaveCount(1);
  await page.getByRole('button', { name: /^인물 A/ }).click();
  await page.keyboard.press('Control+v');
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: 'black_hair' }).click();
  await expect(page.getByLabel('보완 설명', { exact: true })).toHaveValue('안쪽에만 밝은 색');
  await expect(page.getByLabel('필수 조건', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(rows).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await page.getByRole('button', { name: /^장면/ }).click();
  await expect(rows).toHaveCount(3);
});

test('그룹 이동·순서 변경·비활성 상태를 저장하고 다시 연다', async ({ page }) => {
  await page.goto('/legacy');
  await page.getByRole('row').nth(2).click();
  await page.getByRole('button', { name: '선택 위로', exact: true }).click();
  await expect(page.getByRole('row').nth(1)).toContainText('blue_eyes');
  await page.getByLabel('이동할 그룹').selectOption('style');
  await page.getByRole('button', { name: '옮기기', exact: true }).click();
  await page.getByRole('button', { name: '선택 끄기', exact: true }).click();
  await expect(page.getByRole('button', { name: 'blue_eyes 켜기', exact: true })).toBeVisible();
  await expect(page.locator('.local-badge')).toContainText('자동 저장됨');
  await page.reload();
  await expect(page.getByRole('button', { name: 'blue_eyes 켜기', exact: true })).toBeVisible();
  await expect(page.getByRole('row').first()).toContainText('blue_eyes');
  await page.screenshot({ path: '.cache/playwright/results/editor-desktop.png', fullPage: true });
});

test('드래그로 다른 그룹과 대상에 옮긴다', async ({ page }) => {
  await page.goto('/legacy');
  const row = page.getByRole('row').filter({ hasText: 'black_hair' });
  await row
    .locator('.drag-handle')
    .dragTo(
      page
        .getByRole('navigation', { name: '그룹 필터' })
        .getByRole('button', { name: /^의상·소품/ }),
    );
  await row.click();
  await expect(page.getByLabel('그룹', { exact: true })).toHaveValue('costume');
  await row.locator('.drag-handle').dragTo(page.getByRole('button', { name: /^인물 A/ }));
  await expect(page.getByRole('row')).toHaveCount(1);
  await expect(page.getByRole('row')).toContainText('black_hair');
});

test('클립보드 쓰기에 실패해도 잘라낼 원본은 유지한다', async ({ page }) => {
  await page.goto('/legacy');
  await page.getByRole('row').first().click();
  await page.evaluate(() => {
    navigator.clipboard.write = async () => {
      throw new Error('denied');
    };
  });
  await page.getByRole('button', { name: '선택 잘라내기', exact: true }).click();
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(
    page.getByRole('status').filter({ hasText: '클립보드에 쓰지 못했습니다' }),
  ).toBeVisible();
});

test('입력 칸의 선택·잘라내기는 태그를 삭제하지 않는다', async ({ page }) => {
  await page.goto('/legacy');
  await page.getByRole('row').first().click();
  await page.getByLabel('보완 설명', { exact: true }).focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+x');
  await expect(page.getByRole('row')).toHaveCount(3);
  await expect(page.getByLabel('보완 설명', { exact: true })).toHaveValue('');
});

test('별칭 검색과 직접 추가를 사용하고 좁은 창에서도 조작한다', async ({ page }) => {
  await page.goto('/legacy');
  await page.getByLabel('태그 검색').fill('검은머리');
  await page.locator('.search-results').getByRole('button').first().click();
  await expect(page.getByRole('row')).toHaveCount(4);
  await page.getByRole('button', { name: '태그 추가', exact: true }).first().click();
  await page.getByLabel('추가할 태그').fill('my_cloak');
  await page.getByLabel('추가할 그룹').selectOption('costume');
  await page.getByLabel('추가할 한국어 이름').fill('내 망토');
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: '내 망토' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.cache/playwright/results/editor-mobile.png', fullPage: true });
});

test('자동 저장 요청 도중 되돌려도 마지막 편집 상태가 저장된다', async ({ page, request }) => {
  await page.goto('/legacy');
  await expect(page.getByRole('row')).toHaveCount(3);
  let release: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started: () => void = () => {};
  const firstRequest = new Promise<void>((resolve) => {
    started = resolve;
  });
  let delayed = false;
  await page.route('**/api/draft', async (route) => {
    if (route.request().method() === 'PUT' && !delayed) {
      delayed = true;
      started();
      await waiting;
    }
    await route.continue();
  });
  await page.getByRole('button', { name: 'black_hair 끄기', exact: true }).click();
  await firstRequest;
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  release();
  await expect
    .poll(async () => (await (await request.get('/api/draft')).json()).work.tags[0].enabled)
    .toBe(true);
  await expect(page.locator('.local-badge')).toContainText('자동 저장됨');
  await page.reload();
  await expect(page.getByRole('button', { name: 'black_hair 끄기', exact: true })).toBeVisible();
});
