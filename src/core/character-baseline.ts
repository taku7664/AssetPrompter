import type { CharacterDocument, CharacterField } from './character.ts';

/** 원본값과 채택값을 같은 규칙으로 읽습니다. 추정값은 제출 선택을 따릅니다. */
export function baselineValue(field: CharacterField, document: CharacterDocument) {
  const candidate = field.candidates.find((c) => c.id === field.acceptedId);
  return candidate && (candidate.kind !== 'inferred' || document.options.includeAcceptedEstimates)
    ? candidate.value
    : field.original;
}

/** 미확정 항목의 보완 위임 설정 이름입니다. 화면의 체크 항목과 채택 거부 안내가 같은 말을 씁니다. */
export const NATURAL_COMPLETION_LABEL = '이 항목의 보이지 않는 부분을 생성기가 자연스럽게 보완';

/** 미확정 항목 때문에 채택이 막혔을 때 한 번만 덧붙이는 해결 방법입니다. */
export const UNRESOLVED_HELP = `미확정 항목을 풀려면 원본을 더 등록해 값을 확인해 적거나, 그 항목을 제출에 포함하고 “${NATURAL_COMPLETION_LABEL}”을 켜세요. 설정을 바꾼 버전으로 다시 제출해 검수해야 채택할 수 있습니다.`;

/** 초안 저장은 허용하되 기준 제작에는 원본에 연결된 체형 목표가 필요합니다. */
export function baselineIssues(document: CharacterDocument, acceptance = false): string[] {
  const active = document.fields.filter((f) => f.included && document.sections.includes(f.section));
  const body = active.filter((f) => f.section === '체형');
  const issues: string[] = [];
  if (!body.some((f) => ['value', 'range'].includes(baselineValue(f, document).state)))
    issues.push('체형 기준이 없습니다. 원본에서 기준 정보를 추출하고 검토하세요.');
  for (const field of active.filter((f) => ['체형', '고유 특징', '미확정'].includes(f.section))) {
    const value = baselineValue(field, document);
    const candidate = field.candidates.find((c) => c.id === field.acceptedId);
    const evidence =
      candidate && (candidate.kind !== 'inferred' || document.options.includeAcceptedEstimates)
        ? candidate.evidence
        : field.evidence;
    if (!evidence.length) issues.push(`${field.label}: 기준 이미지와 관찰 영역을 연결하세요.`);
    if (value.state === 'empty')
      issues.push(`${field.label}: 기준값을 작성하거나 미확정 사유를 기록하세요.`);
    if (acceptance && value.state === 'unknown' && !field.naturalCompletion)
      issues.push(`${field.label}: 미확정인 기준은 채택할 수 없습니다.`);
    if (
      field.section === '체형' &&
      (value.state === 'range' || (value.state === 'value' && typeof value.value === 'number')) &&
      !field.measurementRule
    )
      issues.push(`${field.label}: 수치의 측정 방식·시점·허용 오차를 지정하세요.`);
  }
  if (acceptance) {
    for (const field of document.fields.filter((f) =>
      ['체형', '고유 특징', '미확정'].includes(f.section),
    )) {
      if (baselineValue(field, document).state === 'unknown' && !active.includes(field))
        issues.push(`${field.label}: 제외한 미확정 항목도 기준 채택 전에 해결해야 합니다.`);
    }
    // 항목마다 같은 안내를 되풀이하지 않고 끝에 한 번만 붙입니다.
    if (issues.some((issue) => /미확정인 기준은|제외한 미확정 항목도/.test(issue)))
      issues.push(UNRESOLVED_HELP);
  }
  return [...new Set(issues)];
}
