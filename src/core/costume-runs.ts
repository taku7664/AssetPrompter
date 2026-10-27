import { z } from 'zod';
import type { Costume } from './costume.ts';
import type { CharacterRun } from './character-runs.ts';

export type CostumeRun = Omit<CharacterRun, 'characterId'> & { costumeId: string };
export type CostumeReviewTarget = { id: string; target: string };

/** 제출 당시 의상 조건으로 패널·구조·세부 검수 목표를 고정합니다. */
export function costumeReviewTargets(draft: Costume): CostumeReviewTarget[] {
  const targets: CostumeReviewTarget[] = [
    {
      id: 'layout',
      target: '3열×2행 여섯 패널의 부위·순서·판독성, 작은 전신 반복과 없는 부품 추가 없음',
    },
  ];
  for (const [index, panel] of draft.panels.entries()) {
    const names = panel.componentIds
      .map((id) => draft.components.find((c) => c.id === id)?.name ?? id)
      .join(', ');
    targets.push({
      id: `panel:${index}:structure`,
      target: `${index + 1}번 ${panel.title} (${names}): 구성품·수량·해부학적 좌우·레이어·결합·사용 관계`,
    });
    targets.push({
      id: `panel:${index}:detail`,
      target: `${index + 1}번 ${panel.title}: 원본의 색·재질·문양·버클·리벳·스트랩·봉제선·여밈 보존`,
    });
    targets.push({
      id: `panel:${index}:provenance`,
      target: `${index + 1}번 ${panel.title}: 관찰한 영역과 추정 영역 구분, 미채택한 새 디자인 없음`,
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
          ? sides[v.side]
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
      target: `${draft.components.find((c) => c.id === u.targetId)?.name}: ${u.reason}. 확인하지 못한 구조를 새로 확정하지 않음`,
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
