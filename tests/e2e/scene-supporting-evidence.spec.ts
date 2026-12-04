import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { openWorkById } from './helpers.ts';

test('원래 결과에서 이어 만든 보조 이미지를 검수 항목에 연결해 저장한다', async ({
  page,
  request,
}) => {
  const upload = async (path: string) => {
    const response = await request.post('/api/images', {
      headers: { 'Content-Type': 'image/png', 'X-File-Name': 'review-evidence.png' },
      data: await readFile(path),
    });
    expect(response.ok()).toBe(true);
    return (await response.json()) as { fileId: string };
  };
  const original = await upload('docs/validation/guide-matrix-20261029/baseline/result.png');
  const auxiliary = await upload(
    'docs/validation/controlled-edit-20261029/costume-reference/result.png',
  );
  const id = randomUUID();
  const draft = {
    schemaVersion: 1,
    id,
    name: `보조 근거 검사 ${id}`,
    goal: '후면 의상 확인',
    subjects: [],
    assets: [],
    guides: [],
    relations: [],
  };
  expect((await request.post('/api/scenes', { data: { draft, revision: 0 } })).ok()).toBe(true);
  const parent = await (
    await request.post(`/api/scenes/${id}/runs`, { data: { revision: 1 } })
  ).json();
  expect(
    (
      await request.post(`/api/scene-runs/${parent.id}/submission`, {
        data: { prompt: parent.prompt, fileIds: [], service: '기능 검사', model: '', note: '' },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (
      await request.post(`/api/scene-runs/${parent.id}/outcome`, {
        data: { status: 'images', fileIds: [original.fileId], note: '' },
      })
    ).ok(),
  ).toBe(true);
  const branch = await (
    await request.post(`/api/scene-runs/${parent.id}/branch`, {
      data: { candidateFileId: original.fileId },
    })
  ).json();
  branch.goal = '후면을 보여 주세요';
  branch.editBranch.preserve = '인물과 의상 유지';
  branch.editBranch.confirmed = true;
  expect((await request.post('/api/scenes', { data: { draft: branch, revision: 0 } })).ok()).toBe(
    true,
  );
  const child = await (
    await request.post(`/api/scenes/${branch.id}/runs`, { data: { revision: 1 } })
  ).json();
  expect(
    (
      await request.post(`/api/scene-runs/${child.id}/submission`, {
        data: {
          prompt: child.prompt,
          fileIds: [original.fileId],
          service: '기능 검사',
          model: '',
          note: '',
        },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (
      await request.post(`/api/scene-runs/${child.id}/outcome`, {
        data: { status: 'images', fileIds: [auxiliary.fileId], note: '' },
      })
    ).ok(),
  ).toBe(true);
  const candidates = await (
    await request.get(`/api/scene-runs/${parent.id}/supporting-candidates`)
  ).json();
  expect(candidates).toMatchObject([{ runId: child.id, candidateFileId: auxiliary.fileId }]);

  await page.goto('/scene');
  await openWorkById(page, id);
  await page.locator('summary').filter({ hasText: /^v1 ·/ }).click();
  await page.getByRole('button', { name: '실제 제출·결과 기록 열기' }).click();
  const review = page.locator('section[aria-label="장면 항목별 검수"]');
  await review.getByLabel('1. 보조 결과 추가').selectOption(`${child.id}:${auxiliary.fileId}`);
  await expect(review.getByAltText('검수에 연결한 보조 결과')).toBeVisible();
  await review
    .getByLabel('1. 보조 결과 연결 근거')
    .fill('머리색과 의상 색이 이어지지만 구조 일치는 불명확하다');
  await review.getByLabel('실제 입력 전달').selectOption('present');
  await review.getByLabel('이미지 판정').selectOption('unverifiable');
  await review.getByLabel('관찰 내용·확인 불가 이유').fill('보조 결과에서도 뒷면 구조가 가려짐');
  await review.getByRole('button', { name: '검수 새 버전 저장' }).click();
  await expect(review.getByRole('status')).toHaveText('검수 1 저장됨');
  const saved = await (await request.get(`/api/scene-runs/${parent.id}/reviews`)).json();
  expect(saved[0].items[0].supportingEvidence).toEqual([
    {
      runId: child.id,
      candidateFileId: auxiliary.fileId,
      continuityNote: '머리색과 의상 색이 이어지지만 구조 일치는 불명확하다',
    },
  ]);
});
