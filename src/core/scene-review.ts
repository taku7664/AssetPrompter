import { z } from 'zod';

export type SceneReviewTarget = {
  id: string;
  label: string;
  target: string;
  required: boolean;
};
const fileId = z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/);
const supportingEvidenceSchema = z
  .object({
    runId: z.string().uuid(),
    candidateFileId: fileId,
    continuityNote: z.string().trim().min(1).max(5000),
  })
  .strict();
export type SceneSupportingCandidate = {
  runId: string;
  candidateFileId: string;
  parentCandidateFileId: string;
  sceneName: string;
  preparedAt: string;
};
export const sceneReviewSchema = z
  .object({
    candidateFileId: fileId,
    referenceFileIds: z.array(fileId).max(500),
    comparisonFrames: z
      .array(
        z
          .object({
            fileId,
            top: z.number().min(0).max(99),
            bottom: z.number().min(1).max(100),
          })
          .strict()
          .refine(
            (frame) => frame.bottom - frame.top >= 10,
            '비교 범위는 이미지 높이의 10% 이상이어야 합니다.',
          ),
      )
      .max(501)
      .optional(),
    items: z
      .array(
        z
          .object({
            targetId: z.string().min(1).max(1000),
            input: z.enum(['present', 'missing', 'unknown']),
            verdict: z.enum(['unreviewed', 'match', 'mismatch', 'unverifiable']),
            region: z.string().max(5000),
            observation: z.string().max(10000),
            nextChange: z.string().max(10000),
            supportingEvidence: z.array(supportingEvidenceSchema).max(20).optional(),
          })
          .strict(),
      )
      .max(10000),
    note: z.string().max(10000),
  })
  .strict();
export type SceneReview = z.infer<typeof sceneReviewSchema>;
export type SavedSceneReview = SceneReview & { revision: number; recordedAt: string };

/** 실제 제출 누락과 결과 불일치를 구분하며 누락된 검수 항목은 미검수로 남깁니다. */
export function sceneReviewSummary(targets: SceneReviewTarget[], review: SceneReview) {
  return targets.map((target) => {
    const item = review.items.find((entry) => entry.targetId === target.id);
    const status = !item
      ? 'pending'
      : item.input === 'missing'
        ? 'input_missing'
        : item.input === 'unknown'
          ? 'input_unknown'
          : item.verdict === 'mismatch'
            ? 'generation_mismatch'
            : item.verdict === 'unverifiable'
              ? 'deferred'
              : item.verdict === 'match'
                ? 'match'
                : 'pending';
    return { ...target, status, nextChange: item?.nextChange ?? '' };
  });
}
