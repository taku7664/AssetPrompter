import type { Scene } from '../src/core/scene.ts';
import type { SceneAssetSource, SceneSources } from '../src/core/scene-sources.ts';
import { guideAcceptanceIssues, inspectWeightedGuide } from '../src/core/weighted-guide.ts';
import { resolveSceneSelection } from './scene-selection.ts';

/** 과거 버전과 미채택 자료도 보여 주되 실제 조합 검사에 통과한 자료만 선택할 수 있게 합니다. */
export function sceneSources(
  stores: Parameters<typeof resolveSceneSelection>[1],
  fileExists: (id: string) => boolean,
): SceneSources {
  const result: SceneSources = { assets: [], guides: [] };
  for (const kind of ['character', 'costume'] as const) {
    const owner = kind === 'character' ? stores.characters : stores.costumes;
    for (const item of owner.list()) {
      const assetId = String(item.id);
      const runs = owner.runs(assetId);
      for (const version of owner.versions(assetId)) {
        const revision = Number(version.revision);
        const character = kind === 'character' ? stores.characters.load(assetId, revision) : null;
        const costume = kind === 'costume' ? stores.costumes.load(assetId, revision) : null;
        const content = character
          ? { kind: 'character' as const, draft: character.draft }
          : costume
            ? { kind: 'costume' as const, draft: costume.draft }
            : null;
        if (!content) continue;
        const versionRuns = runs.filter((run) => run.revision === revision);
        for (const run of versionRuns.length ? versionRuns : [null]) {
          const row: SceneAssetSource = {
            ...content,
            assetId,
            revision,
            name: String(version.name),
            runId: run?.id ?? null,
            selection: null,
            fileId: null,
            reasons: [],
          };
          result.assets.push(row);
          if (!run) {
            row.reasons.push('이 버전에는 생성 기록이 없습니다.');
            continue;
          }
          const decision = owner.decisions(run.id)[0];
          if (!decision || decision.status !== 'accepted') {
            row.reasons.push(
              decision
                ? '현재 판정은 채택이 아닙니다. 검수와 판정 이력을 확인하세요.'
                : '채택 판정이 없습니다. 결과를 검수한 뒤 판정하세요.',
            );
            continue;
          }
          row.accepted = true;
          const selection = {
            kind,
            assetId,
            revision,
            runId: run.id,
            decisionRevision: decision.revision,
          };
          const scene: Scene = {
            schemaVersion: 1,
            id: 'catalog',
            name: '선택 가능 여부 검사',
            goal: '자료 확인',
            subjects: [{ id: 'subject', name: '대상' }],
            assets: [{ ...selection, id: 'asset', subjectId: 'subject' }],
            guides: [],
            relations: [],
          };
          const checked = resolveSceneSelection(
            scene,
            stores,
            new Set(fileExists(decision.candidateFileId) ? [decision.candidateFileId] : []),
          );
          row.reasons = checked.errors;
          if (checked.ok) {
            row.selection = selection;
            row.fileId = decision.candidateFileId;
          }
        }
      }
    }
  }
  for (const item of stores.guides.list()) {
    const guideId = String(item.id);
    for (const version of stores.guides.versions(guideId)) {
      const revision = Number(version.revision);
      const saved = stores.guides.load(guideId, revision);
      if (!saved) continue;
      const files = new Set(
        [
          ...saved.draft.references.map((ref) => ref.fileId),
          ...(saved.draft.candidates ?? []).map((candidate) => candidate.fileId),
        ].filter(fileExists),
      );
      result.guides.push({
        guideId,
        revision,
        draft: saved.draft,
        reasons: [
          ...inspectWeightedGuide(saved.draft, files).errors,
          ...guideAcceptanceIssues(saved.draft, files),
        ],
      });
    }
  }
  return result;
}
