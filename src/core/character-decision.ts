import { z } from 'zod';
import type { CharacterProduction } from './character-production.ts';
import type { CharacterReview } from './character-review.ts';
import { characterReviewTargets, reviewCoverage } from './character-review-targets.ts';
import { baselineIssues, baselineValue } from './character-baseline.ts';
import { BODY_REFERENCE_GARMENT } from './character-garment.ts';
import { measure } from './character-measurements.ts';
import { VIEW_LABELS } from './character.ts';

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
  issues.push(...baselineIssues(draft.character, true));
  if (
    draft.garmentProfile !== BODY_REFERENCE_GARMENT.id ||
    draft.garment !== BODY_REFERENCE_GARMENT.text
  )
    issues.push('현재 체형 기준복 규칙을 적용하지 않은 자료는 기준으로 채택할 수 없습니다.');
  for (const field of draft.character.fields) {
    if (
      !field.included ||
      !draft.character.sections.includes(field.section) ||
      !field.measurementRule
    )
      continue;
    if (field.naturalCompletion && baselineValue(field, draft.character).state === 'unknown')
      continue;
    const rule = field.measurementRule;
    const value = baselineValue(field, draft.character);
    const bounds =
      value.state === 'range'
        ? [value.min, value.max]
        : value.state === 'value' && typeof value.value === 'number'
          ? [value.value, value.value]
          : null;
    if (!bounds) {
      issues.push(`${field.label}: 수치 검수 목표가 없습니다.`);
      continue;
    }
    const item = review.items.find((i) => i.requirementId === `field:${field.id}`);
    const numbers: number[] = [];
    for (const view of rule.views) {
      const measurements =
        item?.measurements?.filter(
          (m) =>
            m.fileId === review.candidateFileId &&
            // 이전 저장본의 '측면' 기준은 좌측면이나 우측면에서 잰 값으로 확인합니다.
            (m.view === view || (view === 'side' && (m.view === 'left' || m.view === 'right'))) &&
            m.mode === rule.mode,
        ) ?? [];
      if (measurements.length !== 1) {
        issues.push(`${field.label}: ${VIEW_LABELS[view]} 후보 측정값을 하나 기록하세요.`);
        continue;
      }
      const n = measure(measurements[0]);
      if (n === null || n < bounds[0] - rule.tolerance || n > bounds[1] + rule.tolerance)
        issues.push(
          `${field.label}: ${VIEW_LABELS[view]} 측정값이 원래 목표와 허용 오차를 벗어났습니다.`,
        );
      if (n !== null) numbers.push(n);
    }
    if (numbers.length > 1 && Math.max(...numbers) - Math.min(...numbers) > rule.maxPanelSpread)
      issues.push(`${field.label}: 패널 간 편차가 허용값을 넘었습니다.`);
  }
  return issues;
}
