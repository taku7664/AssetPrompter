import { z } from 'zod';
import {
  costumeBackUnavailable,
  costumeOmitLayout,
  costumeSheetCapacity,
  type Costume,
} from './costume.ts';
import { placementLine } from './placement.ts';
import type { CharacterRun } from './character-runs.ts';

export type CostumeRun = Omit<CharacterRun, 'characterId'> & { costumeId: string };
export type CostumeReviewTarget = { id: string; target: string };

/** 제출 당시 의상 조건으로 패널·구조·세부 검수 목표를 고정합니다. */
export function costumeReviewTargets(draft: Costume): CostumeReviewTarget[] {
  // 뒷면 칸을 빼는 저장본은 요청문과 같은 기준으로 뒷면 자료 유무를 봅니다. 이전 저장본의 목표 문구는 바꾸지 않습니다.
  const omitBack = draft.schemaVersion === 2 && draft.emptyBack === 'omit';
  const targets: CostumeReviewTarget[] = [
    {
      id: 'layout',
      target: omitBack
        ? `뒷면 자료가 있는 구성품은 독립된 앞면·뒷면 한 쌍, 뒷면 자료가 없는 구성품은 앞면 한 칸만, "자료 없음" 칸 없음, 시트당 최대 ${costumeSheetCapacity(draft)}개 구성품, 부위·순서·판독성과 없는 부품 추가 없음`
        : draft.schemaVersion === 2
          ? `구성품마다 독립된 앞면과 뒷면 또는 자료 없음 칸, 시트당 최대 ${costumeSheetCapacity(draft)}개 구성품, 부위·순서·판독성과 없는 부품 추가 없음`
          : '3열×2행 여섯 패널의 부위·순서·판독성, 작은 전신 반복과 없는 부품 추가 없음',
    },
  ];
  const capacity = costumeSheetCapacity(draft);
  const manySheets = draft.components.length > capacity;
  /**
   * 뒷면 칸을 빼는 저장본은 패널 번호와 시트의 자리가 어긋나므로 요청문과 같은 '행·열'로 부릅니다.
   * 이전 저장본은 'N번' 그대로입니다.
   */
  const where = (index: number, title: string) => {
    if (!omitBack) return `${index + 1}번 ${title}`;
    const component = Math.floor(index / 2);
    const sheet = Math.floor(component / capacity);
    const at = costumeOmitLayout(draft, sheet).placed[component % capacity];
    // 패널이 구성품과 어긋난 초안은 자리를 알 수 없으므로 번호로 둡니다.
    if (!at) return `${index + 1}번 ${title}`;
    return `${manySheets ? `${sheet + 1}번째 시트 ` : ''}${at.row}행 ${at.column + (index % 2)}열 ${title}`;
  };
  for (const [index, panel] of draft.panels.entries()) {
    const names = panel.componentIds
      .map((id) => draft.components.find((c) => c.id === id)?.name ?? id)
      .join(', ');
    const unavailableBack =
      draft.schemaVersion === 2 &&
      index % 2 === 1 &&
      (omitBack
        ? panel.componentIds.some((id) => costumeBackUnavailable(draft, id))
        : draft.unknowns.some(
            (unknown) =>
              panel.componentIds.includes(unknown.targetId) &&
              !unknown.naturalCompletion &&
              /뒷면|후면/.test(unknown.reason),
          ));
    if (unavailableBack) {
      targets.push({
        id: `panel:${index}:absence`,
        target: omitBack
          ? `${names} ${panel.title}: 뒷면 칸을 만들지 않고 이 구성품의 뒷면을 시트 어디에도 그리지 않음`
          : `${index + 1}번 ${panel.title} (${names}): 자료 없음 칸에 의상·신체·실루엣을 그리지 않음`,
      });
      continue;
    }
    targets.push({
      id: `panel:${index}:structure`,
      target: `${where(index, panel.title)} (${names}): 구성품·수량·해부학적 좌우·레이어·결합·사용 관계`,
    });
    targets.push({
      id: `panel:${index}:detail`,
      target: `${where(index, panel.title)}: 원본의 색·재질·문양·버클·리벳·스트랩·봉제선·여밈 보존`,
    });
    targets.push({
      id: `panel:${index}:provenance`,
      target: `${where(index, panel.title)}: 관찰한 영역과 추정 영역 구분, 미채택한 새 디자인 없음`,
    });
  }
  for (const c of draft.constraints.filter(
    (c) => c.included && (c.source !== 'inferred' || c.accepted),
  )) {
    const name = draft.components.find((item) => item.id === c.targetId)?.name ?? c.targetId;
    const v = c.value;
    const other =
      'otherId' in v
        ? (draft.components.find((item) => item.id === v.otherId)?.name ?? v.otherId)
        : '';
    const sides = {
      left: '왼쪽',
      right: '오른쪽',
      bilateral: '양쪽',
      center: '중앙',
      none: '좌우 구분 없음',
      unknown: '미확정',
    };
    const layers = { over: '위', under: '아래', inside: '안', outside: '밖' };
    const body =
      v.kind === 'count'
        ? `총 ${v.count}개`
        : v.kind === 'side'
          ? // 반대쪽을 정한 조건은 요청문과 같은 문장으로 검수합니다. 이전 저장본의 목표 문구는 바꾸지 않습니다.
            v.opposite && (v.side === 'left' || v.side === 'right')
            ? placementLine({ side: v.side, opposite: v.opposite })
            : sides[v.side]
          : v.kind === 'layer'
            ? `${other} ${layers[v.relation]}`
            : v.kind === 'attachment' || v.kind === 'use'
              ? `${other}: ${v.relation}`
              : v.kind === 'body_use'
                ? `${v.wearer}의 ${v.bodyPart} (인물의 ${sides[v.side]}): ${v.relation}`
                : v.kind === 'design'
                  ? `구조·디자인 유지: ${v.value}`
                  : v.value;
    targets.push({
      id: `constraint:${c.id}`,
      target: `${name}: ${body} · ${c.source === 'inferred' ? '채택한 추정' : c.source === 'specified' ? '사용자 지정' : '원본 관찰'}`,
    });
  }
  for (const u of draft.unknowns)
    targets.push({
      id: `unknown:${u.id}`,
      target: `${draft.components.find((c) => c.id === u.targetId)?.name}: ${u.reason}. ${u.naturalCompletion ? '생성으로 보완한 범위를 원본 관찰과 구분하고 자연스러움·연결을 검수' : '확인하지 못한 구조를 새로 확정하지 않음'}`,
    });
  return targets;
}

