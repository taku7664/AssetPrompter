import { expect, test } from '@playwright/test';
import { BODY_REFERENCE_GARMENT, MEASUREMENT_GARMENT } from '../../src/core/character-garment.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';
import { characterTab, fixtureBytes, goStep, openWorkById } from './helpers.ts';

test('새 작업은 체형 기준복으로 시작하고 과거 복장 설정은 확인을 거쳐 교체한다', async ({
  page,
  request,
}) => {
  const [firstLine, secondLine] = BODY_REFERENCE_GARMENT.text.split('\n');
  await page.goto('/');
  await characterTab(page, '기준복');
  // 기준복은 직접 적는 칸이 아니라 고정 문구입니다.
  const garment = page.getByLabel('이번 제작의 기준복', { exact: true });
  await expect(garment).toContainText(firstLine);
  await expect(garment.locator('input, textarea')).toHaveCount(0);

  // 과거 측정복(크롭 상의·쇼츠)으로 저장된 작업은 화면에서 만들 수 없어 저장 경로로 넣습니다.
  const image = await (
    await request.post('/api/images', {
      headers: { 'Content-Type': 'image/png', 'X-File-Name': 'garment.png' },
      data: await fixtureBytes('garment-legacy-source'),
    })
  ).json();
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: `과거 복장 검사 ${Date.now()}`,
    fields: [],
    sections: [...CHARACTER_SECTIONS],
    images: [{ id: 'source', fileId: image.fileId, role: '검사 원본', ignore: '' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  draft.garment = MEASUREMENT_GARMENT.text;
  draft.garmentProfile = MEASUREMENT_GARMENT.id;
  expect((await request.post('/api/characters', { data: { draft, revision: 0 } })).ok()).toBe(true);
  await openWorkById(page, draft.character.id);
  await characterTab(page, '기준복');
  await expect(garment).toContainText('자연 허리선보다 위');
  await goStep(page, '제출 자료 준비');
  const issues = page.locator('.character-issues');
  await expect(issues).toContainText('지정된 측정복을 적용하세요');
  await expect(page.getByRole('button', { name: '요청문 복사', exact: true })).toBeDisabled();

  await characterTab(page, '기준복');
  const apply = page.getByRole('button', { name: '체형 기준복 적용', exact: true });
  let asked = '';
  page.once('dialog', (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await apply.click();
  expect(asked).toBe('이 작업의 복장 설정을 체형 기준복으로 교체할까요?');
  await expect(garment).toContainText('대퇴 시작점 바로 아래');
  page.once('dialog', (dialog) => dialog.accept());
  await apply.click();
  await expect(garment).toContainText(secondLine);
  await expect(garment).not.toContainText('자연 허리선보다 위');
  await goStep(page, '제출 자료 준비');
  await expect(page.getByLabel('캐릭터 제출문')).toContainText(firstLine);
  await expect(page.locator('.character-issues')).not.toContainText('지정된 측정복');
});
