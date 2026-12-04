import { expect, it } from 'vitest';
import { compileTurnaround, newTurnaround, turnaroundSchema } from '../../src/core/turnaround.ts';
import { TurnaroundStore } from '../../server/turnarounds.ts';

function ready() {
  const draft = newTurnaround();
  draft.references.push({ id: 'ref', fileId: 'knight.png', note: '' });
  return draft;
}
const files = new Set(['knight.png']);

it('원본 복장을 벗기지 않고 정면·좌측면·후면·우측면을 요청한다', () => {
  const draft = ready();
  const before = JSON.stringify(draft);
  const output = compileTurnaround(draft, files);
  expect(output.ok).toBe(true);
  expect(output.prompt).toContain(
    '화면 왼쪽부터 정면 0도 / 좌측면 90도 (카메라가 인물의 왼쪽면을 봄. 화면에서 인물의 코끝이 화면 왼쪽을 향함) / 후면 180도 / 우측면 90도 (카메라가 인물의 오른쪽면을 봄. 화면에서 인물의 코끝이 화면 오른쪽을 향함)',
  );
  expect(output.prompt).toContain('의상·갑옷·투구·장비를 벗기거나 단순화하지 않음');
  expect(output.prompt).toContain('원본의 자세(팔·다리의 각도, 손 모양, 발 간격)를 네 시점 모두');
  expect(output.prompt).toContain('이미지 1: 캐릭터 원본. 이 모습을 그대로 옮김');
  // 체형 기준용 지시는 이 작업실에 섞이지 않습니다.
  for (const banned of ['측정복', '기준복', '맨발', '사선', '[추가 지시]'])
    expect(output.prompt).not.toContain(banned);
  expect(JSON.stringify(draft)).toBe(before);
});

it('자세·시점 순서·추가 지시는 고른 대로만 출력한다', () => {
  const draft = ready();
  draft.pose = 't';
  draft.views = ['back', 'right', 'front', 'left'];
  draft.note = '등에는 정면과 같은 비늘 무늬가 이어짐';
  draft.references[0].note = '정면 전신';
  const prompt = compileTurnaround(draft, files).prompt;
  expect(prompt).toContain('화면 왼쪽부터 후면 180도 / 우측면 90도');
  expect(prompt).toContain('T포즈');
  expect(prompt).not.toContain('원본의 자세(팔·다리');
  expect(prompt).toContain('이미지 1: 정면 전신');
  expect(prompt).toContain('[추가 지시]\n등에는 정면과 같은 비늘 무늬가 이어짐');
  draft.pose = 'a';
  expect(compileTurnaround(draft, files).prompt).toContain('약 45도 벌려 내림');
});

it('원본 없음·파일 누락·중복 시점·분량 초과를 막고 원문을 자르지 않는다', () => {
  const empty = newTurnaround();
  expect(compileTurnaround(empty, files).errors.join()).toContain('원본 이미지를 등록');
  const draft = ready();
  expect(compileTurnaround(draft, new Set()).errors.join()).toContain('파일을 찾지 못했습니다');
  const long = compileTurnaround(draft, files, 10);
  expect(long.ok).toBe(false);
  expect(long.prompt.length).toBeGreaterThan(10);
  expect(
    turnaroundSchema.safeParse({ ...draft, views: ['front', 'front', 'back', 'right'] }).success,
  ).toBe(false);
  expect(
    turnaroundSchema.safeParse({ ...draft, views: ['front', 'side', 'back', 'quarter'] }).success,
  ).toBe(false);
  const crop = {
    sourceFileId: 'r.png',
    fileId: 'c.png',
    area: { left: 0, top: 0, width: 1, height: 1 },
  };
  expect(
    turnaroundSchema.safeParse({
      ...draft,
      crops: [
        { view: 'front', ...crop },
        { view: 'front', ...crop },
      ],
    }).success,
  ).toBe(false);
});

it('버전을 쌓아 저장하고 다른 창의 저장과 충돌하면 덮어쓰지 않는다', () => {
  const store = new TurnaroundStore(':memory:');
  try {
    const draft = ready();
    expect(store.save(draft, 0)?.revision).toBe(1);
    expect(store.save({ ...draft, name: '다른 창' }, 0)).toBeNull();
    const second = store.save({ ...draft, pose: 'a' }, 1);
    expect(second?.revision).toBe(2);
    expect(store.load(draft.id)?.draft.pose).toBe('a');
    expect(store.load(draft.id, 1)?.draft.pose).toBe('original');
    expect(store.load(draft.id, 1)?.latestRevision).toBe(2);
    expect(store.list()).toHaveLength(1);
    expect(store.versions(draft.id)).toHaveLength(2);
    expect(store.load('없음')).toBeNull();
  } finally {
    store.close();
  }
});
