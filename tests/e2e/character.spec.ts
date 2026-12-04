import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addBodyBaseline, characterTab, fieldTool, goStep } from './helpers.ts';

const prompt = (page: Page) => page.getByLabel('캐릭터 제출문');
const copy = (page: Page) => page.getByRole('button', { name: '요청문 복사', exact: true });

/** ‘기타’ 탭의 접힌 구역을 제목으로 펼칩니다. */
async function openOther(page: Page, title: string) {
  await characterTab(page, '기타');
  const details = page.locator('details').filter({
    has: page.locator('summary').getByText(title, { exact: true }),
  });
  if (!(await details.last().evaluate((el: HTMLDetailsElement) => el.open)))
    await details.last().locator('summary').first().click();
}

test('캐릭터 이미지·설정·도움말·저장·다시 열기와 태그 화면 이동', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const name = `캐릭터 검수 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page.getByLabel('캐릭터 참조 파일').setInputFiles({
    name: '검사 이미지.png',
    mimeType: 'image/png',
    buffer: readFileSync('public/ui/panel-border-001.png'),
  });
  await page.getByLabel('참조 1 역할').fill('얼굴과 머리');
  // 기준복은 지정된 체형 기준복으로 고정이고, 제출하려면 원본에 연결된 체형 기준이 있어야 합니다.
  await addBodyBaseline(page);
  await goStep(page, '제출 자료 준비');
  await expect(copy(page)).toBeEnabled();
  await expect(prompt(page)).toContainText('얼굴과 머리');
  // 요청문 검사 응답을 붙잡아 두어, 바뀐 입력의 검사가 끝나기 전 상태를 확실히 만듭니다.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/characters/preview', async (route) => {
    await held;
    await route.continue();
  });
  await goStep(page, '원본 등록');
  await page.getByLabel('참조 1 역할').fill('얼굴과 머리, 옆머리 길이');
  await goStep(page, '제출 자료 준비');
  await expect(copy(page)).toBeDisabled();
  release();
  await expect(prompt(page)).toContainText('옆머리 길이');
  await expect(copy(page)).toBeEnabled();
  await page.unroute('**/api/characters/preview');
  await openOther(page, '출력과 추정 옵션');
  const help = page.getByRole('button', {
    name: '값을 입력하지 않은 항목 생략 도움말',
    exact: true,
  });
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('숫자 0');
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await fieldTool(page, '항목 추가');
  await page.getByLabel('항목 이름', { exact: true }).fill('왼쪽 볼 표식');
  await page.getByLabel('값 상태', { exact: true }).selectOption('value');
  await page.getByLabel('값', { exact: true }).fill('작은 점 하나');
  await page.getByText('전달 방식·원본 근거·계산 관계', { exact: true }).click();
  await page.getByRole('button', { name: '원본 근거 추가', exact: true }).click();
  await page.getByLabel('원본 영역 1', { exact: true }).fill('왼쪽 볼');
  await page.getByLabel('핵심 유지', { exact: true }).check();
  await page
    .getByLabel('선택한 ‘핵심 유지’ 조건을 입력 끝에 한 번 더 표시', { exact: true })
    .check();
  await goStep(page, '제출 자료 준비');
  await expect(prompt(page)).toContainText('[핵심 유지 재확인]');
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(prompt(page)).not.toContainText('[핵심 유지 재확인]');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  await page.reload();
  await page.getByRole('button', { name: '열기', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await expect(page.getByLabel('참조 1 역할')).toHaveValue('얼굴과 머리, 옆머리 길이');
  await fieldTool(page, '모두 펼치기');
  await expect(page.getByLabel('값', { exact: true })).toHaveValue('작은 점 하나');
  await goStep(page, '제출 자료 준비');
  await expect(copy(page)).toBeEnabled();
  await page.screenshot({
    path: '.cache/playwright/results/character-workspace.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: '태그', exact: true }).click();
  await expect(page.getByRole('heading', { name: '태그 편집', exact: true })).toBeVisible();
});

test('좁은 화면·모션 줄이기·필수 참조 누락 안내', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator('.character-panel')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none');
  await goStep(page, '제출 자료 준비');
  await expect(copy(page)).toBeDisabled();
  await expect(page.locator('.character-issues')).toContainText('참조 이미지');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '.cache/playwright/results/character-mobile.png', fullPage: true });
});

test('추정 후보를 채택·해제하고 원본과 후보를 따로 저장한다', async ({ page, request }) => {
  await page.goto('/');
  const name = `추정 검수 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  await page.getByLabel('캐릭터 참조 파일').setInputFiles({
    name: '근거.png',
    mimeType: 'image/png',
    buffer: readFileSync('public/ui/panel-border-001.png'),
  });
  // 가져올 특징이 비어 있으면 요청문이 만들어지지 않습니다.
  await page.getByLabel('참조 1 역할').fill('측면 머리');
  await fieldTool(page, '항목 추가');
  await page.getByLabel('항목 이름', { exact: true }).fill('뒷머리 연결');
  await page.getByLabel('값 상태', { exact: true }).selectOption('unknown');
  await page.getByLabel('확인할 수 없는 이유', { exact: true }).fill('뒤쪽이 보이지 않음');
  await page.getByLabel('이번 처리 방침').fill('추가 자료 확인');
  await page.getByText('추정·새 설정·직접 지정 후보 (0)', { exact: true }).click();
  await page.getByRole('button', { name: '이 항목의 추정 요청문 만들기' }).click();
  await expect(page.getByLabel('추정 요청문', { exact: true })).toHaveValue(/뒷머리 연결/);
  await page.getByRole('button', { name: '후보 작성', exact: true }).click();
  await page.getByLabel('후보 값', { exact: true }).fill('뒤통수 아래에서 연결');
  await page.getByLabel('후보 근거·지정 이유').fill('측면에 보이는 연결점의 방향');
  await page.getByText('외부 응답 원문 보관', { exact: true }).click();
  const rawResponse = '  응답 원문\n추정: 뒤통수 아래에서 연결\n확실하지 않음  ';
  await page.getByLabel('외부 서비스·모델').fill('검사 서비스');
  await page.getByLabel('외부 응답 원문', { exact: true }).fill(rawResponse);
  await page.getByLabel('실제로 보낸 요청문').fill('머리 연결을 추정해 주세요');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('후보를 먼저 보관');
  await page.getByRole('button', { name: '후보 근거 추가', exact: true }).click();
  await page.getByLabel('후보 영역 1', { exact: true }).fill('측면 머리 연결점');
  await page.getByRole('button', { name: '후보 보관', exact: true }).click();
  await expect(prompt(page)).not.toContainText('뒤통수 아래에서 연결');
  await page.getByRole('button', { name: '이 후보 채택', exact: true }).click();
  await expect(prompt(page)).toContainText('뒤통수 아래에서 연결 (채택한 추정)');
  await openOther(page, '출력과 추정 옵션');
  const include = page.getByLabel('내가 채택한 추정값을 생성 입력에 포함', { exact: true });
  await include.uncheck();
  await expect(prompt(page)).toContainText('원본에서 확인되지 않음');
  await expect(prompt(page)).not.toContainText('뒤쪽이 보이지 않음');
  await include.check();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('저장됨');
  const works = await (await request.get('/api/characters')).json();
  const work = works.find((w: { name: string }) => w.name === name);
  const saved = await (await request.get(`/api/characters/${work.id}`)).json();
  expect(saved.draft.character.fields[0].original).toEqual({
    state: 'unknown',
    reason: '뒤쪽이 보이지 않음',
  });
  expect(saved.draft.character.fields[0].candidates).toHaveLength(1);
  expect(saved.draft.character.fields[0].acceptedId).toBeTruthy();
  expect(saved.draft.character.fields[0].candidates[0].source.raw).toBe(rawResponse);
  await expect(prompt(page)).not.toContainText('응답 원문');
  await page
    .locator('.character-fields')
    .screenshot({ path: '.cache/playwright/results/character-candidates.png' });
  await page.getByRole('button', { name: '채택 해제', exact: true }).click();
  await expect(prompt(page)).toContainText('원본에서 확인되지 않음');
  await expect(prompt(page)).not.toContainText('뒤쪽이 보이지 않음');
});

