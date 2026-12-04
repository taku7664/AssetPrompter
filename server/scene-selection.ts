import { sceneSchema } from '../src/core/scene.ts';
import { guideAcceptanceIssues, inspectWeightedGuide } from '../src/core/weighted-guide.ts';
import { costumeCombinationConflicts } from '../src/core/costume-conflicts.ts';
import { acceptanceIssues } from '../src/core/character-decision.ts';
import { costumeAcceptanceIssues, costumeReviewTargets } from '../src/core/costume-runs.ts';
import type { CharacterStore } from './characters.ts';
import type { CostumeStore } from './costumes.ts';
import type { WeightedGuideStore } from './weighted-guides.ts';
import type { SceneStore } from './scenes.ts';

type Stores = {
  characters: CharacterStore;
  costumes: CostumeStore;
  guides: WeightedGuideStore;
  scenes?: Pick<SceneStore, 'list' | 'runs'>;
};
type CharacterDraft = NonNullable<ReturnType<CharacterStore['load']>>['draft'];
type CostumeDraft = NonNullable<ReturnType<CostumeStore['load']>>['draft'];
export type SelectedAsset = {
  selectionId: string;
  subjectId: string;
  assetId: string;
  revision: number;
  runId?: string;
  decisionRevision?: number;
  fileId: string;
  originalReferences?: { imageId: string; fileId: string; role: string; ignore: string }[];
  omittedOriginalReferences?: string[];
} & ({ kind: 'character'; draft: CharacterDraft } | { kind: 'costume'; draft: CostumeDraft });

