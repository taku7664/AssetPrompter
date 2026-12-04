import { z } from 'zod';

/**
 * 인물 자신의 몸을 기준으로 한 위치입니다. 화면의 좌우와는 다른 값입니다.
 * 귀걸이·눈밑점·한쪽 장갑·칼집처럼 한쪽에만 있는 것은 시점마다 화면에서 놓이는 쪽이 달라지므로,
 * 값 하나에서 시점별 문장을 뽑아 요청문과 검수 목표가 같은 말을 쓰게 합니다.
 */
export const PLACEMENT_SIDES = ['bilateral', 'left', 'right', 'center'] as const;
export const PLACEMENT_VIEWS = ['front', 'left', 'back', 'right'] as const;
export type PlacementView = (typeof PLACEMENT_VIEWS)[number];

/**
 * opposite는 한쪽(left·right)일 때만 씁니다.
 * absent는 반대쪽에 없다고 확인한 경우, unknown은 원본에서 반대쪽을 볼 수 없어 없다고 단정하지 않는 경우입니다.
 */
export const placementSchema = z
  .object({
    side: z.enum(PLACEMENT_SIDES),
    opposite: z.enum(['absent', 'unknown']).optional(),
  })
  .strict();
export type Placement = z.infer<typeof placementSchema>;

const OWN = { left: '인물의 왼쪽', right: '인물의 오른쪽' } as const;
const OTHER = { left: 'right', right: 'left' } as const;
/** 정면과 후면에서 인물의 한쪽이 화면의 어느 쪽에 놓이는지입니다. 인물의 오른쪽은 정면에서 화면 왼쪽입니다. */
const SCREEN = {
  front: { left: '화면 오른쪽', right: '화면 왼쪽' },
  back: { left: '화면 왼쪽', right: '화면 오른쪽' },
} as const;
const UNSEEN = '원본에서 확인하지 못한 쪽이므로 새로 그려 넣지 않음(없다고 확인한 것은 아님)';
const HIDDEN_OK = '이 시점에서 가려지는 위치라면 보이지 않는 것이 맞음';

/** 저장 전에 걸러야 하는 조합을 알려 줍니다. 한쪽이 아닌 위치에는 반대쪽이 없습니다. */
export function placementIssue(placement: Placement): string | null {
  const oneSided = placement.side === 'left' || placement.side === 'right';
  if (oneSided && !placement.opposite)
    return '한쪽 위치에는 반대쪽이 없는지, 확인하지 못했는지를 함께 정하세요.';
  if (!oneSided && placement.opposite) return '양쪽·가운데 위치에는 반대쪽 설정을 쓰지 않습니다.';
  return null;
}

/** 화면의 선택지에 쓰는 이름입니다. 인물 기준과 정면에서 보이는 쪽을 함께 적습니다. */
export function placementLabel(placement: Placement): string {
  if (placement.side === 'bilateral') return '양쪽 (대칭)';
  if (placement.side === 'center') return '가운데 (정중선)';
  const screen = SCREEN.front[placement.side];
  return placement.opposite === 'unknown'
    ? `${OWN[placement.side]} · 반대쪽 미확정 (정면에서 ${screen})`
    : `${OWN[placement.side]}에만 (정면에서 ${screen})`;
}

/** 한 장면처럼 시점이 하나인 요청문에 쓰는 한 줄입니다. */
export function placementLine(placement: Placement): string {
  if (placement.side === 'bilateral') return '인물의 왼쪽과 오른쪽 양쪽에 있음';
  if (placement.side === 'center')
    return '인물의 좌우 가운데(정중선)에 있음. 한쪽으로 치우치지 않음';
  const other = OWN[OTHER[placement.side]];
  return placement.opposite === 'unknown'
    ? `${OWN[placement.side]}에 있음. ${other}은 ${UNSEEN}`
    : `${OWN[placement.side]}에만 있음. ${other}에는 없음`;
}

/** 네 시점 요청문 앞에 한 번 붙이는 읽는 법입니다. */
export const PLACEMENT_VIEW_RULE =
  '좌우는 인물 자신의 몸 기준. 정면에서는 인물의 오른쪽이 화면 왼쪽에, 후면에서는 인물의 오른쪽이 화면 오른쪽에 놓임. 어느 시점에서 머리카락이나 몸에 가려지는 위치라면 억지로 드러내지 않음.';

/**
 * 위치 하나에서 정면·좌측면·후면·우측면의 기대 모습을 뽑습니다.
 * 좌측면은 카메라가 인물의 왼쪽면을, 우측면은 오른쪽면을 보는 시점입니다.
 * 반대쪽 측면에서는 '안 보임'이 아니라 '카메라 쪽에는 없음'으로 적습니다.
 * 한쪽 장갑이나 칼집은 몸 너머로 보일 수 있어 안 보인다고 단정할 수 없기 때문입니다.
 */
export function placementByView(placement: Placement): Record<PlacementView, string> {
  if (placement.side === 'bilateral')
    return {
      front: `화면 왼쪽과 오른쪽 양쪽에 모두 있음. ${HIDDEN_OK}`,
      left: '카메라 쪽(인물의 왼쪽)에 있음',
      back: `화면 왼쪽과 오른쪽 양쪽에 모두 있음. ${HIDDEN_OK}`,
      right: '카메라 쪽(인물의 오른쪽)에 있음',
    };
  if (placement.side === 'center') {
    const flat = `화면 좌우 가운데(인물의 정중선)에 있음. 한쪽으로 치우치지 않음. ${HIDDEN_OK}`;
    const profile =
      '인물의 정중선 위에 있어 몸의 앞 또는 뒤 윤곽 쪽에 걸쳐 보임. 옆면 한가운데로 옮겨 그리지 않음';
    return { front: flat, left: profile, back: flat, right: profile };
  }
  const own = placement.side;
  const other = OTHER[own];
  const unknown = placement.opposite === 'unknown';
  const flat = (view: 'front' | 'back') =>
    unknown
      ? `${SCREEN[view][own]}(${OWN[own]})에 있음. ${SCREEN[view][other]}(${OWN[other]})은 ${UNSEEN}. ${HIDDEN_OK}`
      : `${SCREEN[view][own]}(${OWN[own]})에만 있음. ${SCREEN[view][other]}(${OWN[other]})에는 없음. ${HIDDEN_OK}`;
  const near = `카메라 쪽(${OWN[own]})에 있음`;
  const far = unknown
    ? `카메라 쪽(${OWN[other]})은 ${UNSEEN}`
    : `카메라 쪽(${OWN[other]})에는 없음. 반대편에 있는 것을 이쪽으로 옮겨 그리지 않음`;
  return {
    front: flat('front'),
    left: own === 'left' ? near : far,
    back: flat('back'),
    right: own === 'right' ? near : far,
  };
}
