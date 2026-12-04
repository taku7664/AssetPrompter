import { expect, it } from 'vitest';
import {
  groupReviewItems,
  reviewCounts,
  reviewCountsText,
  reviewGroupOf,
  reviewItemState,
  sortByReviewGroup,
} from '../../src/core/character-review-groups.ts';
import { characterReviewTargets } from '../../src/core/character-review-targets.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';
import type { CharacterReviewInput } from '../../src/core/character-review.ts';

type Item = CharacterReviewInput['items'][number];
const item = (id: string, requirementId: string | undefined, more: Partial<Item> = {}): Item => ({
  id,
  ...(requirementId ? { requirementId, inputConfirmed: true } : {}),
  label: id,
  target: '목표',
  region: '부위',
  verdict: 'match',
  observation: '관찰',
  ...more,
});

it('검수 목표 ID에서 제작 설정·시점·조건·직접 추가 묶음을 정한다', () => {
  expect(reviewGroupOf('production:views').id).toBe('production');
  expect(reviewGroupOf('adjustment:chest').label).toBe('제작 설정');
  expect(reviewGroupOf('garment:front:fit')).toMatchObject({ id: 'front', label: '정면' });
  expect(reviewGroupOf('reference:left:image:abc').id).toBe('left');
  expect(reviewGroupOf('field:scar:placement:back').id).toBe('back');
  expect(reviewGroupOf('field:scar')).toMatchObject({ id: 'conditions', label: '체형·특징 조건' });
  expect(reviewGroupOf(undefined).label).toBe('직접 추가한 항목');
  expect(
    sortByReviewGroup(
      ['field:a', 'reference:right:body', 'production:x', 'garment:front:fit', 'production:y'].map(
        (id) => ({ id }),
      ),
    ).map((t) => t.id),
  ).toEqual([
    'production:x',
    'production:y',
    'garment:front:fit',
    'reference:right:body',
    'field:a',
  ]);
});

it('항목 번호는 전체 순서를 유지한 채 묶고, 적지 않은 항목은 판정 칸의 값과 상관없이 미작성으로 센다', () => {
  const items = [
    item('a', undefined, { verdict: 'unverifiable' }),
    item('b', 'garment:front:fit'),
    item('c', 'production:views', { observation: ' ' }),
    item('d', 'garment:front:color', { inputConfirmed: false }),
    item('e', 'reference:back:body', { inputConfirmed: false, inputMissing: true }),
    item('f', 'reference:back:marks', { verdict: 'mismatch' }),
  ];
  expect(items.map(reviewItemState)).toEqual([
    'unverifiable',
    'match',
    'unwritten',
    'unwritten',
    'mismatch',
    'mismatch',
  ]);
  const groups = groupReviewItems(items);
  expect(groups.map((g) => [g.id, g.entries.map((e) => e.index)])).toEqual([
    ['production', [2]],
    ['front', [1, 3]],
    ['back', [4, 5]],
    ['custom', [0]],
  ]);
  expect(reviewCountsText(groups[1].counts)).toBe('일치 1 · 미작성 1');
  expect(reviewCountsText(reviewCounts(items))).toBe('일치 1 · 불일치 2 · 확인 불가 1 · 미작성 2');
  expect(reviewCountsText(reviewCounts([]))).toBe('');
});

it('검수 목표는 제작 설정, 시점별, 조건 순으로 모여 나오고 개수와 ID는 그대로다', () => {
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: 'order',
    name: '순서 검사',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  draft.garment = '기준복';
  const targets = characterReviewTargets(draft);
  const ranks = targets.map((t) => reviewGroupOf(t.id).rank);
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  expect(new Set(targets.map((t) => t.id)).size).toBe(targets.length);
  // 뒤에서 만들어지던 동일 배율 같은 제작 조건도 제작 설정 묶음으로 모입니다.
  const lastProduction = targets.map((t) => t.id.startsWith('production:')).lastIndexOf(true);
  const firstView = targets.findIndex((t) => t.id.startsWith('garment:'));
  expect(lastProduction).toBeLessThan(firstView);
  expect(targets.some((t) => t.id === 'production:sameScale')).toBe(true);
});
