import type { Tag } from '../core/model.ts';
import { GROUPS } from '../core/groups.ts';

export function TagDetails({ tag, onChange }: { tag: Tag; onChange: (next: Tag) => void }) {
  return (
    <div className="detail-form">
      <label>
        태그
        <input
          aria-label="태그"
          value={tag.text}
          onChange={(event) => {
            if (event.target.value.trim()) onChange({ ...tag, text: event.target.value });
          }}
        />
      </label>
      <label>
        한국어 표시
        <input
          aria-label="한국어 표시"
          value={tag.ko}
          onChange={(event) => onChange({ ...tag, ko: event.target.value })}
        />
      </label>
      <div className="form-row">
        <label>
          그룹
          <select
            aria-label="그룹"
            value={tag.group}
            onChange={(event) => onChange({ ...tag, group: event.target.value as Tag['group'] })}
          >
            {GROUPS.map((group) => (
              <option key={group.id} value={group.id}>
                {group.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          슬롯
          <input
            aria-label="슬롯"
            placeholder="예: haircolor"
            value={tag.slot}
            onChange={(event) => onChange({ ...tag, slot: event.target.value })}
          />
        </label>
      </div>
      <label className="check-label">
        <input
          type="checkbox"
          checked={tag.required}
          onChange={(event) => onChange({ ...tag, required: event.target.checked })}
        />
        필수 조건
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          checked={tag.multiple}
          onChange={(event) => onChange({ ...tag, multiple: event.target.checked })}
        />
        이 슬롯의 여러 값을 함께 사용
      </label>
      <label>
        보완 설명
        <textarea
          aria-label="보완 설명"
          rows={3}
          value={tag.notes}
          onChange={(event) => onChange({ ...tag, notes: event.target.value })}
        />
      </label>
      <details>
        <summary>개수·좌우·부착과 수치</summary>
        <div className="detail-form">
          <div className="form-row">
            <label>
              개수
              <input
                type="number"
                min="0"
                step="1"
                value={tag.details.count ?? ''}
                placeholder="미확정"
                onChange={(event) =>
                  onChange({
                    ...tag,
                    details: {
                      ...tag.details,
                      count:
                        event.target.value === ''
                          ? null
                          : Math.max(0, Math.floor(Number(event.target.value))),
                    },
                  })
                }
              />
            </label>
            <label>
              해부학적 좌우
              <select
                aria-label="해부학적 좌우"
                value={tag.details.side}
                onChange={(event) =>
                  onChange({
                    ...tag,
                    details: { ...tag.details, side: event.target.value as Tag['details']['side'] },
                  })
                }
              >
                <option value="unknown">미확정</option>
                <option value="left">왼쪽</option>
                <option value="right">오른쪽</option>
                <option value="pair">좌우 한 쌍</option>
              </select>
            </label>
          </div>
          <label>
            부착 위치
            <input
              value={tag.details.attachment}
              onChange={(event) =>
                onChange({ ...tag, details: { ...tag.details, attachment: event.target.value } })
              }
            />
          </label>
          <div className="form-row">
            <label>
              수치
              <input
                type="number"
                step="any"
                placeholder="미확정"
                value={tag.details.value ?? ''}
                onChange={(event) =>
                  onChange({
                    ...tag,
                    details: {
                      ...tag.details,
                      value: event.target.value === '' ? null : Number(event.target.value),
                    },
                  })
                }
              />
            </label>
            <label>
              단위
              <input
                value={tag.details.unit}
                onChange={(event) =>
                  onChange({ ...tag, details: { ...tag.details, unit: event.target.value } })
                }
              />
            </label>
          </div>
        </div>
      </details>
      <p className="muted">
        출처: {tag.source.kind === 'manual' ? '직접 입력·편집' : '외부 추출 초안'}
      </p>
    </div>
  );
}
