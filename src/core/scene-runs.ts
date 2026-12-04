import { z } from 'zod';
import type { Scene } from './scene.ts';
import type { SceneReviewTarget } from './scene-review.ts';
import { submissionSchema, type CharacterRun } from './character-runs.ts';

// 텍스트 가이드만 쓰는 장면은 첨부 없이 제출한 사실도 기록해야 합니다.
export const sceneSubmissionSchema = submissionSchema.extend({
  fileIds: z.array(submissionSchema.shape.fileIds.element).max(500),
});
export type SceneSubmission = z.infer<typeof sceneSubmissionSchema>;
export type SceneRun = Omit<CharacterRun, 'characterId'> & {
  sceneId: string;
  snapshot: Scene;
  sourceMap?: { text: string; source: string }[];
  reviewTargets?: SceneReviewTarget[];
  report: {
    selectionId: string;
    conditionId: string;
    status: 'included' | 'excluded' | 'repeated';
    reason: string;
  }[];
};
