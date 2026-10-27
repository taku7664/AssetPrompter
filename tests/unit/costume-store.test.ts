import { expect, it } from 'vitest';
import { CostumeStore } from '../../server/costumes.ts';
import { compileCostume, type Costume } from '../../src/core/costume.ts';

it('빈 초안을 저장하되 제출은 막고 이전 버전과 저장 충돌을 보존한다', () => {
  const store = new CostumeStore(':memory:');
  const draft: Costume = {
    schemaVersion: 1,
    id: 'case',
    name: '미완성 의상',
    references: [],
    components: [],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: Array.from({ length: 6 }, (_, index) => ({
      title: `패널 ${index + 1}`,
      componentIds: [],
      unknownIds: [],
    })),
  };
  try {
    expect(store.save(draft, 0)?.revision).toBe(1);
    expect(compileCostume(draft, new Set()).ok).toBe(false);
    draft.name = '수정한 의상';
    expect(store.save(draft, 1)?.revision).toBe(2);
    expect(store.save({ ...draft, name: '오래된 창' }, 1)).toBeNull();
    expect(store.load('case')?.draft.name).toBe('수정한 의상');
    expect(store.load('case', 1)?.draft.name).toBe('미완성 의상');
    expect(store.load('case', 1)?.latestRevision).toBe(2);
    expect(store.versions('case').map((v) => v.revision)).toEqual([2, 1]);
    expect(store.list()).toHaveLength(1);
    expect(() => store.save(draft, -1)).toThrow();
  } finally {
    store.close();
  }
});