export const costumeReviewSchema = z
  .object({
    candidateFileId: z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/),
    items: z
      .array(
        z
          .object({
            id: z.string().min(1).max(120),
            target: z.string().min(1).max(20000),
            input: z.enum(['present', 'missing', 'unchecked']),
            verdict: z.enum(['match', 'mismatch', 'unverifiable']),
            region: z.string().trim().min(1).max(1000),
            observation: z.string().trim().min(1).max(5000),
          })
          .strict(),
      )
      .min(1)
      .max(1000),
    note: z.string().max(5000),
  })
  .strict()
  .superRefine((review, ctx) => {
    if (new Set(review.items.map((item) => item.id)).size !== review.items.length)
      ctx.addIssue({ code: 'custom', message: '검수 목표를 중복 기록할 수 없습니다.' });
  });
export type CostumeReviewInput = z.infer<typeof costumeReviewSchema>;
export type CostumeReview = CostumeReviewInput & { revision: number; recordedAt: string };

/** 사용자가 남긴 판정의 완전성을 검사하며 이미지를 자동 판독하지 않습니다. */
export function costumeAcceptanceIssues(
  targets: CostumeReviewTarget[],
  review: CostumeReviewInput,
) {
  return targets.flatMap((target) => {
    const item = review.items.find((item) => item.id === target.id);
    return !item ||
      item.target !== target.target ||
      item.input !== 'present' ||
      item.verdict !== 'match'
      ? [`${target.target}: 검수·입력 확인·일치 판정이 필요합니다.`]
      : [];
  });
}
