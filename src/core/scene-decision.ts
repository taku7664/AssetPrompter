import { z } from 'zod';
import type { SceneRun } from './scene-runs.ts';
import type { SavedSceneReview } from './scene-review.ts';

export const sceneDecisionSchema = z
  .object({
    reviewRevision: z.number().int().positive(),
    status: z.enum(['accepted', 'rejected', 'preview']),
    reason: z.string().trim().min(1).max(5000),
  })
  .strict();

export type SceneDecisionInput = z.infer<typeof sceneDecisionSchema>;
export type SceneDecision = SceneDecisionInput & {
  revision: number;
  candidateFileId: string;
  recordedAt: string;
};

/** 제출 당시 입력과 모든 검수 목표가 일치하는지 확인합니다. 실제 이미지 판단은 검수자의 기록에 의존합니다. */
export function sceneAcceptanceIssues(run: SceneRun, review: SavedSceneReview): string[] {
  const issues: string[] = [];
  if (!run.submission || run.outcome?.status !== 'images') {
    return ['실제 제출과 결과 이미지를 먼저 기록하세요.'];
  }
  if (run.submission.promptSha256 !== run.promptSha256 || run.submission.prompt !== run.prompt)
    issues.push('실제 제출문이 앱에서 준비한 요청문과 다릅니다.');
  if (
    run.submission.fileIds.length !== run.images.length ||
    run.submission.fileIds.some((fileId, index) => fileId !== run.images[index].fileId)
  )
    issues.push('실제 첨부 순서가 앱에서 준비한 순서와 다릅니다.');
  if (!run.outcome.fileIds.includes(review.candidateFileId))
    issues.push('검수한 후보가 이 제출의 결과 이미지가 아닙니다.');
  const targets = run.reviewTargets ?? [];
  if (!targets.length) issues.push('제출 당시 고정된 검수 목표가 없습니다.');
  for (const [index, target] of targets.entries()) {
    const item = review.items.find((entry) => entry.targetId === target.id);
    if (!item || item.input !== 'present' || item.verdict !== 'match')
      issues.push(`${index + 1}. ${target.label}: 입력과 결과를 모두 일치로 확인하세요.`);
  }
  return issues;
}
