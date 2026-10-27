import { sceneSchema } from '../src/core/scene.ts';
import { inspectWeightedGuide } from '../src/core/weighted-guide.ts';
import { costumeCombinationConflicts } from '../src/core/costume-conflicts.ts';
import { acceptanceIssues } from '../src/core/character-decision.ts';
import { costumeAcceptanceIssues, costumeReviewTargets } from '../src/core/costume-runs.ts';
import type { CharacterStore } from './characters.ts';
import type { CostumeStore } from './costumes.ts';
import type { WeightedGuideStore } from './weighted-guides.ts';

type Stores = { characters: CharacterStore; costumes: CostumeStore; guides: WeightedGuideStore };
type CharacterDraft = NonNullable<ReturnType<CharacterStore['load']>>['draft'];
type CostumeDraft = NonNullable<ReturnType<CostumeStore['load']>>['draft'];
export type SelectedAsset = {
  selectionId: string;
  subjectId: string;
  assetId: string;
  revision: number;
  runId: string;
  decisionRevision: number;
  fileId: string;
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
  for (const [label, ids] of [
    ['대상', scene.subjects.map((s) => s.id)],
    ['자산 선택', scene.assets.map((s) => s.id)],
    ['가이드 선택', scene.guides.map((s) => s.id)],
    ['관계', scene.relations.map((s) => s.id)],
  ] as const)
    if (new Set(ids).size !== ids.length) errors.push(`${label} ID가 중복됐습니다.`);
  if (!scene.goal.trim()) errors.push('이번 생성 목표를 적으세요.');
  const assignments = scene.assets.map(
    (p) => JSON.stringify([p.subjectId, p.kind, p.assetId, p.revision]),
  );
  if (new Set(assignments).size !== assignments.length)
    errors.push('같은 대상에 같은 자산 버전을 중복 선택했습니다.');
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
