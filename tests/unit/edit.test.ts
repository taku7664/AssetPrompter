import { expect, test } from 'vitest';
import {
  commitHistory,
  insertTags,
  moveTags,
  nudgeTags,
  redo,
  selectRange,
  undo,
  type History,
} from '../../src/core/edit.ts';
import { makeTag, newWork, workSchema } from '../../src/core/model.ts';
import { lookup, searchDictionary } from '../../src/core/dictionary.ts';

function fixture() {
  const work = newWork();
  work.targets.push({ id: 'a', name: '인물 A', kind: 'person' });
  work.tags = ['black_hair', 'long_hair', 'blue_eyes', 'bangs'].map((text) =>
    makeTag(text, 'scene', 'hair'),
  );
  work.tags[1].enabled = false;
  work.tags[1].notes = '왼쪽에만 장식';
  work.tags[1].details.count = 2;
  return work;
}

test('필터로 보이는 순서만 범위 선택한다', () => {
  expect(selectRange(['a', 'c', 'e'], 'e', 'a')).toEqual(['a', 'c', 'e']);
  expect(selectRange(['a', 'c'], 'hidden', 'c')).toEqual(['c']);
});
test('다중 이동에서 순서와 출처를 지키고 원본을 변경하지 않는다', () => {
  const work = fixture();
  const next = moveTags(
    work,
    work.tags.slice(0, 2).map((tag) => tag.id),
    'a',
    'costume',
  );
  const moved = next.tags.filter((tag) => tag.targetId === 'a');
  expect(moved.map((tag) => tag.text)).toEqual(['black_hair', 'long_hair']);
  expect(moved[1]).toMatchObject({ enabled: false, notes: '왼쪽에만 장식', details: { count: 2 } });
  expect(work.tags[1].group).toBe('hair');
  expect(workSchema.safeParse(next).success).toBe(true);
});
test('선택 블록의 순서를 유지하며 위아래로 옮긴다', () => {
  const work = fixture();
  const ids = work.tags.slice(1, 3).map((tag) => tag.id);
  expect(nudgeTags(work, ids, -1).tags.map((tag) => tag.text)).toEqual([
    'long_hair',
    'blue_eyes',
    'black_hair',
    'bangs',
  ]);
  expect(nudgeTags(work, ids, 1).tags.map((tag) => tag.text)).toEqual([
    'black_hair',
    'bangs',
    'long_hair',
    'blue_eyes',
  ]);
});
test('행 앞에 놓기와 자기 자신에게 놓기를 구분한다', () => {
  const work = fixture();
  expect(moveTags(work, [work.tags[3].id], 'scene', 'hair', work.tags[0].id).tags[0].text).toBe(
    'bangs',
  );
  expect(moveTags(work, [work.tags[0].id], 'scene', 'hair', work.tags[0].id)).toBe(work);
});
test('붙여넣기는 새 ID를 부여하며 비활성·수치·설명을 보존한다', () => {
  const work = fixture();
  const result = insertTags(work, [work.tags[1]], 'a');
  const pasted = result.work.tags.find((tag) => tag.id === result.ids[0])!;
  expect(pasted.id).not.toBe(work.tags[1].id);
  expect(pasted).toMatchObject({
    targetId: 'a',
    group: 'hair',
    enabled: false,
    notes: '왼쪽에만 장식',
    details: { count: 2 },
  });
  pasted.details.count = 9;
  expect(work.tags[1].details.count).toBe(2);
});
test('이동과 잘라내기·붙여넣기를 독립된 한 단계씩 복원한다', () => {
  const work = fixture();
  let history: History<typeof work> = { past: [], present: work, future: [] };
  history = commitHistory(history, { ...work, tags: work.tags.slice(2) });
  history = commitHistory(history, insertTags(history.present, work.tags.slice(0, 2), 'a').work);
  expect(undo(history).present.tags).toHaveLength(2);
  expect(undo(undo(history)).present).toEqual(work);
  expect(redo(undo(history)).present).toEqual(history.present);
});
test('사전 별칭과 한국어 검색을 지원한다', () => {
  expect(lookup('blond_hair')?.text).toBe('blonde_hair');
  expect(searchDictionary('검은머리', [])[0]?.text).toBe('black_hair');
});
test('저장할 때 대상 누락과 중복 ID를 거절한다', () => {
  const work = fixture();
  expect(workSchema.safeParse({ ...work, tags: [...work.tags, work.tags[0]] }).success).toBe(false);
  expect(
    workSchema.safeParse({ ...work, tags: [{ ...work.tags[0], targetId: 'missing' }] }).success,
  ).toBe(false);
});
