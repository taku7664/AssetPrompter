import { expect, test } from 'vitest';
import { Store } from '../../server/store.ts';
import { applyPreset, capturePreset } from '../../src/core/presets.ts';
import { makeTag, newWork, workSchema } from '../../src/core/model.ts';
import { commitHistory, undo } from '../../src/core/edit.ts';

test('프리셋 적용 시 대상과 참조 ID를 함께 바꾸고 원본·다른 대상·꺼진 상태를 보존한다', () => {
  const source = newWork();
  const tag = makeTag('wings', 'scene', 'body');
  tag.enabled = false;
  tag.details.count = 2;
  tag.details.side = 'pair';
  tag.referenceId = 'image';
  tag.source.referenceId = 'image';
  source.tags = [tag];
  source.images = [
    {
      id: 'image',
      name: '날개',
      fileId: `${'a'.repeat(64)}.png`,
      width: 10,
      height: 10,
      mime: 'image/png',
      kind: 'source',
      sourceNote: '원본',
    },
  ];
  source.bindings = [
    {
      id: 'binding',
      imageId: 'image',
      targetId: 'scene',
      group: 'body',
      scope: '등의 날개 한 쌍',
      ignore: '배경',
    },
  ];
  source.groupNotes = [
    {
      id: 'note',
      targetId: 'scene',
      group: 'body',
      text: '등에 부착',
      enabled: true,
      required: true,
    },
  ];
  const before = structuredClone(source);
  const payload = capturePreset(source, 'scene', [tag.id]);
  const destination = newWork();
  destination.targets.push({ id: 'b', name: '인물 B', kind: 'person' });
  destination.tags = [makeTag('forest', 'scene', 'bg')];
  const preset = { id: 'preset', version: 1, name: '날개', createdAt: 'now', payload };
  const applied = applyPreset(destination, preset, 'b');
  const copied = applied.tags[1];
  expect(copied.targetId).toBe('b');
  expect(copied.enabled).toBe(false);
  expect(copied.details).toEqual(tag.details);
  expect(copied.referenceId).toBe(applied.images[0].id);
  expect(copied.source.referenceId).toBe(applied.bindings[0].imageId);
  expect(copied.id).not.toBe(tag.id);
  expect(applied.tags[0]).toEqual(destination.tags[0]);
  expect(applied.presetUses[0].version).toBe(1);
  expect(workSchema.safeParse(applied).success).toBe(true);
  expect(source).toEqual(before);
  const history = commitHistory({ past: [], present: destination, future: [] }, applied);
  expect(undo(history).present).toEqual(destination);
});

test('새 버전 저장은 이전 버전과 기존 적용본을 바꾸지 않고 오래된 저장 요청을 거절한다', () => {
  const store = new Store(':memory:');
  try {
    const work = newWork();
    work.tags = [makeTag('black_hair', 'scene', 'hair')];
    const first = store.savePreset('p', 0, '캐릭터', capturePreset(work, 'scene', []))!;
    const applied = applyPreset(newWork(), first, 'scene');
    work.tags[0].text = 'blue_hair';
    expect(store.savePreset('p', 1, '캐릭터', capturePreset(work, 'scene', []))?.version).toBe(2);
    expect(store.savePreset('p', 1, '오래된 창', capturePreset(work, 'scene', []))).toBeNull();
    expect(store.getPreset('p', 1)?.payload.tags[0].text).toBe('black_hair');
    expect(applied.tags[0].text).toBe('black_hair');
    expect(store.listPresets()).toHaveLength(2);
  } finally {
    store.close();
  }
});
