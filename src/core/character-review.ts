import { z } from 'zod';
import { measurementSchema } from './character-measurements.ts';

const fileId = z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/);
export const characterReviewSchema = z
  .object({
    candidateFileId: fileId,
    referenceFileIds: z.array(fileId).min(1).max(500),
    items: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            requirementId: z.string().min(1).max(120).optional(),
            inputConfirmed: z.boolean().optional(),
            inputMissing: z.boolean().optional(),
            label: z.string().trim().min(1).max(6000),
            target: z.string().trim().min(1).max(20000),
            region: z.string().trim().min(1).max(1000),
            verdict: z.enum(['match', 'mismatch', 'unverifiable']),
            observation: z.string().trim().min(1).max(5000),
            measurements: z.array(measurementSchema).max(50).optional(),
          })
          .strict(),
      )
      // 제작 조건 수와 무관한 상한을 두면 제출한 목표 전체를 검수할 수 없습니다.
      .min(1),
    note: z.string().max(5000),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.items.map((i) => i.id)).size !== value.items.length)
      ctx.addIssue({ code: 'custom', message: '검수 항목 ID가 중복되었습니다.' });
    const requirementIds = value.items.flatMap((i) => (i.requirementId ? [i.requirementId] : []));
    if (new Set(requirementIds).size !== requirementIds.length)
      ctx.addIssue({ code: 'custom', message: '같은 목표에 검수 항목을 중복 연결할 수 없습니다.' });
    if (value.items.some((i) => i.inputConfirmed && i.inputMissing))
      ctx.addIssue({ code: 'custom', message: '입력에 있음과 누락을 동시에 선택할 수 없습니다.' });
  });
export type CharacterReviewInput = z.infer<typeof characterReviewSchema>;
export type CharacterReview = CharacterReviewInput & { revision: number; recordedAt: string };
