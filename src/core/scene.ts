import { z } from 'zod';
import { costumeSchema } from './costume.ts';

const id = z.string().trim().min(1).max(100);
const text = z.string().trim().min(1).max(5000);
const revision = z.number().int().positive();
const changedValue = z.discriminatedUnion('state', [
  z
    .object({ state: z.literal('value'), value: z.union([text, z.number().finite(), z.boolean()]) })
    .strict(),
  z.object({ state: z.literal('absent') }).strict(),
  z
    .object({ state: z.literal('range'), min: z.number().finite(), max: z.number().finite() })
    .strict(),
]);
export const sceneChangeSchema = z.discriminatedUnion('kind', [
  z
    .object({
      id,
      selectionId: id,
      kind: z.literal('character_value'),
      fieldId: id,
      value: changedValue,
      reason: text,
    })
    .strict(),
  z
    .object({
      id,
      selectionId: id,
      kind: z.literal('costume_value'),
      constraintId: id,
      value: costumeSchema.shape.constraints.element.shape.value,
      reason: text,
    })
    .strict(),
  z
    .object({
      id,
      selectionId: id,
      kind: z.literal('exclude_component'),
      componentId: id,
      reason: text,
    })
    .strict(),
]);
export type SceneChange = z.infer<typeof sceneChangeSchema>;
/** 선택은 저장 버전과 판정에 고정하며 파일·채택 상태를 클라이언트가 직접 지정하지 않습니다. */
export const sceneSchema = z
  .object({
    schemaVersion: z.literal(1),
    mode: z.enum(['accepted', 'original_trial']).optional(),
    originalAssets: z
      .array(
        z
          .object({
            id,
            kind: z.enum(['character', 'costume']),
            subjectId: id,
            assetId: id,
            revision,
            confirmedOriginals: z.boolean(),
            references: z
              .array(
                z
                  .object({
                    imageId: id,
                    role: text,
                    ignore: z.string().max(5000),
                    included: z.boolean().optional(),
                  })
                  .strict(),
              )
              .min(1)
              .max(100),
          })
          .strict(),
      )
      .max(200)
      .optional(),
    basedOn: z.object({ sceneId: id, revision }).strict().optional(),
    retryOf: id.optional(),
    editBranch: z
      .object({
        runId: id,
        candidateFileId: z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/),
        preserve: z.string().max(10000),
        confirmed: z.boolean(),
        references: z
          .array(
            z
              .object({
                fileId: z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/),
                role: z.string().max(5000),
                ignore: z.string().max(5000),
              })
              .strict(),
          )
          .max(20),
      })
      .strict()
      .optional(),
    maxCharacters: z.number().int().positive().optional(),
    id,
    name: text,
    goal: z.string().max(20000),
    changes: z.array(sceneChangeSchema).max(500).optional(),
    reviewFollowups: z
      .array(
        z
          .object({
            id,
            runId: id,
            reviewRevision: revision,
            targetId: z.string().min(1).max(1000),
            instruction: z.string().max(10000),
            included: z.boolean(),
          })
          .strict(),
      )
      .max(500)
      .optional(),
    imageOrder: z.array(id).max(200).optional(),
    referenceOrder: z.array(id).max(200).optional(),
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
