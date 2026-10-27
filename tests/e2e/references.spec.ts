import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { newWork } from '../../src/core/model.ts';

test('이미지 등록부터 범위별 추출 요청과 미분류 응답 보관까지 이어진다', async ({
  page,
  request,
}) => {
  const { revision } = await (await request.get('/api/draft')).json();
  expect((await request.put('/api/draft', { data: { work: newWork(), revision } })).ok()).toBe(
    true,
  );
  await page.goto('/legacy');
  await page.getByLabel('참조 이미지 파일').setInputFiles({
    name: '의상.png',
    mimeType: 'image/png',
    buffer: readFileSync('public/ui/panel-border-001.png'),
  });
  await expect(page.getByLabel('이미지 이름', { exact: true })).toHaveValue('의상.png');
  await expect
    .poll(() =>
      page
        .locator('.reference-preview img')
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByLabel('참조 역할 그룹').selectOption('costume');
  await page.getByLabel('참조에서 가져올 특징').fill('망토와 장식');
  await page.getByLabel('참조에서 제외할 특징').fill('모자');
  await page.getByRole('button', { name: '역할 연결', exact: true }).click();
  await page.getByRole('button', { name: '태그 추출 요청', exact: true }).click();
  const prompt = page.getByLabel('태그 추출 요청문');
  await expect(prompt).toContainText('Danbooru');
  await expect(prompt).toContainText('costume: 의상·소품');
  await expect(prompt).not.toContainText('hair:');
  await expect(prompt).toContainText('[unc]');
  await page.getByRole('dialog').getByLabel('의상·소품', { exact: true }).uncheck();
  await page.getByRole('dialog').getByLabel('얼굴·머리·눈', { exact: true }).check();
  await expect(prompt).not.toContainText('망토와 장식');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '응답 붙여넣기', exact: true }).click();
  const raw =
    '[costume]\ncloak\n[unc]\nblack_hair\n[notes]\n표기 확인 필요\n[unknowns]\n뒷면 미확인';
  await page.getByLabel('추출 응답 원문').fill(raw);
  await page.getByRole('button', { name: '검토 내용 적용' }).click();
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(page.locator('.local-badge')).toContainText('자동 저장됨');
  await page.reload();
  await expect(page.getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: '추출 원문 1건 보기' }).click();
  await expect(page.getByRole('dialog').locator('pre').first()).toHaveText(raw);
  const { work } = await (await request.get('/api/draft')).json();
  expect(work.tags.find((tag: { text: string }) => tag.text === 'black_hair').group).toBe('unc');
  expect(work.tags[0].source.referenceId).toBe(work.images[0].id);
});
