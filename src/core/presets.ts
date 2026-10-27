import { z } from 'zod';
import {
  bindingSchema,
  dictionarySchema,
  imageSchema,
  importSchema,
  noteSchema,
  tagSchema,
  type Work,
} from './model.ts';

export const presetPayloadSchema = z.object({
  tags: z.array(tagSchema).max(10000),
  images: z.array(imageSchema).max(500),
  bindings: z.array(bindingSchema).max(2000),
  notes: z.array(noteSchema).max(1000),
  imports: z.array(importSchema).max(1000),
  dictionary: z.array(dictionarySchema).max(10000),
});
export const presetSchema = z.object({
  id: z.string().min(1).max(100),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(100),
  createdAt: z.string(),
  payload: presetPayloadSchema,
});
export type Preset = z.infer<typeof presetSchema>;
export type PresetPayload = z.infer<typeof presetPayloadSchema>;

/** 한 대상의 선택 조건을 묶습니다. 선택이 비어 있으면 대상 전체를 사용합니다. */
export function capturePreset(work: Work, targetId: string, selected: string[]): PresetPayload {
  const tags = work.tags.filter(
    (tag) => tag.targetId === targetId && (!selected.length || selected.includes(tag.id)),
  );
  const groups = new Set(tags.map((tag) => tag.group));
  const bindings = work.bindings.filter(
    (item) => item.targetId === targetId && (!selected.length || groups.has(item.group)),
  );
  const notes = work.groupNotes.filter(
    (item) => item.targetId === targetId && (!selected.length || groups.has(item.group)),
  );
  const tagIds = new Set(tags.map((tag) => tag.id));
  const imports = work.imports
    .filter((item) => item.targetId === targetId && item.tagIds.some((id) => tagIds.has(id)))
    .map((item) => ({ ...item, tagIds: item.tagIds.filter((id) => tagIds.has(id)) }));
  const imageIds = new Set(
    [
      ...tags.flatMap((tag) => [tag.referenceId, tag.source.referenceId]),
      ...bindings.map((item) => item.imageId),
      ...imports.map((item) => item.imageId),
    ].filter(Boolean),
  );
  if ([...imageIds].some((id) => !work.images.some((image) => image.id === id)))
    throw new Error('저장할 조건의 참조 이미지를 찾지 못했습니다.');
  return structuredClone({
    tags,
    bindings,
    notes,
    imports,
    images: work.images.filter((image) => imageIds.has(image.id)),
    dictionary: work.dictionary.filter((entry) => tags.some((tag) => tag.text === entry.text)),
  });
}

/** 저장한 버전을 복사해 적용합니다. 원본 프리셋과 다른 대상은 바꾸지 않습니다. */
export function applyPreset(work: Work, preset: Preset, targetId: string): Work {
  if (!work.targets.some((target) => target.id === targetId))
    throw new Error('적용 대상을 찾지 못했습니다.');
  const payload = structuredClone(presetSchema.parse(preset).payload);
  const imageMap = new Map(payload.images.map((image) => [image.id, crypto.randomUUID()]));
  const mapImage = (id: string) => {
    if (!id) return '';
    const mapped = imageMap.get(id);
    if (!mapped) throw new Error('프리셋의 참조 이미지를 찾지 못했습니다.');
    return mapped;
  };
  const tagMap = new Map(payload.tags.map((tag) => [tag.id, crypto.randomUUID()]));
  const tags = payload.tags.map((tag) => ({
    ...tag,
    id: tagMap.get(tag.id)!,
    targetId,
    referenceId: mapImage(tag.referenceId),
    source: { ...tag.source, referenceId: mapImage(tag.source.referenceId) },
  }));
  const notes = payload.notes.map((note) => ({ ...note, id: crypto.randomUUID(), targetId }));
  const bindings = payload.bindings.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    targetId,
    imageId: mapImage(item.imageId),
  }));
  const imports = payload.imports.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    targetId,
    imageId: mapImage(item.imageId),
    tagIds: item.tagIds.flatMap((id) => tagMap.get(id) ?? []),
  }));
  return {
    ...work,
    tags: [...work.tags, ...tags],
    images: [
      ...work.images,
      ...payload.images.map((image) => ({ ...image, id: mapImage(image.id) })),
    ],
    bindings: [...work.bindings, ...bindings],
    groupNotes: [...work.groupNotes, ...notes],
    imports: [...work.imports, ...imports],
    dictionary: [
      ...work.dictionary,
      ...payload.dictionary.filter(
        (entry) => !work.dictionary.some((item) => item.text === entry.text),
      ),
    ],
    presetUses: [
      ...work.presetUses,
      {
        id: crypto.randomUUID(),
        presetId: preset.id,
        version: preset.version,
        name: preset.name,
        targetId,
        tagIds: tags.map((tag) => tag.id),
        noteIds: notes.map((note) => note.id),
        bindingIds: bindings.map((item) => item.id),
      },
    ],
  };
}
