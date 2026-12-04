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
  /** 이 제출의 현재 판정이 채택인지입니다. 채택이어도 다시 검사해 통과하지 못하면 selection은 비어 있습니다. */
  accepted?: boolean;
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

export type SourceGroup<T> = { key: string; name: string; usable: T[]; unusable: T[] };

/**
 * 버전마다 한 줄인 목록을 작업별로 묶습니다. 묶음 안에서는 쓸 수 있는 버전과 쓸 수 없는 버전을 나누고 큰 버전부터 둡니다.
 * 묶음의 순서는 목록에 처음 나온 순서이고, 이름은 가장 큰 버전의 이름입니다.
 */
function groupSources<T>(
  rows: T[],
  read: (row: T) => { key: string; name: string; revision: number; usable: boolean },
): SourceGroup<T>[] {
  const groups = new Map<string, SourceGroup<T> & { top: number }>();
  for (const row of rows) {
    const { key, name, revision, usable } = read(row);
    const group = groups.get(key) ?? { key, name, usable: [], unusable: [], top: 0 };
    if (revision > group.top) {
      group.top = revision;
      group.name = name;
    }
    (usable ? group.usable : group.unusable).push(row);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ key, name, usable, unusable }) => {
    const newest = (a: T, b: T) => read(b).revision - read(a).revision;
    return { key, name, usable: usable.sort(newest), unusable: unusable.sort(newest) };
  });
}

export const groupSceneAssets = (assets: SceneAssetSource[]) =>
  groupSources(assets, (asset) => ({
    key: `${asset.kind}:${asset.assetId}`,
    name: asset.name,
    revision: asset.revision,
    usable: Boolean(asset.selection),
  }));

export const groupSceneGuides = (guides: SceneSources['guides']) =>
  groupSources(guides, (guide) => ({
    key: guide.guideId,
    name: guide.draft.name,
    revision: guide.revision,
    usable: guide.reasons.length === 0,
  }));
