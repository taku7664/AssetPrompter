import type { CharacterProduction } from './character-production.ts';
import type { CharacterReviewInput } from './character-review.ts';
import { MEASUREMENT_GARMENT } from './character-garment.ts';

export type ReviewTarget = { id: string; label: string; target: string; source: string };

/** 원래 목표 범위는 생성 시 선택한 중앙값으로 축소하지 않습니다. */
export function characterReviewTargets(draft: CharacterProduction): ReviewTarget[] {
  const directions = { left: '인물의 왼쪽', right: '인물의 오른쪽', unspecified: '좌우 지정 없음' };
  const views = {
    front: '정면 0도',
    back: '후면 180도',
    side: `측면 90도 · ${draft.side ? directions[draft.side] : '미지정'}`,
    quarter: `사선 ${draft.quarterDegrees}도 · ${draft.quarterSide ? directions[draft.quarterSide] : '미지정'}`,
  };
  const targets: ReviewTarget[] = [
    {
      id: 'production:views',
      label: '네 시점의 순서·방향',
      target: draft.views.map((v) => views[v]).join(' / '),
      source: '제작 설정',
    },
    {
      id: 'production:garment',
      label: '기준복',
      target: draft.garment.trim(),
      source: '제작 설정',
    },
    {
      id: 'production:identity',
      label: '패널 간 일관성',
      target: '같은 체형·얼굴·헤어·부착 구조를 네 시점에 적용하고 회전만 표현',
      source: '제작 설정',
    },
  ];
  if (draft.garmentProfile === MEASUREMENT_GARMENT.id) {
    for (const view of draft.views)
      for (const [id, label, target] of MEASUREMENT_GARMENT.checks)
        targets.push({
          id: `garment:${view}:${id}`,
          label: `${views[view]} · ${label}`,
          target,
          source: '선택한 기준복 규칙',
        });
  }
  const labels = {
    sameScale: '동일 배율',
    sameCameraHeight: '동일 카메라 높이',
    sameFloor: '동일 바닥선',
    fullBody: '머리부터 발끝까지 전신 포함',
    neutralPose: '중립 직립 자세, 팔과 몸통 사이 간격 확보',
    neutralExpression: '중립 표정',
    plainLighting: '밝은 단색 배경과 고른 조명',
  };
  for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
    const condition = draft.conditions[key];
    if (condition.enabled || condition.alternative.trim())
      targets.push({
        id: `production:${key}`,
        label: labels[key],
        target: condition.enabled ? labels[key] : condition.alternative.trim(),
        source: '제작 설정',
      });
  }
  for (const f of draft.character.fields) {
    if (!(f.required || f.critical) || !f.included || !draft.character.sections.includes(f.section))
      continue;
    const accepted = f.candidates.find((c) => c.id === f.acceptedId);
    const useAccepted =
      accepted &&
      (accepted.kind !== 'inferred' || draft.character.options.includeAcceptedEstimates);
    const value = useAccepted ? accepted.value : f.original;
    const body =
      value.state === 'value'
        ? String(value.value)
        : value.state === 'range'
          ? `${value.min}~${value.max}`
          : value.state === 'absent'
            ? '없음'
            : value.state === 'unknown'
              ? `미확정: ${value.reason}; 처리: ${f.unresolvedAction}`
              : '미입력';
    targets.push({
      id: `field:${f.id}`,
      label: `${f.label} · ${f.required ? '필수' : '핵심'}`,
      target: `${f.scope}: ${body}${f.unit ? ` ${f.unit}` : ''}`,
      source: useAccepted
        ? { inferred: '채택한 추정', designed: '채택한 새 설정', specified: '사용자 지정' }[
            accepted.kind
          ]
        : '원본',
    });
  }
  return targets;
}

/** 연결된 항목의 기록 상태만 계산합니다. 자동 시각 판정이나 전체 통과 판정이 아닙니다. */
export function reviewCoverage(targets: ReviewTarget[], review: CharacterReviewInput) {
  return targets.map((target) => {
    const item = review.items.find((i) => i.requirementId === target.id);
    const state = !item
      ? '미검수'
      : item.target !== target.target
        ? '목표 불일치'
        : item.inputMissing
          ? '입력에서 누락'
          : !item.inputConfirmed
            ? '제출 내용 확인 필요'
            : !item.region.trim() || !item.observation.trim()
              ? '근거 작성 필요'
              : { match: '일치', mismatch: '불일치', unverifiable: '확인 불가' }[item.verdict];
    return { ...target, state };
  });
}
