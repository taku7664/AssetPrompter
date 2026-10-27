import { z } from 'zod';
import type { CharacterProduction } from './character-production.ts';
import type { CharacterReview } from './character-review.ts';
import { characterReviewTargets, reviewCoverage } from './character-review-targets.ts';

export const decisionSchema = z
  .object({
    reviewRevision: z.number().int().positive(),
    status: z.enum(['accepted', 'rejected', 'preview']),
    reason: z.string().trim().min(1).max(5000),
  })
  .strict();
export type DecisionInput = z.infer<typeof decisionSchema>;
export type CharacterDecision = DecisionInput & {
  revision: number;
  candidateFileId: string;
  recordedAt: string;
};

/** 저장한 검수 전체를 확인합니다. 통과 여부는 사용자의 관찰 기록에 의존합니다. */
export function acceptanceIssues(draft: CharacterProduction, review: CharacterReview): string[] {
  const issues = reviewCoverage(characterReviewTargets(draft), review)
    .filter((t) => t.state !== '일치')
    .map((t) => `${t.label}: ${t.state}`);
  if (review.items.some((i) => i.verdict !== 'match'))
    issues.push('불일치 또는 확인 불가 항목이 남아 있습니다.');
  if (draft.garmentProfile)
    issues.push('선택한 기준복 규칙은 미리보기용입니다. 기준 자료로 채택할 수 없습니다.');
  return issues;
}
