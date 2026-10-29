import { resolveSceneSelection } from './scene-selection.ts';
import { sceneSchema } from '../src/core/scene.ts';
import { compileSceneEdit } from './scene-edit.ts';
import { compileCharacter } from '../src/core/character.ts';
import { compileCostume } from '../src/core/costume.ts';
import { weightMeaning } from '../src/core/weighted-guide.ts';
import { applySceneChanges } from './scene-changes.ts';
import type { SceneReviewTarget } from '../src/core/scene-review.ts';
import type { SceneStore } from './scenes.ts';

type Stores = Parameters<typeof resolveSceneSelection>[1] & {
  scenes?: Pick<SceneStore, 'run' | 'reviews'>;
};
export type SceneReport = {
  selectionId: string;
  conditionId: string;
  status: 'included' | 'excluded' | 'repeated';
  reason: string;
};

/** 저장소에서 검증한 기준만 최종 장면 입력으로 조립합니다. 제작 문구를 이어 붙이지 않습니다. */
export function compileScene(
  input: unknown,
  stores: Stores,
  availableFiles: ReadonlySet<string>,
  maxCharacters?: number,
) {
  const parsed = sceneSchema.parse(input);
  if (parsed.editBranch)
    return compileSceneEdit(
      parsed,
      stores.scenes?.run(parsed.editBranch.runId),
      availableFiles,
      maxCharacters,
      stores.scenes,
    );
  const selected = resolveSceneSelection(input, stores, availableFiles);
  const errors = [...selected.errors];
  const report: SceneReport[] = [];
  const reviewTargets: SceneReviewTarget[] = [];
  const images: { number: number; fileId: string; role: string; ignore: string }[] = [];
  const empty = () => ({
    ok: false,
    errors,
    prompt: '',
    images: [],
    report,
    reviewTargets: [],
    characters: 0,
    bytes: 0,
  });
  if (!selected.ok) return empty();
  const { scene, guides } = selected;
  const followups = scene.reviewFollowups ?? [];
  if (new Set(followups.map((f) => f.id)).size !== followups.length)
    errors.push('검수 후 보완 항목의 식별자가 중복됐습니다.');
  for (const followup of followups) {
    const source = stores.scenes?.run(followup.runId);
    const review = stores.scenes
      ?.reviews(followup.runId)
      .find((r) => r.revision === followup.reviewRevision);
    if (
      !source?.reviewTargets?.some((t) => t.id === followup.targetId) ||
      !review?.items.some((i) => i.targetId === followup.targetId && i.nextChange.trim())
    )
      errors.push('검수 후 보완의 원래 목표 또는 검수 버전을 찾지 못했습니다.');
    if (followup.included && !followup.instruction.trim())
      errors.push('포함할 검수 후 보완 문구를 입력하세요.');
  }
  if (errors.length) return empty();
  reviewTargets.push({ id: 'goal', label: '이번 생성 목표', target: scene.goal, required: true });
  const changed = applySceneChanges(selected.assets, scene.changes ?? []);
  errors.push(...changed.errors);
  report.push(...changed.report);
  if (errors.length) return empty();
  const assets = changed.assets;
  const subject = (id: string) => `${scene.subjects.find((s) => s.id === id)!.name} (${id})`;
  const order = scene.imageOrder ?? assets.map((a) => a.selectionId);
  if (
    order.length !== assets.length ||
    new Set(order).size !== order.length ||
    order.some((id) => !assets.some((a) => a.selectionId === id))
  ) {
    errors.push('첨부 순서에 선택한 자산을 각각 한 번씩 지정하세요.');
    return empty();
  }
  const numbers = new Map<string, number>();
  const originalNumbers = new Map<string, Record<string, number>>();
  for (const id of order) {
    const asset = assets.find((a) => a.selectionId === id)!;
    if (asset.originalReferences) {
      for (const imageId of asset.omittedOriginalReferences ?? [])
        report.push({
          selectionId: id,
          conditionId: `reference:${imageId}`,
          status: 'excluded',
          reason: '사용자가 원본 첨부에서 제외함. 저장한 근거는 유지',
        });
      const mapping: Record<string, number> = {};
      for (const ref of asset.originalReferences) {
        const role = `${subject(asset.subjectId)}의 ${asset.kind === 'character' ? '캐릭터' : '의상'} 원본: ${ref.role}`;
        const ignore = `${subject(asset.subjectId)}의 원본 역할에서 ${ref.ignore || '사용자 지정 제외 없음'}`;
        const found = images.find((i) => i.fileId === ref.fileId);
        if (found) {
          found.role += `; ${role}`;
          found.ignore += `; ${ignore}`;
          mapping[ref.imageId] = found.number;
        } else {
          const number = images.length + 1;
          images.push({ number, fileId: ref.fileId, role, ignore });
          mapping[ref.imageId] = number;
        }
      }
      originalNumbers.set(id, mapping);
      continue;
    }
    const role = `${subject(asset.subjectId)}의 ${asset.kind === 'character' ? '얼굴·머리·체형·고유 신체 특징' : '의상·소품의 형태·재질·문양·봉제선·레이어'}`;
    const excludedRole =
      asset.kind === 'character' ? '기준복·가이드 선·숫자' : '참조 인물의 얼굴·머리·체형';
    const ignore = `${subject(asset.subjectId)}의 ${asset.kind === 'character' ? '캐릭터' : '의상'} 참조 역할에서 ${excludedRole}`;
    const found = images.find((i) => i.fileId === asset.fileId);
    if (found) {
      found.role += `; ${role}`;
      found.ignore += `; ${ignore}`;
      numbers.set(id, found.number);
    } else {
      const number = images.length + 1;
      images.push({ number, fileId: asset.fileId, role, ignore });
      numbers.set(id, number);
    }
  }
  const lines = [
    ...(scene.mode === 'original_trial' ? ['[원본 시험: 기준 제작·검수 완료를 뜻하지 않음]'] : []),
    `[이번 생성 목표]\n${scene.goal}`,
    '[참조 역할]',
    ...images.map((i) => `이미지 ${i.number}: ${i.role}. 적용하지 않을 내용: ${i.ignore}.`),
  ];
  if (images.length)
    lines.push(
      '참조의 여러 패널은 같은 대상의 설명 자료입니다. 최종 장면을 여러 시점이나 디테일 시트로 만들라는 뜻이 아닙니다.',
    );
  for (const image of images)
    reviewTargets.push({
      id: JSON.stringify(['reference', image.fileId]),
      label: `이미지 ${image.number}의 역할`,
      target: `${image.role}. 적용하지 않을 내용: ${image.ignore}`,
      required: true,
    });
  for (const asset of assets) {
    lines.push(
      `[${subject(asset.subjectId)} / ${asset.kind === 'character' ? '캐릭터' : '의상'} 조건]`,
    );
    lines.push(
      ...changed.instructions.filter((c) => c.selectionId === asset.selectionId).map((c) => c.text),
    );
    for (const [index, instruction] of changed.instructions
      .filter((c) => c.selectionId === asset.selectionId)
      .entries())
      reviewTargets.push({
        id: JSON.stringify(['change', asset.selectionId, index]),
        label: `${subject(asset.subjectId)}의 작업별 변경`,
        target: instruction.text,
        required: true,
      });
    if (asset.kind === 'character') {
      const original = originalNumbers.get(asset.selectionId);
      const result = compileCharacter(
        asset.draft.character,
        availableFiles,
        undefined,
        original ? { originalNumbers: original } : { number: numbers.get(asset.selectionId)! },
      );
      errors.push(...result.errors.map((e) => `${asset.selectionId}: ${e}`));
      if (result.prompt) lines.push(result.prompt);
      for (const condition of result.conditions)
        reviewTargets.push({
          id: JSON.stringify(['character', asset.selectionId, condition.id]),
          label: `${subject(asset.subjectId)}의 캐릭터 조건`,
          target: condition.text,
          required: condition.required,
        });
      report.push(
        ...result.report.map((r) => ({
          selectionId: asset.selectionId,
          conditionId: r.id,
          status: r.status,
          reason: r.reason,
        })),
      );
    } else {
      const result = compileCostume(
        asset.draft,
        availableFiles,
        undefined,
        'scene',
        asset.originalReferences
          ? new Set(asset.originalReferences.map((r) => r.imageId))
          : undefined,
      );
      errors.push(...result.errors.map((e) => `${asset.selectionId}: ${e}`));
      lines.push(...result.conditions.map((c) => c.text));
      for (const condition of result.conditions)
        reviewTargets.push({
          id: JSON.stringify(['costume', asset.selectionId, condition.id]),
          label: `${subject(asset.subjectId)}의 의상 조건`,
          target: condition.text,
          required: asset.draft.constraints.find((c) => c.id === condition.id)?.required ?? true,
        });
      report.push(
        ...result.conditions.map((c) => ({
          selectionId: asset.selectionId,
          conditionId: c.id,
          status: 'included' as const,
          reason: '의상 보완 조건·미확정 제한',
        })),
        ...result.excluded.map((c) => ({
          selectionId: asset.selectionId,
          conditionId: c.id,
          status: 'excluded' as const,
          reason: c.reason,
        })),
      );
    }
    report.push({
      selectionId: asset.selectionId,
      conditionId: 'production',
      status: 'excluded',
      reason: '제작 시점·기준복·패널 제작 지시 제외',
    });
  }
  if (guides.length) lines.push(weightMeaning);
  const labels = { pose_composition: '포즈·구도', style: '스타일', expression: '표정' };
  for (const { selection, draft } of guides) {
    const target = selection.sceneWide ? '장면 전체' : selection.subjectIds.map(subject).join(', ');
    lines.push(
      `[${labels[draft.kind]} / 이번 적용 대상: ${target}]`,
      `원문에 적힌 대상: ${draft.target}`,
      draft.text,
    );
    if (draft.supplement.trim()) lines.push(`[관계·범위 보완]\n${draft.supplement}`);
    reviewTargets.push({
      id: JSON.stringify(['guide', selection.id]),
      label: `${labels[draft.kind]} · ${target}`,
      target: `${draft.text}${draft.supplement.trim() ? `\n${draft.supplement}` : ''}`,
      required: true,
    });
    report.push({
      selectionId: selection.id,
      conditionId: 'text',
      status: 'included',
      reason: '확인한 버전의 원문·보완문 유지',
    });
    for (const ref of draft.references)
      report.push({
        selectionId: selection.id,
        conditionId: ref.id,
        status: 'excluded',
        reason: '작성 근거이며 최종 첨부로 선택하지 않음',
      });
  }
  if (scene.relations.length) lines.push('[대상 간 관계]');
  for (const r of scene.relations) {
    const text = `${subject(r.subjectId)}${r.subjectPart ? `의 ${r.subjectPart}` : ''} → ${subject(r.targetId)}${r.targetPart ? `의 ${r.targetPart}` : ''}: ${r.action}`;
    lines.push(text);
    reviewTargets.push({
      id: JSON.stringify(['relation', r.id]),
      label: '대상 간 관계',
      target: text,
      required: true,
    });
  }
  const activeFollowups = followups.filter((f) => f.included);
  if (activeFollowups.length) {
    lines.push('[검수 후 이번 시도에서 보완할 지시]');
    lines.push(...activeFollowups.map((f) => f.instruction));
  }
  for (const followup of followups) {
    report.push({
      selectionId: followup.id,
      conditionId: followup.targetId,
      status: followup.included ? 'included' : 'excluded',
      reason: followup.included
        ? '사용자가 선택한 검수 후 보완'
        : '검수 메모만 보관, 제출하지 않음',
    });
    if (followup.included)
      reviewTargets.push({
        id: JSON.stringify(['followup', followup.id]),
        label: '검수 후 보완 지시',
        target: followup.instruction,
        required: true,
      });
  }
  const prompt = lines.join('\n');
  const characters = [...prompt].length;
  const limit = maxCharacters ?? scene.maxCharacters;
  if (limit !== undefined) {
    if (!Number.isInteger(limit) || limit <= 0)
      errors.push('분량 기준은 양의 정수 문자 수로 지정하세요.');
    else if (characters > limit)
      errors.push('분량 기준을 초과했습니다. 필수 조건과 원문을 자르지 않았습니다.');
  }
  return {
    ok: errors.length === 0,
    errors,
    prompt,
    images,
    report,
    reviewTargets,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
