import { afterAll, expect, test } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createApp } from '../../server/app.ts';
import { ImageStore } from '../../server/images.ts';
import { runCli } from '../../cli/assetprompter.ts';

const directory = mkdtempSync(join(tmpdir(), 'assetprompter-cli-'));
const server = createApp(undefined, new ImageStore(join(directory, 'images'))).listen(
  0,
  '127.0.0.1',
);
await new Promise<void>((resolve) => server.once('listening', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No server address');
const io = { url: `http://127.0.0.1:${address.port}` };
afterAll(() => {
  server.close();
  rmSync(directory, { recursive: true, force: true });
});

type Result = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const cli = (...argv: string[]) => runCli(argv, io) as Promise<Result>;
async function image(name: string, color: string) {
  const file = join(directory, name);
  writeFileSync(
    file,
    await sharp({ create: { width: 40, height: 80, channels: 3, background: color } })
      .png()
      .toBuffer(),
  );
  return file;
}
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const extraction = JSON.stringify({
  format: 'assetprompter-character-extraction-v2',
  items: (['headCount', 'silhouette', 'profile'] as const).map((bodyAspect) => ({
    section: '체형',
    bodyAspect,
    label: `검사용 ${bodyAspect}`,
    scope: '정면',
    value: { state: 'value', value: '합성 검사 목표' },
    imageNumber: 1,
    region: '합성 기준 영역',
    unit: '',
  })),
});

test('캐릭터를 만들고 판독 응답을 검토한 뒤 제출·결과·검수·반려·재시도까지 잇는다', async () => {
  const original = await image('original.png', '#808080');
  const created = await cli(
    'character',
    'new',
    '--name',
    '검사 캐릭터',
    '--image',
    original,
    '--role',
    '얼굴과 체형',
  );
  expect(created.revision).toBe(1);

  const request = join(directory, 'extraction');
  const prompt = await cli('character', 'extraction-prompt', created.id, '--dir', request);
  expect(readFileSync(prompt.promptFile, 'utf8')).toContain('이미지 생성 요청이 아닙니다');
  // 내려받은 첨부는 등록한 원본과 바이트가 같아야 합니다.
  expect(sha(prompt.images[0].file)).toBe(sha(original));

  const response = join(directory, 'extraction.json');
  writeFileSync(response, extraction);
  const reviewed = await cli('character', 'extraction-apply', created.id, '--response', response);
  expect(reviewed.saved).toBe(false);
  expect((await cli('get', 'character', created.id)).draft.character.fields).toHaveLength(0);
  const applied = await cli(
    'character',
    'extraction-apply',
    created.id,
    '--response',
    response,
    '--reviewed',
  );
  expect(applied).toMatchObject({ revision: 2, added: 3 });

  // 원본에서 확인하지 못한 항목은 보완을 맡겨야 채택할 수 있고, 맡기면 요청문이 바뀝니다.
  const unknownResponse = join(directory, 'extraction-unknown.json');
  const parsed = JSON.parse(extraction);
  parsed.items[0].value = { state: 'unknown', reason: '합성 검사에서 가려짐' };
  for (const item of parsed.items) item.observedFrom = '앞쪽 사선';
  writeFileSync(unknownResponse, JSON.stringify(parsed));
  const unknownCharacter = await cli(
    'character',
    'new',
    '--name',
    '미확정 검사',
    '--image',
    original,
    '--role',
    '얼굴과 체형',
  );
  const observed = await cli(
    'character',
    'extraction-apply',
    unknownCharacter.id,
    '--response',
    unknownResponse,
    '--reviewed',
  );
  // 판독 응답이 적은 관찰 방향은 방향을 적지 않은 원본에 옮겨 적고 그 사실을 알립니다.
  expect(observed.directions).toEqual(['이미지 1: 앞쪽 사선']);
  expect(
    (await cli('get', 'character', unknownCharacter.id)).draft.character.images[0].direction,
  ).toBe('앞쪽 사선');
  // 방향은 만들 때 직접 적을 수도 있고, 목록에 없는 값은 받지 않습니다.
  const directed = await cli(
    'character',
    'new',
    '--name',
    '방향 검사',
    '--image',
    original,
    '--role',
    '얼굴과 체형',
    '--direction',
    '후면',
  );
  expect((await cli('get', 'character', directed.id)).draft.character.images[0].direction).toBe(
    '후면',
  );
  await expect(
    cli(
      'character',
      'new',
      '--name',
      '방향 오류',
      '--image',
      original,
      '--role',
      '얼굴과 체형',
      '--direction',
      '위',
    ),
  ).rejects.toThrow('--direction은 정면');
  const before = await cli('preview', 'character', unknownCharacter.id);
  await expect(
    cli('character', 'field', unknownCharacter.id, '--label', '없는 항목', '--natural'),
  ).rejects.toThrow('항목을 하나로 정하지 못했습니다');
  await cli('character', 'field', unknownCharacter.id, '--label', '검사용 headCount', '--natural');
  const after = await cli('preview', 'character', unknownCharacter.id);
  expect(after.prompt).not.toBe(before.prompt);
  expect(
    (await cli('get', 'character', unknownCharacter.id)).draft.character.fields[0]
      .naturalCompletion,
  ).toBe(true);

  const checked = await cli('preview', 'character', created.id);
  expect(checked.ok).toBe(true);
  const prepared = await cli('run', 'prepare', 'character', created.id);
  const exported = await cli(
    'run',
    'export',
    'character',
    prepared.runId,
    '--dir',
    join(directory, 'run'),
  );
  expect(readFileSync(exported.prompts[0], 'utf8')).toBe(checked.prompt);
  expect(sha(exported.images[0].file)).toBe(sha(original));

  const submitted = await cli(
    'run',
    'submit',
    'character',
    prepared.runId,
    '--service',
    '검사 도구',
  );
  expect(submitted.asPrepared).toBe(true);
  const candidate = await image('candidate.png', '#a0a0a0');
  await cli('run', 'outcome', 'character', prepared.runId, '--image', candidate);

  const reviewFile = join(directory, 'review.json');
  await cli('review', 'template', 'character', prepared.runId, '--out', reviewFile);
  const template = JSON.parse(readFileSync(reviewFile, 'utf8'));
  expect(template.review.items.length).toBe(template.targets.length);
  // 채우지 않은 검수는 저장할 수 없습니다.
  await expect(
    cli('review', 'save', 'character', prepared.runId, '--file', reviewFile),
  ).rejects.toThrow();
  for (const item of template.review.items)
    Object.assign(item, {
      inputConfirmed: true,
      region: '정면',
      verdict: 'mismatch',
      observation: '검사용 불일치',
    });
  writeFileSync(reviewFile, JSON.stringify(template));
  await cli('review', 'save', 'character', prepared.runId, '--file', reviewFile);
  await expect(
    cli(
      'decide',
      'character',
      prepared.runId,
      '--status',
      'accepted',
      '--reason',
      '불일치인데 채택 시도',
    ),
  ).rejects.toThrow();
  const rejected = await cli(
    'decide',
    'character',
    prepared.runId,
    '--status',
    'rejected',
    '--reason',
    '검사용 반려',
  );
  expect(rejected.next.join(' ')).toContain('retry character');

  const retried = await cli('retry', 'character', prepared.runId, '--save');
  expect(retried.id).not.toBe(created.id);
  expect((await cli('get', 'character', retried.id)).draft.retryOf).toBe(prepared.runId);
});

test('의상은 구성품마다 앞뒤 칸을 만들고 뒷면 자료가 없는 구성품은 앞면 한 칸만 요청한다', async () => {
  const created = await cli(
    'costume',
    'new',
    '--name',
    '검사 의상',
    '--image',
    await image('costume.png', '#303030'),
    '--component',
    '셔츠',
    '--component',
    '바지',
  );
  await cli(
    'costume',
    'unknown',
    created.id,
    '--component',
    '바지',
    '--reason',
    '뒷면이 보이지 않음',
  );
  const saved = await cli('get', 'costume', created.id);
  expect(saved.draft.panels).toHaveLength(4);
  const checked = await cli('preview', 'costume', created.id);
  expect(checked.ok).toBe(true);
  expect(saved.draft.emptyBack).toBe('omit');
  expect(checked.sheetPrompts[0]).toContain('1행 1열: 셔츠 앞면 / 1행 2열: 같은 셔츠 뒷면');
  expect(checked.sheetPrompts[0]).toContain('1행 3열: 바지 앞면. 뒷면 자료가 없어 이 한 칸만');
  expect(checked.sheetPrompts[0]).not.toContain('자료 없음 칸에');
  // 이전처럼 '자료 없음' 칸을 두려면 배치를 되돌립니다.
  await cli('costume', 'sheet', created.id, '--empty-back', 'label');
  const labeled = await cli('preview', 'costume', created.id);
  expect(labeled.sheetPrompts[0]).toContain('바지 뒷면 자료 없음');
  await cli('costume', 'sheet', created.id, '--empty-back', 'omit');
  expect((await cli('get', 'costume', created.id)).draft.emptyBack).toBe('omit');
  await expect(
    cli('costume', 'unknown', created.id, '--component', '없는 구성품', '--reason', '이유'),
  ).rejects.toThrow('구성품을 찾지 못했습니다');
});

test('의상 판독 요청을 내려받고 응답을 검토한 뒤에만 구성품·좌우·미확정을 넣는다', async () => {
  const created = await cli(
    'costume',
    'new',
    '--name',
    '판독 의상',
    '--image',
    await image('costume-reading.png', '#505050'),
    '--use',
    '의상 전체. 검은 쓰지 않음',
  );
  const dir = join(directory, 'costume-reading');
  const request = await cli('costume', 'extraction-prompt', created.id, '--dir', dir);
  const prompt = readFileSync(request.promptFile, 'utf8');
  expect(prompt).toContain('이미지 1: 의상 전체. 검은 쓰지 않음');
  expect(request.images).toHaveLength(1);
  const file = join(directory, 'costume-reading.json');
  writeFileSync(
    file,
    JSON.stringify({
      format: 'assetprompter-costume-extraction-v1',
      components: [
        {
          name: '셔츠',
          imageNumber: 1,
          region: '상체',
          side: 'center',
          backVisible: false,
          hidden: ['밑단이 바지 안에 들어가 보이지 않음'],
        },
        {
          name: '귀걸이',
          imageNumber: 1,
          region: '인물의 오른쪽 귀',
          side: 'right',
          opposite: 'unknown',
          backVisible: false,
          hidden: [],
        },
        {
          name: '검',
          imageNumber: 1,
          region: '허리',
          side: 'left',
          opposite: 'absent',
          backVisible: true,
          hidden: [],
        },
      ],
    }),
  );
  const review = await cli(
    'costume',
    'extraction-apply',
    created.id,
    '--response',
    file,
    '--skip',
    '검',
  );
  expect(review.saved).toBe(false);
  expect(review.review.components.map((c: { name: string }) => c.name)).toEqual(['셔츠', '귀걸이']);
  expect(review.review.backs).toEqual(['셔츠', '귀걸이']);
  expect((await cli('get', 'costume', created.id)).draft.components).toHaveLength(0);
  const applied = await cli(
    'costume',
    'extraction-apply',
    created.id,
    '--response',
    file,
    '--skip',
    '검',
    '--reviewed',
  );
  expect(applied.revision).toBe(2);
  const saved = (await cli('get', 'costume', created.id)).draft;
  expect(saved.components.map((c: { name: string }) => c.name)).toEqual(['셔츠', '귀걸이']);
  expect(saved.constraints[0]).toMatchObject({
    source: 'observed',
    value: { kind: 'side', side: 'right', opposite: 'unknown' },
  });
  expect(saved.unknowns).toHaveLength(3);
  const checked = await cli('preview', 'costume', created.id);
  expect(checked.ok).toBe(true);
  expect(checked.sheetPrompts[0]).toContain('2열×1행. 구성품마다 앞면 한 칸씩 놓고');
  writeFileSync(file, '판독하지 못했습니다');
  await expect(cli('costume', 'extraction-apply', created.id, '--response', file)).rejects.toThrow(
    'JSON이 아닙니다',
  );
});

test('한쪽에만 있는 것의 위치를 의상·캐릭터·기본 4면도에 같은 값으로 넣는다', async () => {
  const original = await image('placement.png', '#909090');
  const costume = await cli(
    'costume',
    'new',
    '--name',
    '위치 검사 의상',
    '--image',
    original,
    '--component',
    '귀걸이',
  );
  await cli('costume', 'side', costume.id, '--component', '귀걸이', '--side', 'right');
  // 같은 구성품에 다시 넣으면 조건을 늘리지 않고 고칩니다.
  await cli(
    'costume',
    'side',
    costume.id,
    '--component',
    '귀걸이',
    '--side',
    'right',
    '--opposite',
    'unknown',
  );
  const savedCostume = await cli('get', 'costume', costume.id);
  expect(savedCostume.draft.constraints).toHaveLength(1);
  expect(savedCostume.draft.constraints[0].value).toEqual({
    kind: 'side',
    side: 'right',
    opposite: 'unknown',
  });
  expect((await cli('preview', 'costume', costume.id)).sheetPrompts[0]).toContain(
    '귀걸이: 인물의 오른쪽에 있음. 인물의 왼쪽은 원본에서 확인하지 못한 쪽',
  );
  await expect(
    cli('costume', 'side', costume.id, '--component', '귀걸이', '--side', '오른쪽'),
  ).rejects.toThrow('인물 자신의 몸 기준');
  await cli('costume', 'side', costume.id, '--component', '귀걸이', '--clear');
  expect((await cli('get', 'costume', costume.id)).draft.constraints).toHaveLength(0);

  const character = await cli(
    'character',
    'new',
    '--name',
    '위치 검사 캐릭터',
    '--image',
    original,
    '--role',
    '얼굴과 체형',
  );
  await expect(
    cli('character', 'feature', character.id, '--label', '눈밑점', '--value', '작은 점 하나'),
  ).rejects.toThrow('--evidence');
  await cli(
    'character',
    'feature',
    character.id,
    '--label',
    '눈밑점',
    '--value',
    '작은 점 하나',
    '--evidence',
    '얼굴',
    '--side',
    'right',
  );
  const field = (await cli('get', 'character', character.id)).draft.character.fields[0];
  expect(field).toMatchObject({
    section: '고유 특징',
    placement: { side: 'right', opposite: 'absent' },
  });
  expect((await cli('preview', 'character', character.id)).prompt).toContain(
    '  좌측면: 카메라 쪽(인물의 왼쪽)에는 없음',
  );
  await cli('character', 'field', character.id, '--label', '눈밑점', '--no-side');
  expect(
    (await cli('get', 'character', character.id)).draft.character.fields[0].placement,
  ).toBeUndefined();

  const file = join(directory, 'turnaround.json');
  const uploaded = await cli('image', 'add', original);
  writeFileSync(
    file,
    JSON.stringify({
      schemaVersion: 1,
      id: 'placement-turnaround',
      name: '위치 검사 4면도',
      references: [{ id: 'ref', fileId: uploaded[0].fileId, note: '' }],
      views: ['front', 'left', 'back', 'right'],
      pose: 'original',
      note: '',
      results: [],
      crops: [],
    }),
  );
  await cli('put', 'turnaround', '--file', file, '--revision', '0');
  await cli(
    'turnaround',
    'placement',
    'placement-turnaround',
    '--name',
    '귀걸이',
    '--side',
    'right',
  );
  const sheet = await cli('preview', 'turnaround', 'placement-turnaround');
  expect(sheet.prompt).toContain('[좌우 위치]');
  expect(sheet.prompt).toContain('  후면: 화면 오른쪽(인물의 오른쪽)에만 있음');
  await cli('turnaround', 'placement', 'placement-turnaround', '--remove', '귀걸이');
  expect((await cli('get', 'turnaround', 'placement-turnaround')).draft.placements).toBeUndefined();
});

test('가이드는 비교 기록이 있어야 채택하고 조건을 바꾸면 채택을 푼다', async () => {
  const created = await cli(
    'guide',
    'new',
    '--kind',
    'style',
    '--name',
    '검사 스타일',
    '--target',
    '장면 전체',
    '--image',
    await image('style.png', '#c0c0ff'),
    '--region',
    '전체의 선과 채색',
    '--text',
    'flat_color',
  );
  // 태그 판독 요청문은 가이드 종류에 맞는 그룹만 묻고, 받은 원본은 등록한 파일과 같습니다.
  const tagDir = join(directory, 'tags');
  const tags = await cli('guide', 'tag-prompt', created.id, '--ignore', '인물', '--dir', tagDir);
  const tagPrompt = readFileSync(tags.promptFile, 'utf8');
  expect(tagPrompt).toContain('style: 스타일');
  expect(tagPrompt).not.toContain('pose: 포즈');
  expect(tagPrompt).toContain('가져올 특징: 전체의 선과 채색');
  expect(tagPrompt).toContain('추출하지 않을 특징: 인물');
  // 스타일은 그림체 설명 문장도 받고, 응답을 넣는 명령을 다음 할 일로 알려 줍니다.
  expect(tagPrompt).toContain('[style_description]');
  expect(tagPrompt).not.toContain('JroAIChat');
  expect(tags.next.join('\n')).toContain('guide tag-apply');
  expect(tags.next.join('\n')).toContain('‘그림체 설명’');
  expect(sha(tags.images[0].file)).toBe(sha(join(directory, 'style.png')));

  // 판독 응답은 검토 전에는 저장하지 않고, 제목 줄을 뺀 태그와 그림체 설명을 나눠 보여 줍니다.
  const tagResponse = join(directory, 'tag-response.txt');
  writeFileSync(
    tagResponse,
    '[style]\nflat_color, thick_outline\n[unc]\nrough_pencil_line\n[style_description]\n선은 연필처럼 결이 거칠다.\n[unknowns]\nrough_pencil_line 표기 미확인',
  );
  const tagReview = await cli('guide', 'tag-apply', created.id, '--response', tagResponse);
  expect(tagReview).toMatchObject({
    saved: false,
    review: {
      text: 'flat_color, thick_outline, rough_pencil_line',
      supplement: '선은 연필처럼 결이 거칠다.',
      supplementField: '그림체 설명',
      uncertain: ['rough_pencil_line'],
    },
  });
  expect((await cli('get', 'guide', created.id)).draft.text).toBe('flat_color');
  // 이미 적은 태그는 --replace 없이는 바꾸지 않습니다.
  await expect(
    cli('guide', 'tag-apply', created.id, '--response', tagResponse, '--reviewed'),
  ).rejects.toThrow('--replace');
  await cli(
    'guide',
    'tag-apply',
    created.id,
    '--response',
    tagResponse,
    '--reviewed',
    '--replace',
    '--skip-uncertain',
  );
  expect((await cli('get', 'guide', created.id)).draft).toMatchObject({
    text: 'flat_color, thick_outline',
    supplement: '선은 연필처럼 결이 거칠다.',
  });
  // 응답을 통째로 붙이면 제목 줄이 약화 구간으로 읽히므로 제출 검사가 막습니다.
  const rawGuide = await cli(
    'guide',
    'new',
    '--kind',
    'style',
    '--name',
    '통째로 붙인 스타일',
    '--target',
    '장면 전체',
    '--image',
    join(directory, 'style.png'),
    '--region',
    '전체',
    '--text-file',
    tagResponse,
  );
  const rawPreview = await cli('preview', 'guide', rawGuide.id);
  expect(rawPreview.ok).toBe(false);
  expect(rawPreview.errors.join('\n')).toContain('판독 응답의 제목 줄([style])');

  await expect(
    cli('guide', 'candidate', created.id, '--image', await image('new.png', '#ffffff')),
  ).rejects.toThrow('스타일은');
  await cli('guide', 'candidate', created.id, '--use-reference', '1');
  await expect(cli('guide', 'accept', created.id, '--candidate', '1')).rejects.toThrow(
    '비교한 내용',
  );
  await cli('guide', 'note', created.id, '--candidate', '1', '--note', '원본과 같은 파일');
  await cli('guide', 'accept', created.id, '--candidate', '1');
  const sources = await cli('scene', 'sources');
  expect(sources.guides[0]).toMatchObject({ guideId: created.id, selectable: true });

  const scene = await cli(
    'scene',
    'new',
    '--name',
    '검사 장면',
    '--goal',
    '목표',
    '--subject',
    '인물 A',
  );
  await cli('scene', 'add-guide', scene.id, '--guide', created.id, '--reviewed');
  expect((await cli('get', 'scene', scene.id)).draft.guides[0]).toMatchObject({
    sceneWide: true,
    reviewed: true,
  });
  // 같은 가이드를 다시 넣으면 중복 첨부하지 않고 버전만 맞춥니다.
  await cli('scene', 'add-guide', scene.id, '--guide', created.id, '--reviewed');
  expect((await cli('get', 'scene', scene.id)).draft.guides).toHaveLength(1);
  // 기본 목록은 쓸 수 있는 버전과 최근 버전만, --all은 저장한 버전 전부를 보여 줍니다.
  const every = await cli('scene', 'sources', '--all');
  expect(every.guides.length).toBeGreaterThan(sources.guides.length);

  await cli('guide', 'set', created.id, '--text', 'thick_outline');
  expect((await cli('get', 'guide', created.id)).draft.acceptedCandidateId).toBeUndefined();
});

test('서버에 연결하지 못하면 실행 방법을 알려 준다', async () => {
  await expect(runCli(['health'], { url: 'http://127.0.0.1:9' })).rejects.toThrow('npm run dev');
});
