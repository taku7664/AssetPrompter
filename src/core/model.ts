import { z } from 'zod';
import { GROUPS, type GroupId } from './groups.ts';

export const groupSchema = z.enum(GROUPS.map((group) => group.id) as [GroupId, ...GroupId[]]);
const id = z.string().min(1).max(100);
const shortText = z.string().max(1000);
export const tagSchema = z.object({
  id,
  targetId: id,
  text: z.string().trim().min(1).max(300),
  ko: shortText,
  group: groupSchema,
  slot: z.string().max(100),
  enabled: z.boolean(),
  required: z.boolean(),
  multiple: z.boolean(),
  notes: z.string().max(5000),
  source: z.object({
    kind: z.enum(['manual', 'external']),
    raw: z.string().max(20000),
    referenceId: z.string().max(100),
  }),
  details: z.object({
    count: z.number().int().nonnegative().nullable(),
    side: z.enum(['unknown', 'left', 'right', 'pair']),
    attachment: shortText,
    value: z.number().finite().nullable(),
    unit: z.string().max(50),
  }),
  referenceId: z.string().max(100),
});
export type Tag = z.infer<typeof tagSchema>;
export const targetSchema = z.object({
  id,
  name: z.string().trim().min(1).max(100),
  kind: z.enum(['scene', 'person']),
});
export type Target = z.infer<typeof targetSchema>;
export const dictionarySchema = z.object({
  text: z.string().trim().min(1).max(300),
  ko: shortText,
  aliases: z.array(shortText).max(50),
  group: groupSchema,
  slot: z.string().max(100),
});
export type DictionaryEntry = z.infer<typeof dictionarySchema>;
export const imageSchema = z.object({
  id,
  name: z.string().min(1).max(300),
  fileId: z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/),
  mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  width: z.number().positive(),
  height: z.number().positive(),
  kind: z.enum(['source', 'candidate', 'adopted']),
  sourceNote: z.string().max(5000),
});
export type ReferenceImage = z.infer<typeof imageSchema>;
export const bindingSchema = z.object({
  id,
  imageId: id,
  targetId: id,
  group: groupSchema,
  scope: shortText,
  ignore: shortText,
});
export type Binding = z.infer<typeof bindingSchema>;
export const noteSchema = z.object({
  id,
  targetId: id,
  group: groupSchema,
  text: z.string().max(5000),
  enabled: z.boolean(),
  required: z.boolean(),
});
export type GroupNote = z.infer<typeof noteSchema>;
export const importSchema = z.object({
  id,
  targetId: id,
  imageId: z.string().max(100),
  raw: z.string().max(100000),
  notes: z.array(shortText),
  unknowns: z.array(shortText),
  unprocessed: z.array(z.string().max(20000)),
  tagIds: z.array(id),
  createdAt: z.string(),
});
export const workSchema = z
  .object({
    schemaVersion: z.literal(1),
    id,
    name: z.string().trim().min(1).max(100),
    goal: z.string().max(5000),
    targets: z.array(targetSchema).min(1).max(100),
    tags: z.array(tagSchema).max(10000),
    dictionary: z.array(dictionarySchema).max(10000),
    images: z.array(imageSchema).max(500).default([]),
    bindings: z.array(bindingSchema).max(2000).default([]),
    groupNotes: z.array(noteSchema).max(1000).default([]),
    imports: z.array(importSchema).max(1000).default([]),
    presetUses: z
      .array(
        z.object({
          id,
          presetId: id,
          version: z.number().int().positive(),
          name: shortText,
          targetId: id,
          tagIds: z.array(id),
          noteIds: z.array(id),
          bindingIds: z.array(id),
        }),
      )
      .default([]),
  })
  .superRefine((work, ctx) => {
    const targetIds = new Set(work.targets.map((target) => target.id));
    if (
      targetIds.size !== work.targets.length ||
      new Set(work.tags.map((tag) => tag.id)).size !== work.tags.length
    ) {
      ctx.addIssue({ code: 'custom', message: '대상이나 태그 ID가 중복되었습니다.' });
    }
    if (work.tags.some((tag) => !targetIds.has(tag.targetId)))
      ctx.addIssue({ code: 'custom', message: '태그의 적용 대상을 찾지 못했습니다.' });
  });
export type Work = z.infer<typeof workSchema>;

/** 새 작업을 만듭니다. 참조 자료나 예시 태그를 자동으로 추가하지 않습니다. */
export function newWork(): Work {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '새 작업',
    goal: '',
    targets: [{ id: 'scene', name: '장면', kind: 'scene' }],
    tags: [],
    dictionary: [],
    images: [],
    bindings: [],
    groupNotes: [],
    imports: [],
    presetUses: [],
  };
}

/** 입력한 태그를 새 조건으로 만듭니다. ID는 새로 부여하고 출처는 호출자가 보완합니다. */
export function makeTag(
  text: string,
  targetId: string,
  group: GroupId = 'unc',
  entry?: DictionaryEntry,
): Tag {
  return {
    id: crypto.randomUUID(),
    targetId,
    text: text.trim(),
    ko: entry?.ko ?? '',
    group: entry?.group ?? group,
    slot: entry?.slot ?? '',
    enabled: true,
    required: false,
    multiple: false,
    notes: '',
    source: { kind: 'manual', raw: text, referenceId: '' },
    details: { count: null, side: 'unknown', attachment: '', value: null, unit: '' },
    referenceId: '',
  };
}
