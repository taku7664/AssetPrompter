import { resolveSceneSelection } from './scene-selection.ts';
import { sceneSchema } from '../src/core/scene.ts';
import { compileSceneEdit } from './scene-edit.ts';
import { compileCharacter } from '../src/core/character.ts';
import { compileCostume } from '../src/core/costume.ts';
import { inspectWeights, supplementSection, weightMeaning } from '../src/core/weighted-guide.ts';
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
export type ScenePromptSource = { text: string; source: string };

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
  const sourceMap: ScenePromptSource[] = [];
  const reviewTargets: SceneReviewTarget[] = [];
  const images: { number: number; fileId: string; role: string; ignore: string }[] = [];
  const empty = () => ({
    ok: false,
    errors,
    prompt: '',
    images: [],
    report,
    sourceMap,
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
  // 요청문과 검수 목표에는 대상 이름만 씁니다. 내부 식별자는 생성 모델과 검수자에게 뜻이 없습니다.
  // 이름으로만 구분하므로 같은 이름의 대상이 둘이면 어느 조건이 누구 것인지 알 수 없어 막습니다.
  const subjectNames = scene.subjects.map((s) => s.name.normalize('NFKC').trim());
  const repeated = [...new Set(subjectNames.filter((name, i) => subjectNames.indexOf(name) !== i))];
  if (repeated.length) {
    errors.push(
      `대상 이름이 겹칩니다: ${repeated.join(', ')}. 요청문에서 이름으로 구분하므로 '왼쪽 병사', '오른쪽 병사'처럼 서로 다르게 적으세요.`,
    );
    return empty();
  }
  const subject = (id: string) => scene.subjects.find((s) => s.id === id)!.name;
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
  const guideNumbers = new Map<string, number>();
  for (const { selection, draft } of guides) {
    const candidate = draft.candidates?.find((c) => c.id === draft.acceptedCandidateId);
    if (!candidate) continue; // 선택 검사에서 채택 이미지의 존재를 이미 확인합니다.
    const target = selection.sceneWide ? '장면 전체' : selection.subjectIds.map(subject).join(', ');
    const roles = {
      pose_composition: [
        '자세·카메라 시점·화면 배치',
        '참조 인물의 얼굴 정체성·머리카락 형태·체형·의상',
      ],
      expression: ['눈썹·눈·볼·입·턱의 표정', '참조 인물의 얼굴 정체성·머리·장식'],
      style: ['선·채색·명암·질감의 표현 방식', '참조의 인물·사물·의상·구도'],
    }[draft.kind];
    const role = `${target}의 ${roles[0]} 기준`;
    const ignore = `${target}의 이 참조 역할에서 ${roles[1]}`;
    const found = images.find((image) => image.fileId === candidate.fileId);
    if (found) {
      found.role += `; ${role}`;
      found.ignore += `; ${ignore}`;
      guideNumbers.set(selection.id, found.number);
    } else {
      const number = images.length + 1;
      images.push({ number, fileId: candidate.fileId, role, ignore });
      guideNumbers.set(selection.id, number);
    }
  }
  if (scene.referenceOrder) {
    const selections = [
      ...assets.map((asset) => asset.selectionId),
      ...guides.map(({ selection }) => selection.id),
    ];
    const order = scene.referenceOrder;
    if (
      order.length !== selections.length ||
      new Set(order).size !== order.length ||
      order.some((id) => !selections.includes(id))
    ) {
      errors.push('참조 첨부 순서에 선택한 캐릭터·의상·가이드를 각각 한 번씩 지정하세요.');
      return empty();
    }
    const oldNumbers: number[] = [];
    for (const id of order) {
      const assetNumbers = originalNumbers.get(id);
      const values = assetNumbers
        ? Object.values(assetNumbers)
        : numbers.has(id)
          ? [numbers.get(id)!]
          : guideNumbers.has(id)
            ? [guideNumbers.get(id)!]
            : [];
      for (const number of values) if (!oldNumbers.includes(number)) oldNumbers.push(number);
    }
    if (oldNumbers.length !== images.length) {
      errors.push('참조 첨부 순서와 실제 이미지가 일치하지 않습니다.');
      return empty();
    }
    const renumber = new Map(oldNumbers.map((number, index) => [number, index + 1]));
    const reordered = oldNumbers.map((number, index) => ({
      ...images[number - 1],
      number: index + 1,
    }));
    images.splice(0, images.length, ...reordered);
    for (const [id, number] of numbers) numbers.set(id, renumber.get(number)!);
    for (const mapping of originalNumbers.values())
      for (const [imageId, number] of Object.entries(mapping))
        mapping[imageId] = renumber.get(number)!;
    for (const [id, number] of guideNumbers) guideNumbers.set(id, renumber.get(number)!);
  }
  const lines: string[] = [];
  const add = (text: string, source: string) => {
    lines.push(text);
    sourceMap.push({ text, source });
  };
  if (scene.mode === 'original_trial')
    add('[원본 시험: 기준 제작·검수 완료를 뜻하지 않음]', '앱 조합 규칙');
  add(`[이번 생성 목표]\n${scene.goal}`, `장면 ${scene.id}의 생성 목표`);
  add('[참조 역할]', '앱 조합 규칙');
  for (const image of images)
    add(
      `이미지 ${image.number}: ${image.role}. 적용하지 않을 내용: ${image.ignore}.`,
      `첨부 이미지 ${image.number} · ${image.fileId}의 역할 지정과 앱 조합 규칙`,
    );
  if (images.length)
    add(
      '참조의 여러 패널은 같은 대상의 설명 자료입니다. 최종 장면을 여러 시점이나 디테일 시트로 만들라는 뜻이 아닙니다.',
      '앱 조합 규칙',
    );
  for (const image of images)
    reviewTargets.push({
      id: JSON.stringify(['reference', image.fileId]),
      label: `이미지 ${image.number}의 역할`,
      target: `${image.role}. 적용하지 않을 내용: ${image.ignore}`,
      required: true,
    });
  for (const asset of assets) {
    const assetSource = `${asset.kind === 'character' ? '캐릭터' : '의상'} ${asset.assetId} v${asset.revision}`;
    add(
      `[${subject(asset.subjectId)} / ${asset.kind === 'character' ? '캐릭터' : '의상'} 조건]`,
      '앱 조합 규칙',
    );
    for (const instruction of changed.instructions.filter(
      (c) => c.selectionId === asset.selectionId,
    ))
      add(instruction.text, `장면 ${scene.id}의 작업별 변경 · ${assetSource}`);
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
      if (result.prompt) add(result.prompt, `${assetSource}의 확정 장면 조건`);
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
      for (const condition of result.conditions)
        add(condition.text, `${assetSource}의 의상 조건 ${condition.id}`);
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
  if (guides.some(({ draft }) => inspectWeights(draft.text).scopes.length > 0))
    add(weightMeaning, '앱 가중치 문법 안내');
  const labels = { pose_composition: '포즈·구도', style: '스타일', expression: '표정' };
  for (const { selection, draft } of guides) {
    const target = selection.sceneWide ? '장면 전체' : selection.subjectIds.map(subject).join(', ');
    const guideSource = `${labels[draft.kind]} 가이드 ${selection.guideId} v${selection.revision}`;
    add(
      `[${labels[draft.kind]} / 이번 적용 대상: ${target}]`,
      `장면 ${scene.id}의 가이드 적용 범위`,
    );
    add(
      `채택한 기준 이미지: 이미지 ${guideNumbers.get(selection.id)}`,
      `${guideSource}의 채택 이미지`,
    );
    add(`원문에 적힌 대상: ${draft.target}`, `${guideSource}의 원래 대상`);
    add(draft.text, `${guideSource}의 태그 원문`);
    if (draft.supplement.trim()) add(supplementSection(draft), `${guideSource}의 부연설명`);
    reviewTargets.push({
      id: JSON.stringify(['guide', selection.id]),
      label: `${labels[draft.kind]} · ${target}`,
      target: `이미지 ${guideNumbers.get(selection.id)}의 ${labels[draft.kind]} 기준과 비교\n${draft.text}${draft.supplement.trim() ? `\n${draft.supplement}` : ''}`,
      required: true,
    });
    report.push({
      selectionId: selection.id,
      conditionId: 'accepted-image',
      status: 'included',
      reason: '선택한 저장 버전의 채택 기준 이미지를 첨부',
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
        reason: '작성 원본 역할은 제외하고 채택한 기준 이미지의 역할만 사용',
      });
  }
  if (scene.relations.length) add('[대상 간 관계]', '앱 조합 규칙');
  for (const r of scene.relations) {
    const text = `${subject(r.subjectId)}${r.subjectPart ? `의 ${r.subjectPart}` : ''} → ${subject(r.targetId)}${r.targetPart ? `의 ${r.targetPart}` : ''}: ${r.action}`;
    add(text, `장면 ${scene.id}의 대상 관계 ${r.id}`);
    reviewTargets.push({
      id: JSON.stringify(['relation', r.id]),
      label: '대상 간 관계',
      target: text,
      required: true,
    });
  }
  const activeFollowups = followups.filter((f) => f.included);
  if (activeFollowups.length) {
    add('[검수 후 이번 시도에서 보완할 지시]', '앱 조합 규칙');
    for (const followup of activeFollowups)
      add(followup.instruction, `장면 ${scene.id}의 검수 후 보완 ${followup.id}`);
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
    sourceMap,
    reviewTargets,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
