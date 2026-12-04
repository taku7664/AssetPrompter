import { expect, it } from 'vitest';
import {
  groupCostumeReviewTargets,
  markCostumeGroupMatch,
  recordCostumeGroupIssue,
} from '../../src/core/costume-review-groups.ts';
import { costumeAcceptanceIssues, type CostumeReviewTarget } from '../../src/core/costume-runs.ts';

const targets: CostumeReviewTarget[] = [
  { id: 'layout', target: '전체 배치' },
  { id: 'panel:0:structure', target: '1번 앞면 (치마): 구조' },
  { id: 'panel:0:detail', target: '1번 앞면: 장식' },
  { id: 'panel:0:provenance', target: '1번 앞면: 추정 구분' },
  { id: 'unknown:back', target: '치마 뒷면 미확정' },
];

it('세부 목표를 면별 한 줄로 묶되 채택 검사는 모든 원래 목표를 유지한다', () => {
  const groups = groupCostumeReviewTargets(targets);
  expect(groups.map((group) => group.label)).toEqual([
    '시트 전체 배치',
    '1번 앞면 (치마)',
    '치마 뒷면 미확정',
  ]);
  let review = { candidateFileId: 'a'.repeat(64) + '.png', items: [], note: '' } as Parameters<
    typeof markCostumeGroupMatch
  >[0];
  review = markCostumeGroupMatch(review, groups[1]);
  expect(review.items.map((item) => item.id)).toEqual([
    'panel:0:structure',
    'panel:0:detail',
    'panel:0:provenance',
  ]);
  expect(costumeAcceptanceIssues(targets, review)).toHaveLength(2);
  review = recordCostumeGroupIssue(
    review,
    groups[1].targets[1],
    groups[1].label,
    '원본의 주름과 다름',
    'present',
    'mismatch',
  );
  expect(review.items.find((item) => item.id === 'panel:0:detail')?.verdict).toBe('mismatch');
  expect(costumeAcceptanceIssues(targets, review)).toHaveLength(3);
});

it('자료 없는 뒷면도 앞뒤 목록에서 한 줄로 검수한다', () => {
  const groups = groupCostumeReviewTargets([
    { id: 'panel:1:absence', target: '2번 뒷면 (치마): 자료 없음 칸' },
    { id: 'unknown:back', target: '치마 뒷면 미확정' },
  ]);
  expect(groups.map((group) => group.label)).toEqual(['2번 뒷면 (치마)', '치마 뒷면 미확정']);
});