test('과거 저장 버전을 사본으로 이어가며 최신 버전은 유지한다', async ({ page, request }) => {
  await page.goto('/');
  const name = `버전 확인 ${Date.now()}`;
  await page.getByLabel('작업 이름', { exact: true }).fill(name);
  // 기준복은 고칠 수 없는 고정 문구가 됐으므로, 버전마다 달라지는 값은 부가 요소로 둡니다.
  await fieldTool(page, '항목 추가');
  await page.getByLabel('항목 이름', { exact: true }).fill('머리색');
  await page.getByLabel('값 상태', { exact: true }).selectOption('value');
  const value = page.getByLabel('값', { exact: true });
  await value.fill('첫 값');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('버전 1 저장됨');
  await value.fill('둘째 값');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('버전 2 저장됨');
  await page.getByRole('button', { name: '열기', exact: true }).click();
  const card = page.locator('.work-card').filter({ hasText: name });
  await card.getByRole('button', { name: '저장 버전 보기', exact: true }).click();
  await card.getByRole('button', { name: '버전 1 열기', exact: true }).click();
  await expect(value).toHaveValue('첫 값');
  await expect(page.locator('.character-history-notice')).toContainText('최신 버전은 2');
  await value.fill('분기 값');
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '사본 저장', exact: true }).click();
  await expect(page.locator('.workspace-save-state')).toContainText('버전 1 저장됨');
  const works = await (await request.get('/api/characters')).json();
  const original = works.find((w: { name: string }) => w.name === name);
  const branch = works.find((w: { name: string }) => w.name === name + ' 사본');
  const latest = await (await request.get(`/api/characters/${original.id}`)).json();
  const savedBranch = await (await request.get(`/api/characters/${branch.id}`)).json();
  expect(latest.revision).toBe(2);
  expect(latest.draft.character.fields[0].original).toEqual({ state: 'value', value: '둘째 값' });
  expect(savedBranch.draft.character.fields[0].original).toEqual({
    state: 'value',
    value: '분기 값',
  });
  expect(savedBranch.draft.basedOn).toEqual({ characterId: original.id, revision: 1 });
});

