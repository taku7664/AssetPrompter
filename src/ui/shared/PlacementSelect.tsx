import { useId } from 'react';
import {
  PLACEMENT_VIEWS,
  placementByView,
  placementLabel,
  type Placement,
} from '../../core/placement.ts';
import { VIEW_LABELS } from '../../core/character.ts';

const choices: Placement[] = [
  { side: 'left', opposite: 'absent' },
  { side: 'right', opposite: 'absent' },
  { side: 'center' },
];

/**
 * 인물 자신의 몸 기준 위치를 고릅니다. 고르지 않으면 양쪽(대칭)으로 보고 따로 적지 않습니다.
 * custom은 이 칸으로 나타낼 수 없는 값이 이미 저장돼 있을 때 그 값을 보여 주는 이름입니다.
 */
export function PlacementSelect({
  label,
  value,
  onChange,
  allowUnset = true,
  custom,
  showViews = true,
}: {
  label: string;
  value: Placement | undefined;
  onChange: (value: Placement | undefined) => void;
  allowUnset?: boolean;
  custom?: string;
  showViews?: boolean;
}) {
  const hintId = useId();
  const oneSided = value?.side === 'left' || value?.side === 'right';
  const byView = value && !custom ? placementByView(value) : null;
  return (
    <div className="placement-select">
      <label>
        {label}
        <select
          aria-describedby={byView && showViews ? hintId : undefined}
          value={custom ? 'custom' : (value?.side ?? '')}
          onChange={(e) => {
            const side = e.target.value;
            if (side === 'custom') return;
            if (!side) return onChange(undefined);
            if (side === 'center') return onChange({ side });
            // 좌우만 바꿀 때는 반대쪽을 확인했는지 여부를 그대로 둡니다.
            onChange({
              side: side as 'left' | 'right',
              opposite: (oneSided && value?.opposite) || 'absent',
            });
          }}
        >
          {custom && <option value="custom">{custom}</option>}
          {allowUnset && <option value="">양쪽 (대칭) · 따로 적지 않음</option>}
          {choices.map((choice) => (
            <option key={choice.side} value={choice.side}>
              {placementLabel(choice)}
            </option>
          ))}
        </select>
      </label>
      {oneSided && !custom && (
        <label className="placement-opposite">
          <input
            type="checkbox"
            checked={value.opposite === 'unknown'}
            onChange={(e) =>
              onChange({ side: value.side, opposite: e.target.checked ? 'unknown' : 'absent' })
            }
          />
          반대쪽은 원본에서 볼 수 없었음 (없다고 단정하지 않음)
        </label>
      )}
      {byView && showViews && (
        <ul className="placement-views" id={hintId}>
          {PLACEMENT_VIEWS.map((view) => (
            <li key={view}>
              <strong>{VIEW_LABELS[view]}</strong> {byView[view]}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
