import type { Scene } from '../src/core/scene.ts';
import type { SceneRun } from '../src/core/scene-runs.ts';
import type { SceneReviewTarget } from '../src/core/scene-review.ts';
import type { ScenePromptSource, SceneReport } from './scene-compiler.ts';
import { weightMeaning } from '../src/core/weighted-guide.ts';
import type { SceneStore } from './scenes.ts';

/** 등록된 결과에서 명시적으로 분기하며 원래 목표를 검수에 보존합니다. */
export function compileSceneEdit(
  scene: Scene,
  parent: SceneRun | null | undefined,
  files: ReadonlySet<string>,
  limit?: number,
  records?: Pick<SceneStore, 'run' | 'reviews'>,
) {
  const edit = scene.editBranch!;
  const errors: string[] = [];
  const images: { number: number; fileId: string; role: string; ignore: string }[] = [];
  const report: SceneReport[] = [];
  const sourceMap: ScenePromptSource[] = [];
  const reviewTargets: SceneReviewTarget[] = [];
  if (
    !parent?.submission ||
    parent.outcome?.status !== 'images' ||
    !parent.outcome.fileIds.includes(edit.candidateFileId)
  )
    errors.push('선택한 이미지가 해당 제출의 결과인지 확인하지 못했습니다.');
  if (!edit.confirmed) errors.push('출발 이미지와 변경·유지 조건을 확인하세요.');
  if (!scene.goal.trim()) errors.push('이번에 바꿀 내용을 적으세요.');
  if (!edit.preserve.trim()) errors.push('유지할 내용을 적으세요.');
  if (
    scene.assets.length ||
    scene.originalAssets?.length ||
    scene.guides.length ||
    scene.relations.length ||
    scene.changes?.length
  )
    errors.push(
      '결과 편집에서는 변경·유지 조건과 보조 참조만 제출합니다. 다른 조합 조건을 함께 넣을 수 없습니다.',
    );
  const followups = scene.reviewFollowups ?? [];
  // 같은 ID의 목표는 검수 저장 시 구별할 수 없으므로 제출 준비 전에 차단합니다.
  if (new Set(followups.map((f) => f.id)).size !== followups.length)
    errors.push('검수 후 보완 항목의 식별자가 중복됐습니다.');
  for (const f of followups) {
    const review = records?.reviews(f.runId).find((r) => r.revision === f.reviewRevision);
    if (
      !records?.run(f.runId)?.reviewTargets?.some((t) => t.id === f.targetId) ||
      !review?.items.some((i) => i.targetId === f.targetId && i.nextChange.trim())
    )
      errors.push('보완 메모의 원래 검수를 찾지 못했습니다.');
    if (f.included && !f.instruction.trim()) errors.push('포함할 보완 문구를 적으세요.');
  }
  const refs = [
    { fileId: edit.candidateFileId, role: '사용자가 선택한 편집 출발 이미지', ignore: '없음' },
    ...edit.references,
  ];
  if (new Set(refs.map((r) => r.fileId)).size !== refs.length)
    errors.push('편집 첨부 이미지가 중복됐습니다.');
  for (const ref of refs) {
    if (!files.has(ref.fileId)) errors.push('편집에 필요한 이미지 파일을 찾지 못했습니다.');
    if (!ref.role.trim()) errors.push('보조 참조의 역할을 적으세요.');
  }
  if (errors.length)
    return {
      ok: false,
      errors,
      images,
      report,
      sourceMap,
      reviewTargets,
      prompt: '',
      characters: 0,
      bytes: 0,
    };
  images.push(...refs.map((r, index) => ({ number: index + 1, ...r })));
  const add = (text: string, source: string) => sourceMap.push({ text, source });
  add('[선택한 결과 편집 — 전체 조건 합격이나 기준 자산 채택을 뜻하지 않음]', '앱 편집 규칙');
  add('이미지 1을 출발점으로 편집하세요. 지정한 변경에 필요한 부분만 바꾸고 유지 조건을 지키세요.', '앱 편집 규칙');
  add('[이번에 바꿀 내용]', '앱 편집 규칙');
  add(scene.goal, `장면 ${scene.id}의 변경 내용`);
  add('[유지할 내용]', '앱 편집 규칙');
  add(edit.preserve, `장면 ${scene.id}의 유지 조건`);
  add('[첨부 역할]', '앱 편집 규칙');
  for (const image of images)
    add(
      `이미지 ${image.number}: ${image.role}. 적용하지 않을 내용: ${image.ignore || '별도 지정 없음'}.`,
      `편집 첨부 이미지 ${image.number} · ${image.fileId}의 역할 지정`,
    );
  add(weightMeaning, '앱 가중치 문법 안내');
  for (const followup of (scene.reviewFollowups ?? []).filter((f) => f.included))
    add(`[검수 후 보완]\n${followup.instruction}`, `장면 ${scene.id}의 검수 후 보완 ${followup.id}`);
  const prompt = sourceMap.map((entry) => entry.text).join('\n');
  reviewTargets.push(
    { id: 'edit-change', label: '이번 변경', target: scene.goal, required: true },
    ...edit.preserve
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((target, i, lines) => ({
        id: lines.length === 1 ? 'edit-preserve' : `edit-preserve-${i + 1}`,
        label: `출발 이미지의 유지 조건${lines.length === 1 ? '' : ` ${i + 1}`}`,
        target,
        required: true,
      })),
    ...(parent?.reviewTargets ?? []).map((t, i) => ({
      ...t,
      id: `origin-${i}`,
      label: `출발 작업의 검수 목표 · ${t.label}`,
    })),
  );
  for (const f of scene.reviewFollowups ?? []) {
    report.push({
      selectionId: f.id,
      conditionId: f.targetId,
      status: f.included ? 'included' : 'excluded',
      reason: f.included ? '선택한 검수 보완' : '보완 메모 보관, 미제출',
    });
    if (f.included)
      reviewTargets.push({
        id: `followup-${f.id}`,
        label: '검수 후 보완',
        target: f.instruction,
        required: true,
      });
  }
  report.push({
    selectionId: 'edit',
    conditionId: 'original-targets',
    status: 'excluded',
    reason:
      '출발 작업의 목표는 검수에 보존합니다. 이전 생성 지시를 편집 요청에 자동 반복하지 않습니다.',
  });
  const characters = [...prompt].length;
  const max = limit ?? scene.maxCharacters;
  if (max !== undefined && (!Number.isInteger(max) || max <= 0 || characters > max))
    errors.push('분량 기준을 초과했거나 기준이 잘못됐습니다. 입력을 자르지 않았습니다.');
  return {
    ok: !errors.length,
    errors,
    images,
    report,
    sourceMap,
    reviewTargets,
    prompt,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