test('숫자 0·false·범위 선택과 구역 제외를 화면에서 조립한다', async ({ page }) => {
  await page.goto('/');
  await fieldTool(page, '항목 추가');
  await page.getByLabel('항목 이름', { exact: true }).fill('등신');
  await page.getByLabel('값 상태', { exact: true }).selectOption('value');
  await page.getByLabel('값 종류', { exact: true }).selectOption('number');
  await expect(prompt(page)).toContainText('등신 [공통]: 0');
  await page.getByLabel('값 종류', { exact: true }).selectOption('boolean');
  await expect(prompt(page)).toContainText('등신 [공통]: false');
  await page.getByLabel('값 상태', { exact: true }).selectOption('range');
  await page.getByLabel('최솟값', { exact: true }).fill('6');
  await page.getByLabel('최댓값', { exact: true }).fill('7');
  await page.getByText('전달 방식·원본 근거·계산 관계', { exact: true }).click();
  await page.getByLabel('범위 전달 방식', { exact: true }).selectOption('midpoint');
  await expect(prompt(page)).toContainText('등신 [공통]: 6.5');
  await page.getByLabel('범위 전달 방식', { exact: true }).selectOption('chosen');
  await page.getByLabel('범위 안 지정값', { exact: true }).fill('8');
  await expect(page.locator('.character-issues')).toContainText('범위 안의 값 선택');
  await page.getByLabel('범위 안 지정값', { exact: true }).fill('6.2');
  await expect(prompt(page)).toContainText('등신 [공통]: 6.2');
  await openOther(page, '이번 입력에 포함할 구역');
  await page.getByLabel('고유 특징 구역 포함', { exact: true }).uncheck();
  await expect(prompt(page)).not.toContainText('등신 [공통]');
  await expect(page.getByLabel('최솟값', { exact: true })).toHaveValue('6');
});