/** 실제 저장소의 버전·검수·판정을 대조합니다. 오류가 있으면 제출용 선택을 반환하지 않습니다. */
export function resolveSceneSelection(
  input: unknown,
  stores: Stores,
  availableFiles: ReadonlySet<string>,
) {
  const scene = sceneSchema.parse(input);
  const errors: string[] = [];
  const assets: SelectedAsset[] = [];
  const guides: {
    selection: (typeof scene.guides)[number];
    draft: NonNullable<ReturnType<WeightedGuideStore['load']>>['draft'];
  }[] = [];
  const subjects = new Set(scene.subjects.map((s) => s.id));
  const originals = scene.originalAssets ?? [];
  if (scene.mode === 'original_trial') {
    if (scene.assets.length)
      errors.push('원본 시험에서는 채택 기준 선택을 함께 사용할 수 없습니다.');
    if (!originals.length) errors.push('시험할 원본 자산을 선택하세요.');
  } else if (originals.length) errors.push('원본 자산은 원본 시험 모드에서만 제출할 수 있습니다.');
  for (const [label, ids] of [
    ['대상', scene.subjects.map((s) => s.id)],
    ['자산 선택', [...scene.assets, ...originals].map((s) => s.id)],
    ['가이드 선택', scene.guides.map((s) => s.id)],
    ['관계', scene.relations.map((s) => s.id)],
  ] as const)
    if (new Set(ids).size !== ids.length) errors.push(`${label} ID가 중복됐습니다.`);
  if (!scene.goal.trim()) errors.push('이번 생성 목표를 적으세요.');
  const assignments = [...scene.assets, ...originals].map((p) =>
    JSON.stringify([p.subjectId, p.kind, p.assetId, p.revision]),
  );
  if (new Set(assignments).size !== assignments.length)
    errors.push('같은 대상에 같은 자산 버전을 중복 선택했습니다.');
  const generatedFiles = new Set<string>();
  if (originals.length && !stores.scenes)
    errors.push('원본 시험에 필요한 장면 결과 저장소를 확인하지 못했습니다.');
  if (originals.length)
    for (const owner of [stores.characters, stores.costumes])
      for (const item of owner.list())
        for (const run of owner.runs(String(item.id)))
          if (run.outcome?.status === 'images')
            for (const file of run.outcome.fileIds) generatedFiles.add(file);
  if (originals.length && stores.scenes)
    for (const item of stores.scenes.list())
      for (const run of stores.scenes.runs(String(item.id)))
        if (run.outcome?.status === 'images')
          for (const file of run.outcome.fileIds) generatedFiles.add(file);
  for (const pick of originals) {
    if (!subjects.has(pick.subjectId)) errors.push(`${pick.id}: 적용 대상을 찾지 못했습니다.`);
    if (!pick.confirmedOriginals)
      errors.push(`${pick.id}: 첨부가 원본이며 적용 범위를 확인했는지 표시하세요.`);
    const character =
      pick.kind === 'character'
        ? stores.characters.load(pick.assetId, pick.revision)?.draft
        : undefined;
    const costume =
      pick.kind === 'costume'
        ? stores.costumes.load(pick.assetId, pick.revision)?.draft
        : undefined;
    if (!character && !costume) {
      errors.push(`${pick.id}: 원본 자산 버전을 찾지 못했습니다.`);
      continue;
    }
    const registered = character?.character.images ?? costume!.references;
    if (
      new Set(pick.references.map((r) => r.imageId)).size !== pick.references.length ||
      pick.references.length !== registered.length ||
      pick.references.some((r) => !registered.some((i) => i.id === r.imageId))
    ) {
      errors.push(`${pick.id}: 저장 버전의 원본 참조를 각각 한 번씩 확인하세요.`);
      continue;
    }
    const originalReferences = pick.references
      .filter((ref) => ref.included !== false)
      .map((ref) => ({
        ...ref,
        fileId: registered.find((r) => r.id === ref.imageId)!.fileId,
      }));
    if (!originalReferences.length) {
      errors.push(`${pick.id}: 제출할 원본 이미지를 하나 이상 선택하세요.`);
      continue;
    }
    for (const ref of originalReferences) {
      if (!availableFiles.has(ref.fileId)) errors.push(`${pick.id}: 원본 파일을 찾지 못했습니다.`);
      if (generatedFiles.has(ref.fileId))
        errors.push(`${pick.id}: 앱에 생성 결과로 기록된 파일을 원본으로 사용할 수 없습니다.`);
    }
    const common = {
      selectionId: pick.id,
      subjectId: pick.subjectId,
      assetId: pick.assetId,
      revision: pick.revision,
      fileId: originalReferences[0].fileId,
      originalReferences,
      omittedOriginalReferences: pick.references
        .filter((r) => r.included === false)
        .map((r) => r.imageId),
    };
    if (character) assets.push({ ...common, kind: 'character', draft: character });
    else assets.push({ ...common, kind: 'costume', draft: costume! });
  }
  for (const pick of scene.assets) {
    if (!subjects.has(pick.subjectId)) errors.push(`${pick.id}: 적용 대상을 찾지 못했습니다.`);
    const store = pick.kind === 'character' ? stores.characters : stores.costumes;
    const run = store.runs(pick.assetId).find((r) => r.id === pick.runId);
    const decision = store.decisions(pick.runId)[0];
    const review = store.reviews(pick.runId)[0];
    if (!run || run.revision !== pick.revision) {
      errors.push(`${pick.id}: 자산·버전과 생성 기록이 일치하지 않습니다.`);
      continue;
    }
    if (
      !decision ||
      decision.status !== 'accepted' ||
      decision.revision !== pick.decisionRevision
    ) {
      errors.push(`${pick.id}: 현재 채택 판정과 선택한 판정이 일치하지 않습니다.`);
      continue;
    }
    if (
      !review ||
      decision.reviewRevision !== review.revision ||
      decision.candidateFileId !== review.candidateFileId
    ) {
      errors.push(`${pick.id}: 채택 후 검수가 바뀌었습니다. 최신 검수와 판정을 확인하세요.`);
      continue;
    }
    if (
      run.outcome?.status !== 'images' ||
      !run.outcome.fileIds.includes(decision.candidateFileId) ||
      !availableFiles.has(decision.candidateFileId)
    ) {
      errors.push(`${pick.id}: 해당 생성의 채택 결과 파일을 찾지 못했습니다.`);
      continue;
    }
    const common = {
      selectionId: pick.id,
      subjectId: pick.subjectId,
      assetId: pick.assetId,
      revision: pick.revision,
      runId: pick.runId,
      decisionRevision: pick.decisionRevision,
      fileId: decision.candidateFileId,
    };
    if (pick.kind === 'character') {
      const saved = stores.characters.load(pick.assetId, pick.revision);
      const checked = stores.characters.reviews(pick.runId)[0];
      if (!saved || !checked || acceptanceIssues(saved.draft, checked).length)
        errors.push(`${pick.id}: 캐릭터 채택 조건을 충족하지 못합니다.`);
      else assets.push({ ...common, kind: 'character', draft: saved.draft });
    } else {
      const saved = stores.costumes.load(pick.assetId, pick.revision);
      const checked = stores.costumes.reviews(pick.runId)[0];
      if (
        !saved ||
        !checked ||
        costumeAcceptanceIssues(costumeReviewTargets(saved.draft), checked).length
      )
        errors.push(`${pick.id}: 의상 채택 조건을 충족하지 못합니다.`);
      else assets.push({ ...common, kind: 'costume', draft: saved.draft });
    }
  }
  for (const subject of scene.subjects) {
    const selected = assets.filter((a) => a.subjectId === subject.id);
    if (selected.filter((a) => a.kind === 'character').length > 1)
      errors.push(`${subject.name}: 캐릭터 기준이 둘 이상입니다. 사용할 기준을 선택하세요.`);
    const costumes = selected.filter((a) => a.kind === 'costume');
    for (const conflict of costumeCombinationConflicts(costumes))
      errors.push(`${subject.name}: 함께 쓰지 않는 의상입니다. ${conflict.reason}`);
  }
  for (const pick of scene.guides) {
    const saved = stores.guides.load(pick.guideId, pick.revision);
    if (!saved) {
      errors.push(`${pick.id}: 가이드 버전을 찾지 못했습니다.`);
      continue;
    }
    if (!pick.reviewed) errors.push(`${pick.id}: 선택한 가이드 버전의 내용을 확인하세요.`);
    if (
      (pick.sceneWide && pick.subjectIds.length > 0) ||
      (!pick.sceneWide && !pick.subjectIds.length)
    )
      errors.push(`${pick.id}: 장면 전체 또는 적용할 대상을 명시하세요.`);
    if (
      new Set(pick.subjectIds).size !== pick.subjectIds.length ||
      pick.subjectIds.some((id) => !subjects.has(id))
    )
      errors.push(`${pick.id}: 가이드 적용 대상이 중복되거나 없습니다.`);
    const checked = inspectWeightedGuide(saved.draft, availableFiles);
    errors.push(...checked.errors.map((e) => `${pick.id}: ${e}`));
    errors.push(
      ...guideAcceptanceIssues(saved.draft, availableFiles).map((e) => `${pick.id}: ${e}`),
    );
    guides.push({ selection: pick, draft: saved.draft });
  }
  for (const relation of scene.relations) {
    if (!subjects.has(relation.subjectId) || !subjects.has(relation.targetId))
      errors.push(`${relation.id}: 관계의 주체 또는 대상을 찾지 못했습니다.`);
  }
  return {
    ok: errors.length === 0,
    errors,
    scene,
    assets: errors.length ? [] : assets,
    guides: errors.length ? [] : guides,
  };
}
