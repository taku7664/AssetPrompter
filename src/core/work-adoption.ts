import type { SceneSources } from './scene-sources.ts';

export type AdoptionKind = 'character' | 'costume' | 'guide';
/** usable은 지금 장면에 넣을 수 있는 버전, held는 채택했지만 다시 검사하면 넣을 수 없는 버전입니다. 큰 버전부터입니다. */
export type WorkAdoption = { usable: number[]; held: number[] };

/**
 * 장면 조합이 쓰는 기준 자료 목록에서 작업별 채택 버전을 뽑습니다.
 * 채택 여부를 따로 계산하지 않고 장면 화면과 같은 검사 결과를 써서, 목록의 표시와 장면에서 고를 수 있는 것이 어긋나지 않게 합니다.
 */
export function workAdoptions(
  sources: SceneSources,
  kind: AdoptionKind,
): Map<string, WorkAdoption> {
  const result = new Map<string, WorkAdoption>();
  const add = (id: string, revision: number, usable: boolean) => {
    const found = result.get(id) ?? { usable: [], held: [] };
    const list = usable ? found.usable : found.held;
    if (!list.includes(revision)) list.push(revision);
    result.set(id, found);
  };
  if (kind === 'guide') {
    for (const guide of sources.guides)
      if (guide.draft.acceptedCandidateId)
        add(guide.guideId, guide.revision, guide.reasons.length === 0);
  } else
    for (const asset of sources.assets) {
      if (asset.kind !== kind) continue;
      if (asset.selection) add(asset.assetId, asset.revision, true);
      else if (asset.accepted) add(asset.assetId, asset.revision, false);
    }
  for (const adoption of result.values()) {
    // 같은 버전에 쓸 수 있는 제출이 하나라도 있으면 쓸 수 있는 버전으로만 셉니다.
    adoption.held = adoption.held.filter((revision) => !adoption.usable.includes(revision));
    adoption.usable.sort((a, b) => b - a);
    adoption.held.sort((a, b) => b - a);
  }
  return result;
}

const versions = (list: number[]) => list.map((revision) => `v${revision}`).join(', ');

/** 작업 목록의 한 줄 표시입니다. */
export function adoptionText(adoption: WorkAdoption | undefined): string {
  if (adoption?.usable.length)
    return `채택 ${versions(adoption.usable)}${adoption.held.length ? ` · 채택했지만 지금은 쓸 수 없음 ${versions(adoption.held)}` : ''}`;
  if (adoption?.held.length) return `채택했지만 지금은 쓸 수 없음 ${versions(adoption.held)}`;
  return '채택한 버전 없음';
}

/** 버전 이력의 한 줄에 붙이는 표시입니다. 채택하지 않은 버전은 빈 문자열입니다. */
export function revisionAdoptionText(adoption: WorkAdoption | undefined, revision: number): string {
  if (adoption?.usable.includes(revision)) return '채택';
  if (adoption?.held.includes(revision)) return '채택했지만 지금은 쓸 수 없음';
  return '';
}
