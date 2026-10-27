import type { SceneChange } from '../src/core/scene.ts';
import type { SelectedAsset } from './scene-selection.ts';
import type { SceneReport } from './scene-compiler.ts';

/** 작업 사본에만 변경합니다. 같은 항목에 여러 변경이 있으면 자동 덮어쓰지 않습니다. */
export function applySceneChanges(assets: SelectedAsset[], changes: SceneChange[]) {
  const working = structuredClone(assets);
  const errors: string[] = [];
  const report: SceneReport[] = [];
  const instructions: { selectionId: string; text: string }[] = [];
  const keys = new Set<string>();
  if (new Set(changes.map((c) => c.id)).size !== changes.length)
    errors.push('작업 변경 ID가 중복됐습니다.');
  for (const c of changes) {
    const key = JSON.stringify([
      c.selectionId,
      c.kind,
      c.kind === 'character_value'
        ? c.fieldId
        : c.kind === 'costume_value'
          ? c.constraintId
          : c.componentId,
    ]);
    if (keys.has(key)) errors.push(`${c.id}: 같은 항목에 여러 변경이 있습니다. 하나를 선택하세요.`);
    keys.add(key);
    const asset = working.find((a) => a.selectionId === c.selectionId);
    if (!asset) {
      errors.push(`${c.id}: 변경할 자산 선택이 없습니다.`);
      continue;
    }
    if (c.kind === 'character_value') {
      if (asset.kind !== 'character') {
        errors.push(`${c.id}: 캐릭터 항목 변경은 캐릭터 선택에만 적용합니다.`);
        continue;
      }
      const doc = asset.draft.character;
      const field = doc.fields.find((f) => f.id === c.fieldId);
      if (!field || field.section === '출력' || field.section === '참조') {
        errors.push(`${c.id}: 최종 장면에서 변경할 캐릭터 항목을 찾지 못했습니다.`);
        continue;
      }
      if (c.value.state === 'range' && c.value.min > c.value.max) {
        errors.push(`${c.id}: 범위 순서를 확인하세요.`);
        continue;
      }
      let index = 0;
      while (field.candidates.some((v) => v.id === `scene-change-${index}`)) index++;
      const candidateId = `scene-change-${index}`;
      for (const dependent of doc.fields.filter(
        (f) =>
          f.included &&
          doc.sections.includes(f.section) &&
          f.derived &&
          [f.derived.numeratorId, f.derived.denominatorId].includes(field.id),
      )) {
        if (
          !changes.some(
            (change) =>
              change.kind === 'character_value' &&
              change.selectionId === c.selectionId &&
              change.fieldId === dependent.id,
          )
        )
          errors.push(`${c.id}: ${dependent.label}도 변경한 수치에 맞게 확인하고 지정하세요.`);
      }
      field.candidates.push({
        id: candidateId,
        kind: 'specified',
        value: c.value,
        reason: c.reason,
        evidence: [],
      });
      field.acceptedId = candidateId;
      field.delivery = 'text';
      field.included = true;
      field.rangeMode = 'range';
      field.chosenValue = null;
      if (!doc.sections.includes(field.section)) doc.sections.push(field.section);
      instructions.push({
        selectionId: c.selectionId,
        text: `${field.label} [${field.scope}]은 아래 사용자 지정 값을 적용합니다. 참조 이미지의 해당 특징보다 우선합니다.`,
      });
      report.push({
        selectionId: c.selectionId,
        conditionId: `original:${field.id}`,
        status: 'excluded',
        reason: `이번 작업에서 값 변경: ${c.reason}`,
      });
    } else if (asset.kind !== 'costume') {
      errors.push(`${c.id}: 의상 변경은 의상 선택에만 적용합니다.`);
    } else if (c.kind === 'costume_value') {
      const condition = asset.draft.constraints.find((item) => item.id === c.constraintId);
      if (!condition) {
        errors.push(`${c.id}: 변경할 의상 조건이 없습니다.`);
        continue;
      }
      if (condition.value.kind !== c.value.kind) {
        errors.push(`${c.id}: 원래 조건과 같은 종류의 값을 지정하세요.`);
        continue;
      }
      condition.value = c.value;
      condition.source = 'specified';
      condition.evidence = [];
      condition.accepted = false;
      condition.included = true;
      const component = asset.draft.components.find((item) => item.id === condition.targetId)!;
      instructions.push({
        selectionId: c.selectionId,
        text: `${component.name}의 변경한 조건은 아래 사용자 지정 값을 적용합니다. 참조 이미지의 같은 조건보다 우선합니다.`,
      });
      report.push({
        selectionId: c.selectionId,
        conditionId: `original:${condition.id}`,
        status: 'excluded',
        reason: `이번 작업에서 값 변경: ${c.reason}`,
      });
    }
  }
  // 관계 변경을 먼저 반영한 뒤 제외하므로 입력 순서에 따라 고립된 연결이 사라지지 않습니다.
  for (const c of changes.filter((c) => c.kind === 'exclude_component')) {
    const asset = working.find((a) => a.selectionId === c.selectionId);
    if (!asset || asset.kind !== 'costume') continue;
    const component = asset.draft.components.find((item) => item.id === c.componentId);
    if (!component) {
      errors.push(`${c.id}: 제외할 구성품이 없습니다.`);
      continue;
    }
    for (const item of asset.draft.constraints) {
      if (
        item.targetId !== c.componentId &&
        !changes.some(
          (change) =>
            change.kind === 'exclude_component' &&
            change.selectionId === c.selectionId &&
            change.componentId === item.targetId,
        ) &&
        item.included &&
        (item.source !== 'inferred' || item.accepted) &&
        'otherId' in item.value &&
        item.value.otherId === c.componentId
      )
        errors.push(
          `${c.id}: 다른 구성품의 조건 ${item.id}가 제외할 구성품을 가리킵니다. 관계를 먼저 변경하세요.`,
        );
      if (item.targetId === c.componentId) {
        if (
          changes.some(
            (change) =>
              change.kind === 'costume_value' &&
              change.selectionId === c.selectionId &&
              change.constraintId === item.id,
          )
        )
          errors.push(`${c.id}: 제외할 구성품의 값을 동시에 변경할 수 없습니다.`);
        report.push({
          selectionId: c.selectionId,
          conditionId: item.id,
          status: 'excluded',
          reason: `구성품 전체 제외: ${c.reason}`,
        });
      }
    }
    for (const item of asset.draft.unknowns.filter((u) => u.targetId === c.componentId))
      report.push({
        selectionId: c.selectionId,
        conditionId: `unknown:${item.id}`,
        status: 'excluded',
        reason: `구성품 전체 제외: ${c.reason}`,
      });
    asset.draft.constraints = asset.draft.constraints.filter(
      (item) => item.targetId !== c.componentId,
    );
    asset.draft.unknowns = asset.draft.unknowns.filter((item) => item.targetId !== c.componentId);
    instructions.push({
      selectionId: c.selectionId,
      text: `‘${component.name}’ 구성품은 참조 이미지에 있어도 이번 장면에서 착용하거나 사용하지 마세요.`,
    });
    report.push({
      selectionId: c.selectionId,
      conditionId: `component:${c.componentId}`,
      status: 'excluded',
      reason: c.reason,
    });
  }
  return { assets: working, errors, report, instructions };
}
