import { test, expect } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

test('다른 창의 저장과 충돌해도 편집을 유지하고 사본으로 저장한다', async ({ page, request }) => {
  const draft = {
    schemaVersion: 1,
    id: randomUUID(),
    name: `저장 충돌 ${Date.now()}`,
    goal: '원래 목표',
    subjects: [],
    assets: [],
    guides: [],
    relations: [],
  };
  expect((await request.post('/api/scenes', { data: { draft, revision: 0 } })).ok()).toBe(true);
  await page.goto('/scene');
  await page.getByLabel('저장한 장면 열기').selectOption(draft.id);
  await expect(page.getByLabel('이번 생성 목표')).toHaveValue('원래 목표');
  await page.getByLabel('이번 생성 목표').fill('이 창의 목표');
  expect(
    (
      await request.post('/api/scenes', {
        data: { draft: { ...draft, goal: '다른 창의 목표' }, revision: 1 },
      })
    ).ok(),
  ).toBe(true);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('다른 창에서 저장');
  await expect(page.getByLabel('이번 생성 목표')).toHaveValue('이 창의 목표');
  await page.getByRole('button', { name: '사본 저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  expect((await (await request.get(`/api/scenes/${draft.id}`)).json()).draft.goal).toBe(
    '다른 창의 목표',
  );
});

test('장면의 가이드 범위·관계·버전·분량·제출 준비와 HTML을 연결한다', async ({ page, request }) => {
  const guideId = randomUUID();
  const name = `조합 흐름 ${Date.now()}`;
  const text = ' {{watercolor}}, [blush]\n1.2::soft light:: ';
  expect(
    (
      await request.post('/api/guides', {
        data: {
          revision: 0,
          draft: {
            schemaVersion: 1,
            id: guideId,
            name,
            kind: 'style',
            text,
            target: '인물 A와 B',
            supplement: '두 인물에 같은 채색 적용',
            references: [],
          },
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto('/scene');
  await page.getByLabel('장면 이름', { exact: true }).fill(name);
  await page.getByLabel('이번 생성 목표', { exact: true }).fill('두 인물이 손을 잡는다.');
  await page.getByRole('button', { name: '대상 추가', exact: true }).click();
  await page.getByRole('button', { name: '대상 추가', exact: true }).click();
  await page.getByLabel('대상 1 이름').fill('인물 A');
  await page.getByLabel('대상 2 이름').fill('인물 B');
  await page.getByLabel('자료 검색').fill(name);
  await page.getByText(/^가이드 목록 \(/).click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  const guide = page
    .locator('fieldset')
    .filter({ has: page.locator('legend', { hasText: `${name} · v1` }) })
    .last();
  const confirmed = guide.getByRole('checkbox', { name: /원문 속 대상/ });
  await confirmed.check();
  await guide.getByRole('checkbox', { name: '장면 전체에 적용' }).uncheck();
  await expect(confirmed).not.toBeChecked();
  await guide.getByRole('checkbox', { name: '인물 A에게 적용' }).check();
  await guide.getByRole('checkbox', { name: '인물 B에게 적용' }).check();
  await confirmed.check();
  await page.getByRole('button', { name: '관계 추가' }).click();
  await page.getByLabel('관계 1 주체의 부위').fill('자신의 왼손');
  await page.getByLabel('관계 1 상대의 부위').fill('자신의 오른손');
  await page.getByLabel('관계 1 행동', { exact: true }).fill('잡는다');
  await page.getByRole('button', { name: '대상 제거', exact: true }).first().click();
  await expect(page.getByRole('alert')).toContainText('먼저 제거하거나');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByLabel('조합 제출문')).toContainText('자신의 오른손');
  await expect(page.getByRole('button', { name: '제출 준비 기록 만들기' })).toBeEnabled();
  await page.getByLabel('최대 문자 수').fill('10');
  await expect(page.getByRole('button', { name: '제출 준비 기록 만들기' })).toBeDisabled();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('분량 기준을 초과');
  await expect(page.getByLabel('조합 제출문')).toContainText('watercolor');
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await page.getByRole('button', { name: '제출 준비 기록 만들기' }).click();
  await expect(page.getByRole('status')).toContainText('제출 준비 기록을 만들었습니다');
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '준비한 입력 HTML 내려받기' }).click();
  const download = await downloaded;
  expect(await readFile((await download.path())!, 'utf8')).toContain('watercolor');
  await page.getByLabel('이번 생성 목표').fill('수정한 목표');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 2 저장됨');
  await page.getByLabel('장면 저장 버전').selectOption('1');
  await expect(page.getByLabel('이번 생성 목표')).toHaveValue('두 인물이 손을 잡는다.');
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '사본 저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  await expect(page.getByText(/출발한 장면:/)).toBeVisible();
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption({ label: `${name} · 사본 · v1` });
  await expect(page.getByLabel('관계 1 상대의 부위')).toHaveValue('자신의 오른손');
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await mkdir('docs/validation/scene-workflow', { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: 'docs/validation/scene-workflow/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'docs/validation/scene-workflow/mobile.png', fullPage: true });
});

test('채택 기준 선택·첨부 순서·새 검수 차단을 실제 저장소와 연결한다', async ({
  page,
  request,
}) => {
  // 다른 검사의 반려 이력과 섞이지 않도록 이번 실행만의 기능 검사 이미지를 만듭니다.
  const pixels = await page.evaluate((label) => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 60;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 400, 60);
    context.fillStyle = '#000000';
    context.fillText(label, 5, 30);
    return canvas.toDataURL('image/png').split(',')[1];
  }, randomUUID());
  const image = await request.post('/api/images', {
    headers: { 'Content-Type': 'image/png', 'X-File-Name': 'test.png' },
    data: Buffer.from(pixels, 'base64'),
  });
  expect(image.ok()).toBe(true);
  const fileId = (await image.json()).fileId;
  const prefix = `조합 기준 ${Date.now()}`;
  const created = [];
  for (const name of [`${prefix} 외투`, `${prefix} 장비`]) {
    const id = randomUUID();
    const draft = {
      schemaVersion: 1,
      id,
      name,
      references: [{ id: 'r', fileId, useFor: '의상' }],
      components: [
        { id: 'coat', name: '외투' },
        { id: 'hat', name: '모자' },
      ],
      constraints: [
        {
          id: 'color',
          targetId: 'coat',
          value: { kind: 'color', value: '빨강' },
          source: 'specified',
          evidence: [],
          included: true,
          required: true,
          accepted: false,
        },
      ],
      exclusions: [],
      unknowns: [],
      panels: ['앞', '뒤', '허리', '팔', '다리', '상세'].map((title) => ({
        title,
        componentIds: ['coat', 'hat'],
        unknownIds: [],
      })),
    };
    expect((await request.post('/api/costumes', { data: { draft, revision: 0 } })).ok()).toBe(true);
    const prepared = await request.post(`/api/costumes/${id}/runs`, { data: { revision: 1 } });
    expect(prepared.ok(), await prepared.text()).toBe(true);
    const run = await prepared.json();
    expect(
      (
        await request.post(`/api/costume-runs/${run.id}/submission`, {
          data: {
            prompt: run.prompt,
            fileIds: [fileId],
            service: '기능 검사',
            model: '',
            note: '',
          },
        })
      ).ok(),
    ).toBe(true);
    expect(
      (
        await request.post(`/api/costume-runs/${run.id}/outcome`, {
          data: { status: 'images', fileIds: [fileId], note: '' },
        })
      ).ok(),
    ).toBe(true);
    const detail = await (await request.get(`/api/costume-runs/${run.id}`)).json();
    const review = {
      candidateFileId: fileId,
      note: '모의 검수이며 이미지 품질 증거 아님',
      items: detail.targets.map((t: object) => ({
        ...t,
        input: 'present',
        verdict: 'match',
        region: '기능 검사',
        observation: '모의 일치',
      })),
    };
    expect(
      (
        await request.post(`/api/costume-runs/${run.id}/reviews`, { data: { review, revision: 0 } })
      ).ok(),
    ).toBe(true);
    expect(
      (
        await request.post(`/api/costume-runs/${run.id}/decisions`, {
          data: {
            decision: { status: 'accepted', reviewRevision: 1, reason: '모의 판정' },
            revision: 0,
          },
        })
      ).ok(),
    ).toBe(true);
    created.push({ run, review, name });
  }
  await page.goto('/scene');
  await page.getByLabel('이번 생성 목표').fill('인물이 서 있는 장면');
  await page.getByRole('button', { name: '대상 추가', exact: true }).click();
  await page.getByLabel('자료 검색').fill(prefix.replaceAll(' ', ''));
  await page.getByText(/^캐릭터·의상 목록 \(/).click();
  await page.getByRole('button', { name: '대상에 추가', exact: true }).first().click();
  await page.getByRole('button', { name: '대상에 추가', exact: true }).click();
  await page.getByRole('button', { name: `${created[0].name} 앞으로`, exact: true }).click();
  const label = `${created[0].name} · v1 · 인물 1`;
  await page.getByText(`${label}의 변경 추가`, { exact: true }).click();
  await page.getByLabel(`${label} 변경할 의상 조건`, { exact: true }).selectOption('color');
  await page.getByLabel('이번 값', { exact: true }).fill('파랑');
  await page.getByLabel('변경 1 이유').fill('장면의 파란 조명에 맞춤');
  await expect(
    page.getByLabel(`${label} 제외할 구성품`).locator('option[value="coat"]'),
  ).toHaveJSProperty('disabled', true);
  await page.getByLabel(`${label} 제외할 구성품`).selectOption('hat');
  await page.getByLabel('변경 2 이유').fill('이번 장면은 모자를 벗음');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('버전 1 저장됨');
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('button', { name: '제출 준비 기록 만들기' })).toBeEnabled();
  await expect(page.getByAltText('이미지 1', { exact: true })).toBeVisible();
  await expect(page.getByAltText('이미지 2', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('조합 제출문')).toContainText('파랑');
  await expect(page.getByLabel('조합 제출문')).toContainText(
    '‘모자’ 구성품은 참조 이미지에 있어도',
  );
  expect(
    (await (await request.get(`/api/costumes/${created[0].run.costumeId}`)).json()).draft
      .constraints[0].value.value,
  ).toBe('빨강');
  const saved = (await (await request.get('/api/scenes')).json()).find(
    (s: { name: string }) => s.name === '새 장면',
  );
  await page.reload();
  await page.getByLabel('저장한 장면 열기').selectOption(saved.id);
  await expect(page.getByLabel('이번 값', { exact: true })).toHaveValue('파랑');
  await expect(page.getByLabel('변경 2 이유')).toHaveValue('이번 장면은 모자를 벗음');
  await page.getByRole('button', { name: '변경 2 취소', exact: true }).click();
  await expect(page.getByLabel('변경 2 이유')).toHaveCount(0);
  await page.getByRole('button', { name: '되돌리기', exact: true }).click();
  await expect(page.getByLabel('변경 2 이유')).toHaveValue('이번 장면은 모자를 벗음');
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await mkdir('docs/validation/scene-changes', { recursive: true });
  await page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '이번 작업에서 바꿀 조건' }) })
    .screenshot({ path: 'docs/validation/scene-changes/costume.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '이번 작업에서 바꿀 조건' }) })
    .screenshot({ path: 'docs/validation/scene-changes/costume-mobile.png' });
  expect(
    (
      await request.post(`/api/costume-runs/${created[0].run.id}/reviews`, {
        data: { review: created[0].review, revision: 1 },
      })
    ).ok(),
  ).toBe(true);
  await page.getByRole('button', { name: '자료 새로고침' }).click();
  await expect(page.getByRole('button', { name: '제출 준비 기록 만들기' })).toBeDisabled();
  await page.getByRole('button', { name: '제출문 확인', exact: true }).click();
  await expect(page.getByRole('alert').last()).toContainText('검수가 바뀌었습니다');
});
