import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  guideAcceptanceIssues,
  guideDefinitionKey,
  type WeightedGuide,
} from '../../src/core/weighted-guide.ts';
import { WeightedGuideStore } from '../../server/weighted-guides.ts';

it('세 종류의 채택 이미지와 근거를 재열기 후 보존하고 파일 누락·조건 변경을 차단한다', () => {
  const directory = mkdtempSync(join(tmpdir(), 'guide-reference-'));
  let store = new WeightedGuideStore(join(directory, 'guides.sqlite'));
  try {
    for (const kind of ['pose_composition', 'expression', 'style'] as const) {
      const draft: WeightedGuide = {
        schemaVersion: 1,
        id: kind,
        name: kind,
        kind,
        text: '기준 이미지에서 확인한 특징',
        target: '인물 A',
        supplement: '',
        references: [{ id: 'source', fileId: 'original.png', region: '지정 영역' }],
      };
      draft.candidates = [
        {
          id: 'candidate',
          fileId: kind === 'style' ? 'original.png' : 'output.png',
          note: '원본의 지정 특징을 대조함',
          definitionKey: guideDefinitionKey(draft),
          ...(kind === 'style' ? { sourceReferenceId: 'source' } : {}),
        },
      ];
      draft.acceptedCandidateId = 'candidate';
      expect(store.save(draft, 0)?.revision).toBe(1);
    }
    store.close();
    store = new WeightedGuideStore(join(directory, 'guides.sqlite'));
    for (const kind of ['pose_composition', 'expression', 'style']) {
      const draft = store.load(kind, 1)!.draft;
      const acceptedFile = kind === 'style' ? 'original.png' : 'output.png';
      expect(guideAcceptanceIssues(draft, new Set([acceptedFile]))).toEqual([]);
      expect(guideAcceptanceIssues(draft, new Set())).toContain(
        '채택한 기준 이미지 파일을 찾지 못했습니다.',
      );
      draft.supplement = '새 조건';
      expect(guideAcceptanceIssues(draft, new Set([acceptedFile]))).toContain(
        '기준 이미지 제작 당시 조건과 현재 조건이 다릅니다. 다시 비교하세요.',
      );
      expect(store.load(kind, 1)!.draft.supplement).toBe('');
    }
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

