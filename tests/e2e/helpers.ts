import { expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { guideDefinitionKey, type WeightedGuide } from '../../src/core/weighted-guide.ts';

/**
 * 시험용 PNG 바이트를 만듭니다. 저장소에 이미지를 두지 않기 위한 것입니다.
 * 같은 이름·크기는 항상 같은 그림이 되고, 이름이 다르면 그림도 달라집니다.
 * 앱은 등록 전에 이미지를 해독해 보므로 손으로 줄인 PNG는 쓰지 않습니다.
 */
export async function fixtureBytes(name: string, width = 64, height = 64) {
  const hue = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  // 글꼴이 없어도 이름마다 픽셀이 달라지도록 글자 코드를 아래쪽 점으로 찍습니다.
  const marks = [...name]
    .slice(-32)
    .map(
      (c, i) =>
        `<rect x="${i * 2}" y="${height - 2}" width="2" height="2" fill="rgb(${c.charCodeAt(0) % 256},${(c.charCodeAt(0) * 7) % 256},${(i * 37) % 256})"/>`,
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="hsl(${hue} 30% 92%)"/>
    <ellipse cx="${width / 2}" cy="${height * 0.2}" rx="${width * 0.12}" ry="${height * 0.1}" fill="hsl(${hue} 45% 60%)"/>
    <rect x="${width * 0.36}" y="${height * 0.32}" width="${width * 0.28}" height="${height * 0.5}" fill="hsl(${(hue + 120) % 360} 40% 45%)"/>
    ${marks}
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** 시험용 PNG를 파일로 만들어 경로를 돌려줍니다. 파일 선택 창에 경로로 넘길 때 씁니다. */
export async function fixturePng(name: string, width: number, height: number) {
  const directory = '.cache/e2e-fixtures';
  await mkdir(directory, { recursive: true });
  const path = `${directory}/${name}.png`;
  await writeFile(path, await fixtureBytes(name, width, height));
  return path;
}

/**
 * 레퍼런스 전체를 기준 이미지로 채택한 가이드 초안을 만듭니다.
 * 장면 조합은 채택한 기준 이미지가 있는 가이드만 고를 수 있습니다.
 */
export function acceptedGuide(
  fields: Pick<WeightedGuide, 'id' | 'name' | 'kind' | 'text' | 'target' | 'supplement'>,
  fileId: string,
): WeightedGuide {
  const guide: WeightedGuide = {
    schemaVersion: 1,
    ...fields,
    references: [{ id: 'reference', fileId, region: '이미지 전체' }],
  };
  return {
    ...guide,
    candidates: [
      {
        id: 'candidate',
        fileId,
        note: '레퍼런스 전체를 그대로 기준으로 사용',
        sourceReferenceId: 'reference',
        definitionKey: guideDefinitionKey(guide),
      },
    ],
    acceptedCandidateId: 'candidate',
  };
}

/** 왼쪽 단계 목록에서 제목이 정확히 일치하는 단계로 옮깁니다. */
export async function goStep(page: Page, title: string) {
  await page
    .locator('.flow-step')
    .filter({ has: page.getByText(title, { exact: true }) })
    .click();
}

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

/** 캐릭터 작업실의 ‘제작 조건 정리’ 단계에서 분류 탭(시점·기준복·캐릭터·기타)을 엽니다. */
export async function characterTab(page: Page, label: '시점' | '기준복' | '캐릭터' | '기타') {
  await goStep(page, '제작 조건 정리');
  await page
    .getByRole('navigation', { name: '제작 설정 분류' })
    .getByRole('button', { name: label, exact: true })
    .click();
}

/** 접혀 있을 때만 펼칩니다. 닫힌 details 안의 조작은 누를 수 없습니다. */
async function expand(details: ReturnType<Page['locator']>) {
  if (!(await details.evaluate((el: HTMLDetailsElement) => el.open)))
    await details.locator('summary').first().click();
}

/** ‘기타’ 탭의 부가 요소 도구(항목 추가·붙여넣기·모두 접기 등)를 누르고 목록을 펼쳐 둡니다. */
export async function fieldTool(page: Page, name: string) {
  await characterTab(page, '기타');
  const tools = page.locator('.flow-field-tools');
  await expand(tools);
  await tools.getByRole('button', { name, exact: true }).click();
  await expand(page.locator('.flow-condition-list'));
}

/** 원본에 연결된 체형 기준 하나를 넣습니다. 기준 제작의 제출 전 검사가 요구합니다. */
export async function addBodyBaseline(page: Page, value = '어깨와 골반 폭이 비슷한 마른 체형') {
  await characterTab(page, '캐릭터');
  await page.getByLabel('관찰한 체형').fill(value);
  await page.getByLabel('사진에서 보이는 영역').fill('전신 외곽');
  await page.getByRole('button', { name: '체형 기준 추가', exact: true }).click();
}
