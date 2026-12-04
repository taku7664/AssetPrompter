import { VIEW_LABELS } from './character.ts';
import type { CharacterReviewInput } from './character-review.ts';

type ReviewItem = CharacterReviewInput['items'][number];
const VIEW_ORDER = ['front', 'left', 'back', 'right', 'side', 'quarter'] as const;
type ViewId = (typeof VIEW_ORDER)[number];
const isView = (value: string | undefined): value is ViewId =>
  !!value && (VIEW_ORDER as readonly string[]).includes(value);

/**
 * 검수 목표 ID에서 묶음을 정합니다. 시점이 들어간 목표는 그 시점으로, 제작 설정과 크기 조절은 한 묶음으로,
 * 시점과 상관없는 체형·특징 조건은 따로 묶습니다. 목표와 이어지지 않은 항목은 직접 추가한 항목입니다.
 */
export function reviewGroupOf(requirementId: string | undefined): {
  id: string;
  label: string;
  rank: number;
} {
  if (!requirementId) return { id: 'custom', label: '직접 추가한 항목', rank: 100 };
  const parts = requirementId.split(':');
  const view =
    parts[0] === 'garment' || parts[0] === 'reference'
      ? parts[1]
      : parts[0] === 'field' && parts[2] === 'placement'
        ? parts[3]
        : undefined;
  if (isView(view))
    return { id: view, label: VIEW_LABELS[view], rank: 10 + VIEW_ORDER.indexOf(view) };
  if (parts[0] === 'production' || parts[0] === 'adjustment')
    return { id: 'production', label: '제작 설정', rank: 0 };
  return { id: 'conditions', label: '체형·특징 조건', rank: 50 };
}

/** 묶음 순서로 정렬합니다. 같은 묶음 안의 순서는 그대로 둡니다. */
export function sortByReviewGroup<T extends { id: string }>(targets: T[]): T[] {
  return targets
    .map((target, index) => ({ target, index, rank: reviewGroupOf(target.id).rank }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.target);
}

export type ReviewItemState = 'match' | 'mismatch' | 'unverifiable' | 'unwritten';

/**
 * 항목 하나의 기록 상태입니다. 비교 위치와 관찰을 적지 않았거나, 목표와 이어진 항목에서 제출 내용 확인을
 * 고르지 않았으면 판정 칸의 값과 상관없이 미작성입니다. 제출에서 빠졌다고 적은 조건은 불일치로 셉니다.
 */
export function reviewItemState(item: ReviewItem): ReviewItemState {
  if (!item.region.trim() || !item.observation.trim()) return 'unwritten';
  if (item.requirementId && !item.inputConfirmed && !item.inputMissing) return 'unwritten';
  if (item.inputMissing) return 'mismatch';
  return item.verdict;
}

export type ReviewCounts = Record<ReviewItemState, number>;
const emptyCounts = (): ReviewCounts => ({ match: 0, mismatch: 0, unverifiable: 0, unwritten: 0 });

/** 검수 항목을 묶음별로 나눕니다. index는 전체 목록에서의 순서이며 화면의 항목 번호에 씁니다. */
export function groupReviewItems(items: ReviewItem[]) {
  const groups = new Map<
    string,
    {
      id: string;
      label: string;
      rank: number;
      entries: { item: ReviewItem; index: number }[];
      counts: ReviewCounts;
    }
  >();
  for (const [index, item] of items.entries()) {
    const group = reviewGroupOf(item.requirementId);
    const found = groups.get(group.id) ?? { ...group, entries: [], counts: emptyCounts() };
    found.entries.push({ item, index });
    found.counts[reviewItemState(item)] += 1;
    groups.set(group.id, found);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank);
}

/** 전체 항목의 상태별 개수입니다. 기록 상태의 집계이며 통과 판정이 아닙니다. */
export function reviewCounts(items: ReviewItem[]): ReviewCounts {
  const counts = emptyCounts();
  for (const item of items) counts[reviewItemState(item)] += 1;
  return counts;
}

const NAMES: [ReviewItemState, string][] = [
  ['match', '일치'],
  ['mismatch', '불일치'],
  ['unverifiable', '확인 불가'],
  ['unwritten', '미작성'],
];
/** "일치 12 · 미작성 3"처럼 있는 상태만 적습니다. */
export function reviewCountsText(counts: ReviewCounts): string {
  return NAMES.filter(([state]) => counts[state] > 0)
    .map(([state, name]) => `${name} ${counts[state]}`)
    .join(' · ');
}
