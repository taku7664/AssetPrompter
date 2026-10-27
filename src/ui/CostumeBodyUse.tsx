import type { Costume } from '../core/costume.ts';
type BodyUse = Extract<Costume['constraints'][number]['value'], { kind: 'body_use' }>;

export function CostumeBodyUse({
  value,
  onChange,
}: {
  value: BodyUse;
  onChange: (value: BodyUse) => void;
}) {
  return (
    <fieldset>
      <legend>신체와 연결할 사용 관계</legend>
      <p className="costume-hint">
        착용자와 신체 부위를 따로 적으세요. 좌우는 화면이 아니라 그 인물 자신의 좌우입니다. 얼굴이나
        체형을 의상에서 새로 정하지 않습니다.
      </p>
      <label>
        착용자
        <input
          placeholder="예: 인물 A"
          value={value.wearer}
          onChange={(e) => onChange({ ...value, wearer: e.target.value })}
        />
      </label>
      <label>
        신체 부위
        <input
          placeholder="예: 손, 어깨, 허리"
          value={value.bodyPart}
          onChange={(e) => onChange({ ...value, bodyPart: e.target.value })}
        />
      </label>
      <label>
        사용 관계의 해부학적 좌우
        <select
          aria-label="사용 관계의 해부학적 좌우"
          value={value.side}
          onChange={(e) => onChange({ ...value, side: e.target.value as BodyUse['side'] })}
        >
          {Object.entries({
            unknown: '미확정',
            left: '왼쪽',
            right: '오른쪽',
            bilateral: '양쪽',
            center: '중앙',
            none: '좌우 구분 없음',
          }).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        신체 부위와의 관계
        <input
          placeholder="예: 손으로 잡음, 어깨에 걸침"
          value={value.relation}
          onChange={(e) => onChange({ ...value, relation: e.target.value })}
        />
      </label>
    </fieldset>
  );
}
