import type { Costume } from '../core/costume.ts';

export function CostumeExclusions({
  draft,
  works,
  onChange,
}: {
  draft: Costume;
  works: { id: string; name: string; revision: number }[];
  onChange: (edit: (draft: Costume) => void) => void;
}) {
  const available = works.filter((w) => w.id !== draft.id);
  return (
    <section className="costume-card">
      <h2>3. 함께 쓰지 않는 변형</h2>
      <p className="costume-hint">
        동시에 사용하지 않는 변형은 별도 의상으로 저장한 뒤 연결하세요. 이 정보는 이후 조합 검사에
        사용하며, 현재 시트 요청문에 다른 변형의 디자인을 넣지 않습니다.
      </p>
      {draft.exclusions.map((exclusion, index) => (
        <fieldset key={index}>
          <legend>배타 관계 {index + 1}</legend>
          <label>
            관계가 있는 구성품
            <select
              aria-label="배타 관계 구성품"
              value={exclusion.componentId}
              onChange={(e) =>
                onChange((d) => {
                  d.exclusions[index].componentId = e.target.value;
                })
              }
            >
              {draft.components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            함께 쓰지 않는 의상
            <select
              aria-label="함께 쓰지 않는 의상"
              value={exclusion.incompatibleAssetId}
              onChange={(e) =>
                onChange((d) => {
                  const target = available.find((w) => w.id === e.target.value);
                  d.exclusions[index].incompatibleAssetId = e.target.value;
                  delete d.exclusions[index].incompatibleRevision;
                  if (target) d.exclusions[index].incompatibleName = target.name;
                })
              }
            >
              <option value="">의상을 선택하세요</option>
              {available.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          {exclusion.incompatibleAssetId &&
            !available.some((w) => w.id === exclusion.incompatibleAssetId) && (
              <p role="status">
                저장 목록에서 상대 의상을 찾지 못했습니다. 기존 연결은 유지합니다.
              </p>
            )}
          <label>
            적용 범위
            <select
              aria-label="배타 관계 버전 범위"
              value={exclusion.incompatibleRevision === undefined ? 'all' : 'version'}
              onChange={(e) =>
                onChange((d) => {
                  if (e.target.value === 'all') delete d.exclusions[index].incompatibleRevision;
                  else
                    d.exclusions[index].incompatibleRevision =
                      available.find((w) => w.id === exclusion.incompatibleAssetId)?.revision ?? 1;
                })
              }
            >
              <option value="all">상대 의상의 모든 버전</option>
              <option value="version">상대 의상의 지정 버전만</option>
            </select>
          </label>
          {exclusion.incompatibleRevision !== undefined && (
            <label>
              상대 의상 버전
              <input
                type="number"
                min="1"
                step="1"
                value={exclusion.incompatibleRevision}
                onChange={(e) =>
                  onChange((d) => {
                    d.exclusions[index].incompatibleRevision = Number(e.target.value);
                  })
                }
              />
            </label>
          )}
          <label>
            함께 쓰지 않는 이유
            <input
              value={exclusion.reason}
              onChange={(e) =>
                onChange((d) => {
                  d.exclusions[index].reason = e.target.value;
                })
              }
            />
          </label>
          <button
            onClick={() =>
              onChange((d) => {
                d.exclusions.splice(index, 1);
              })
            }
          >
            배타 관계 삭제
          </button>
        </fieldset>
      ))}
      <button
        disabled={!draft.components.length || !available.length}
        onClick={() =>
          onChange((d) => {
            d.exclusions.push({
              componentId: d.components[0].id,
              incompatibleAssetId: '',
              reason: '',
            });
          })
        }
      >
        배타 관계 추가
      </button>
      {!available.length && (
        <p className="costume-hint">먼저 상대 변형을 다른 의상으로 저장하세요.</p>
      )}
    </section>
  );
}
