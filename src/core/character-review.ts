import { z } from 'zod';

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
            label: z.string().trim().min(1).max(300),
            target: z.string().trim().min(1).max(5000),
            region: z.string().trim().min(1).max(1000),
            verdict: z.enum(['match', 'mismatch', 'unverifiable']),
            observation: z.string().trim().min(1).max(5000),
          })
          .strict(),
      )
      .min(1)
      .max(200),
    note: z.string().max(5000),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.items.map((i) => i.id)).size !== value.items.length)
      ctx.addIssue({ code: 'custom', message: '검수 항목 ID가 중복되었습니다.' });
  });
export type CharacterReviewInput = z.infer<typeof characterReviewSchema>;
export type CharacterReview = CharacterReviewInput & { revision: number; recordedAt: string };
