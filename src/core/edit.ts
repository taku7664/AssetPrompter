import type { GroupId } from './groups.ts';
import type { Tag, Work } from './model.ts';

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}
export function commitHistory<T>(history: History<T>, next: T): History<T> {
  if (JSON.stringify(next) === JSON.stringify(history.present)) return history;
  return { past: [...history.past.slice(-99), history.present], present: next, future: [] };
}
export function undo<T>(history: History<T>): History<T> {
  if (!history.past.length) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past.at(-1)!,
    future: [history.present, ...history.future],
  };
}
export function redo<T>(history: History<T>): History<T> {
  if (!history.future.length) return history;
  return {
    past: [...history.past, history.present],
    present: history.future[0],
    future: history.future.slice(1),
  };
}

/** 화면에 보이는 순서로 범위를 선택하며 숨겨진 행은 추가하지 않습니다. */
export function selectRange(visible: string[], anchor: string | null, id: string) {
  const start = visible.indexOf(anchor ?? id),
    end = visible.indexOf(id);
  if (start < 0 || end < 0) return [id];
  return visible.slice(Math.min(start, end), Math.max(start, end) + 1);
}

/** 선택한 조건의 상대 순서와 출처를 보존하며 그룹·대상을 옮깁니다. */
export function moveTags(
  work: Work,
  ids: string[],
  targetId: string,
  group?: GroupId,
  beforeId?: string,
): Work {
  if (!work.targets.some((target) => target.id === targetId)) return work;
  const chosen = new Set(ids);
  if (beforeId && chosen.has(beforeId)) return work;
  const moving = work.tags
    .filter((tag) => chosen.has(tag.id))
    .map((tag) => ({ ...tag, targetId, group: group ?? tag.group }));
  const remaining = work.tags.filter((tag) => !chosen.has(tag.id));
  let index = beforeId ? remaining.findIndex((tag) => tag.id === beforeId) : -1;
  if (index < 0) {
    const last = remaining.findLastIndex(
      (tag) => tag.targetId === targetId && (!group || tag.group === group),
    );
    index = last < 0 ? remaining.length : last + 1;
  }
  return { ...work, tags: [...remaining.slice(0, index), ...moving, ...remaining.slice(index)] };
}

export function nudgeTags(work: Work, ids: string[], direction: -1 | 1): Work {
  const chosen = new Set(ids);
  const tags = [...work.tags];
  const indexes = tags.map((_, index) => index);
  if (direction === 1) indexes.reverse();
  for (const index of indexes) {
    const tag = tags[index];
    if (!chosen.has(tag.id)) continue;
    let neighbor = index + direction;
    while (
      neighbor >= 0 &&
      neighbor < tags.length &&
      (tags[neighbor].group !== tag.group || tags[neighbor].targetId !== tag.targetId)
    )
      neighbor += direction;
    if (neighbor >= 0 && neighbor < tags.length && !chosen.has(tags[neighbor].id))
      [tags[index], tags[neighbor]] = [tags[neighbor], tags[index]];
  }
  return { ...work, tags };
}

export function insertTags(
  work: Work,
  incoming: Tag[],
  targetId: string,
  group?: GroupId,
  beforeId?: string,
) {
  const copied = incoming.map((tag) => ({
    ...structuredClone(tag),
    id: crypto.randomUUID(),
    targetId,
    group: group ?? tag.group,
  }));
  const next = moveTags(
    { ...work, tags: [...work.tags, ...copied] },
    copied.map((tag) => tag.id),
    targetId,
    group,
    beforeId,
  );
  return { work: next, ids: copied.map((tag) => tag.id) };
}
