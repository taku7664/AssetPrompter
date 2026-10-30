import { expect, type Page } from '@playwright/test';

async function picker(page: Page) {
  await page.getByRole('button', { name: '열기', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '저장한 작업 열기' });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function pick(card: ReturnType<Page['locator']>, revision?: number) {
  if (revision) {
    await card.getByRole('button', { name: '저장 버전 보기', exact: true }).click();
    await card.getByRole('button', { name: `버전 ${revision} 열기`, exact: true }).click();
  } else {
    await card.getByRole('button').first().click();
  }
}

/** 열기 대화상자에서 이름이 정확히 일치하는 작업(또는 그 버전)을 엽니다. */
export async function openWork(page: Page, name: string, revision?: number) {
  const dialog = await picker(page);
  await pick(
    dialog.locator('.work-card').filter({ has: page.getByText(name, { exact: true }) }),
    revision,
  );
}

/** 열기 대화상자에서 저장 ID로 작업(또는 그 버전)을 엽니다. 같은 이름이 여럿일 때 씁니다. */
export async function openWorkById(page: Page, id: string, revision?: number) {
  const dialog = await picker(page);
  await pick(dialog.locator(`.work-card[data-id="${id}"]`), revision);
}
