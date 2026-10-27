import type { Scene } from './scene.ts';
import type { CharacterProduction } from './character-production.ts';
import type { Costume } from './costume.ts';
import type { WeightedGuide } from './weighted-guide.ts';

/** 목록을 받은 뒤에도 제출 준비에서 현재 검수와 파일을 다시 확인합니다. */
export type SceneAssetSource = {
  assetId: string;
  revision: number;
  name: string;
  runId: string | null;
  selection: Omit<Scene['assets'][number], 'id' | 'subjectId'> | null;
  fileId: string | null;
  reasons: string[];
} & ({ kind: 'character'; draft: CharacterProduction } | { kind: 'costume'; draft: Costume });

export type SceneSources = {
  assets: SceneAssetSource[];
  guides: {
    guideId: string;
    revision: number;
    draft: WeightedGuide;
    reasons: string[];
  }[];
};
