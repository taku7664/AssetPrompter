import type { Costume } from './costume.ts';

/** 같은 착용자에게 적용할 의상 선택을 검사합니다. 다른 인물의 선택은 별도로 전달하세요. */
export function costumeCombinationConflicts(selected: { draft: Costume; revision: number }[]) {
  const conflicts: {
    assetId: string;
    componentId: string;
    incompatibleAssetId: string;
    reason: string;
  }[] = [];
  for (const { draft } of selected) {
    for (const exclusion of draft.exclusions) {
      if (
        selected.some(
          (other) =>
            other.draft.id === exclusion.incompatibleAssetId &&
            (exclusion.incompatibleRevision === undefined ||
              other.revision === exclusion.incompatibleRevision),
        )
      ) {
        conflicts.push({
          assetId: draft.id,
          componentId: exclusion.componentId,
          incompatibleAssetId: exclusion.incompatibleAssetId,
          reason: exclusion.reason,
        });
      }
    }
  }
  return conflicts;
}
