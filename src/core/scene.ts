import { z } from 'zod';

const id = z.string().trim().min(1).max(100);
const text = z.string().trim().min(1).max(5000);
const revision = z.number().int().positive();
/** 선택은 저장 버전과 판정에 고정하며 파일·채택 상태를 클라이언트가 직접 지정하지 않습니다. */
export const sceneSchema = z
  .object({
    schemaVersion: z.literal(1),
    basedOn: z.object({ sceneId: id, revision }).strict().optional(),
    retryOf: id.optional(),
    maxCharacters: z.number().int().positive().optional(),
    id,
    name: text,
    goal: z.string().max(20000),
    imageOrder: z.array(id).max(200).optional(),
    subjects: z.array(z.object({ id, name: text }).strict()).max(100),
    assets: z
      .array(
        z
          .object({
            id,
            kind: z.enum(['character', 'costume']),
            subjectId: id,
            assetId: id,
            revision,
            runId: id,
            decisionRevision: revision,
          })
          .strict(),
      )
      .max(200),
    guides: z
      .array(
        z
          .object({
            id,
            guideId: id,
            revision,
            subjectIds: z.array(id).max(100),
            sceneWide: z.boolean(),
            reviewed: z.boolean(),
          })
          .strict(),
      )
      .max(200),
    relations: z
      .array(
        z
          .object({
            id,
            subjectId: id,
            targetId: id,
            action: text,
            subjectPart: z.string().max(500),
            targetPart: z.string().max(500),
          })
          .strict(),
      )
      .max(200),
  })
  .strict();
export type Scene = z.infer<typeof sceneSchema>;
