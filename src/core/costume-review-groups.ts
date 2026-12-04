import type { CostumeReviewInput, CostumeReviewTarget } from './costume-runs.ts';

export type CostumeReviewGroup = {
  id: string;
  label: string;
  targets: CostumeReviewTarget[];
};

/** 같은 앞면·뒷면의 세부 검수 목표를 한 번의 사용자 판단으로 묶습니다. */
export function groupCostumeReviewTargets(targets: CostumeReviewTarget[]): CostumeReviewGroup[] {
  const groups: CostumeReviewGroup[] = [];
  for (const target of targets) {
    const panel = /^panel:(\d+):(structure|detail|provenance|absence)$/.exec(target.id);
    const groupId = panel ? `panel:${panel[1]}` : target.id;
    const existing = groups.find((group) => group.id === groupId);
    if (existing) {
      existing.targets.push(target);
      continue;
    }
    const label = panel
      ? (target.target.split(':')[0] ?? target.target)
      : target.id === 'layout'
        ? '시트 전체 배치'
        : target.target;
    groups.push({ id: groupId, label, targets: [target] });
  }
  return groups;
}

/** 사용자가 한 묶음의 입력과 결과를 모두 확인했다고 표시한 경우에만 일치로 채웁니다. */
export function markCostumeGroupMatch(
  review: CostumeReviewInput,
  group: CostumeReviewGroup,
): CostumeReviewInput {
  const ids = new Set(group.targets.map((target) => target.id));
  return {
    ...review,
    items: [
      ...review.items.filter((item) => !ids.has(item.id)),
      ...group.targets.map((target) => ({
        ...target,
        input: 'present' as const,
        verdict: 'match' as const,
        region: group.label,
        observation: '보낸 입력과 원본·결과를 직접 비교해 이 묶음의 기준이 모두 일치함을 확인함.',
      })),
    ],
  };
}

/** 빠른 검수에서 확인한 차이 한 건을 세부 목표에 연결합니다. */
export function recordCostumeGroupIssue(
  review: CostumeReviewInput,
  target: CostumeReviewTarget,
  region: string,
  observation: string,
  input: 'present' | 'missing',
  verdict: 'mismatch' | 'unverifiable',
): CostumeReviewInput {
  return {
    ...review,
    items: [
      ...review.items.filter((item) => item.id !== target.id),
      { ...target, input, verdict, region, observation },
    ],
  };
}
