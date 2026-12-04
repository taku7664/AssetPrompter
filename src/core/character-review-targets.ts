import {
  adjustmentStrength,
  bodyAdjustmentText,
  BODY_PART_LABELS,
  DIRECTION_VIEWS,
  NATURAL_COMPLETION_PROMPT,
} from './character.ts';
import {
  PRODUCTION_CONDITIONS,
  PRODUCTION_RULES,
  productionViewLabels,
  SHORT_VIEW_LABELS,
  type CharacterProduction,
} from './character-production.ts';
import type { CharacterReviewInput } from './character-review.ts';
import { placementByView, placementIssue, type PlacementView } from './placement.ts';
import { BODY_REFERENCE_GARMENT, MEASUREMENT_GARMENT } from './character-garment.ts';
import { sortByReviewGroup } from './character-review-groups.ts';

export type ReviewTarget = { id: string; label: string; target: string; source: string };

/** 원래 목표 범위는 생성 시 선택한 중앙값으로 축소하지 않습니다. */
export function characterReviewTargets(draft: CharacterProduction): ReviewTarget[] {
  // 검수 목표는 요청문과 같은 문장을 씁니다. 항목 이름에는 짧은 시점 이름만 붙입니다.
  const fullViews = productionViewLabels(draft);
  const views = SHORT_VIEW_LABELS;
  const adjustment = bodyAdjustmentText(draft.character);
  const targets: ReviewTarget[] = [
    {
      id: 'production:views',
      label: '네 시점의 순서·방향',
      target: `화면 왼쪽부터 ${draft.views.map((v) => fullViews[v]).join(' / ')}`,
      source: '제작 설정',
    },
    {
      id: 'production:garment',
      label: '기준복',
      target: draft.garment.trim(),
      source: '제작 설정',
    },
    {
      id: 'production:layout',
      label: '배치·글자 없음',
      target: PRODUCTION_RULES.layout,
      source: '제작 설정',
    },
    {
      id: 'production:garmentColor',
      label: '기준복 색',
      target: PRODUCTION_RULES.garmentColor,
      source: '제작 설정',
    },
    {
      id: 'production:identity',
      label: '패널 간 일관성',
      target: PRODUCTION_RULES.identity,
      source: '제작 설정',
    },
  ];
  for (const a of draft.character.bodyAdjustments ?? [])
    targets.push({
      id: `adjustment:${a.part}`,
      label: `${BODY_PART_LABELS[a.part]} 크기 조절`,
      target: `${BODY_PART_LABELS[a.part]} ${a.weight}: ${a.weight === 1 ? '원본 크기 유지' : `${a.weight < 1 ? '원본보다 작게' : '원본보다 크게'} (변화 강도: ${adjustmentStrength(a.weight).label} — ${adjustmentStrength(a.weight).description})`}; 다른 부위는 유지`,
      source: '사용자 지정',
    });
  const garment =
    draft.garmentProfile === BODY_REFERENCE_GARMENT.id
      ? BODY_REFERENCE_GARMENT
      : MEASUREMENT_GARMENT;
  {
    for (const view of draft.views)
      for (const [id, label, target] of garment.checks)
        targets.push({
          id: `garment:${view}:${id}`,
          label: `${views[view]} · ${label}`,
          target,
          source: '선택한 기준복 규칙',
        });
  }
  // 원본의 방향을 적은 작업에서는 원본에 없는 시점을 원본과 맞추라고 하지 않습니다.
  // 방향을 하나도 적지 않은 이전 작업은 모든 시점을 원본과 대조하던 그대로 둡니다.
  const originals = draft.character.images.filter((i) => i.id !== draft.guide.imageId);
  const covered = new Set(
    originals.flatMap((i) => (i.direction ? DIRECTION_VIEWS[i.direction] : [])),
  );
  const directions = [...new Set(originals.flatMap((i) => (i.direction ? [i.direction] : [])))];
  const directed = directions.length > 0;
  for (const view of draft.views) {
    const absent = directed && !covered.has(view);
    const shown = `원본은 ${directions.join('·')}만 보여 주고 이 시점은 없음. 원본과 일치하는지로 판정하지 않음.`;
    for (const [id, label, target] of absent
      ? [
          [
            'identity',
            '다른 시점과 이어지는 머리·피부',
            `${shown} 원본에서 보이는 머리 색·길이·모양과 피부색이 이 시점에서도 이어지는지, 원본에 없는 머리 장식이나 색이 생기지 않았는지 확인`,
          ],
          [
            'body',
            '다른 시점과 이어지는 체형',
            `${shown} ${adjustment ? `사용자 조절 목표 우선: ${adjustment}. ` : ''}원본이 보이는 시점의 패널과 어깨·허리·골반·팔다리의 높이와 굵기가 같은 신체로 이어지는지 확인. 원본에서 볼 수 없는 굴곡은 체형 항목의 미확정 처리대로 되었는지 확인`,
          ],
          [
            'marks',
            '다른 시점과 이어지는 신체 표식',
            `${shown} 원본에서 보이는 타투·흉터·고유 부위가 이 시점에서 보여야 할 자리에 같은 형태·좌우로 있는지, 원본에 없는 표식이 생기지 않았는지 확인`,
          ],
        ]
      : [
          [
            'identity',
            '원본 대비 얼굴·머리·피부',
            '원본의 얼굴 외곽·이목구비 배치·눈 색·헤어·피부와 일치',
          ],
          [
            'body',
            '원본 대비 체형',
            `원본의 대응 시점과 체형 목표를 대조. ${adjustment ? `사용자 조절 목표 우선: ${adjustment}` : '흉부·허리·골반·팔다리의 비율과 외곽 보존'}. 자연스러운 보완을 위임한 영역은 원본 일치 대신 연결·시점 일관성을 검수하고 그 외 원근·가림은 확인 불가로 기록`,
          ],
          [
            'marks',
            '원본 대비 신체 표식',
            '타투·흉터·고유 부위의 위치·형태·좌우를 원본과 대조. 가려진 부분은 원본 일치로 판정하지 않음',
          ],
        ])
      targets.push({
        id: `reference:${view}:${id}`,
        label: `${views[view]} · ${label}`,
        target,
        source: absent ? '시점 간 일관성' : '원본 대조',
      });
    for (const ref of draft.character.images.filter((i) => i.id !== draft.guide.imageId))
      targets.push({
        id: `reference:${view}:image:${ref.id}`,
        label: `${views[view]} · 참조 역할`,
        target: `${ref.role}; 제외: ${ref.ignore || '없음'}`,
        source: '원본 참조',
      });
  }
  for (const key of Object.keys(PRODUCTION_CONDITIONS) as (keyof typeof PRODUCTION_CONDITIONS)[]) {
    const condition = draft.conditions[key];
    if (condition.enabled || condition.alternative.trim())
      targets.push({
        id: `production:${key}`,
        label: PRODUCTION_CONDITIONS[key].label,
        target: condition.enabled ? PRODUCTION_CONDITIONS[key].text : condition.alternative.trim(),
        source: '제작 설정',
      });
  }
  for (const f of draft.character.fields) {
    if (
      !(f.required || f.critical || ['체형', '고유 특징', '미확정'].includes(f.section)) ||
      !f.included ||
      !draft.character.sections.includes(f.section)
    )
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
              ? `미확정: ${value.reason}; 처리: ${f.naturalCompletion ? `${NATURAL_COMPLETION_PROMPT}. 생성한 보완이며 원본에서 확인한 사실이 아님` : f.unresolvedAction}`
              : '미입력';
    targets.push({
      id: `field:${f.id}`,
      label: `${f.label} · ${f.required ? '필수' : '핵심'}`,
      target: `${f.scope}: ${body}${f.unit ? ` ${f.unit}` : ''}${f.section === '체형' && adjustment ? `; 사용자 조절 부위는 다음 목표 우선: ${adjustment}` : ''}`,
      source: useAccepted
        ? { inferred: '채택한 추정', designed: '채택한 새 설정', specified: '사용자 지정' }[
            accepted.kind
          ]
        : '원본',
    });
  }
  // 위치를 정한 항목은 시점마다 따로 검수합니다. '이 시점의 카메라 쪽에는 없어야 함'도 한 항목입니다.
  for (const f of draft.character.fields) {
    if (
      !f.placement ||
      placementIssue(f.placement) ||
      !f.included ||
      !draft.character.sections.includes(f.section)
    )
      continue;
    const byView = placementByView(f.placement);
    for (const view of draft.views) {
      if (!(view in byView)) continue;
      targets.push({
        id: `field:${f.id}:placement:${view}`,
        label: `${views[view]} · ${f.label} 위치`,
        target: byView[view as PlacementView],
        source: f.placement.opposite === 'unknown' ? '위치 지정 · 반대쪽 미확정' : '위치 지정',
      });
    }
  }
  // 제작 설정, 시점별, 체형·특징 조건 순으로 모아 검수 창과 검수 틀이 같은 순서로 읽히게 합니다. ID와 문구는 그대로입니다.
  return sortByReviewGroup(targets);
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
