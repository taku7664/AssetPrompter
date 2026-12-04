import type { Scene, SceneChange } from '../core/scene.ts';
import type { SceneSources, SceneAssetSource } from '../core/scene-sources.ts';
import type { CharacterField } from '../core/character.ts';
import type { Costume } from '../core/costume.ts';
import { CostumeBodyUse } from './CostumeBodyUse.tsx';
import { placementLine } from '../core/placement.ts';

type CharacterValue = Extract<SceneChange, { kind: 'character_value' }>['value'];
type CostumeValue = Costume['constraints'][number]['value'];
const kinds = {
  count: '개수',
  side: '좌우',
  layer: '레이어',
  attachment: '결합',
  use: '사용 관계',
  body_use: '신체 사용 관계',
  color: '색',
  material: '재질',
  design: '구조·디자인 유지',
};
const sides = {
  unknown: '미확정',
  left: '왼쪽',
  right: '오른쪽',
  bilateral: '양쪽',
  center: '중앙',
  none: '좌우 구분 없음',
};
const layers = { over: '위', under: '아래', inside: '안', outside: '밖' };
const numberInput = (value: string) => (value === '' ? NaN : Number(value));
const numberText = (value: number) => (Number.isFinite(value) ? value : '');
function characterText(value: CharacterField['original']): string {
  if (value.state === 'value') return String(value.value);
  if (value.state === 'range') return `${value.min} ~ ${value.max}`;
  if (value.state === 'unknown') return `미확정: ${value.reason}`;
  return value.state === 'absent' ? '없음' : '미입력';
}
function baseline(source: Extract<SceneAssetSource, { kind: 'character' }>, field: CharacterField) {
  const accepted = field.candidates.find((c) => c.id === field.acceptedId);
  return accepted &&
    !(accepted.kind === 'inferred' && !source.draft.character.options.includeAcceptedEstimates)
    ? accepted.value
    : field.original;
}
function costumeText(value: CostumeValue, draft: Costume): string {
  if ('value' in value) return value.value;
  if (value.kind === 'count') return `${value.count}개`;
  if (value.kind === 'side')
    return value.opposite && (value.side === 'left' || value.side === 'right')
      ? placementLine({ side: value.side, opposite: value.opposite })
      : sides[value.side];
  if (value.kind === 'body_use')
    return `${value.wearer} · ${value.bodyPart} · ${sides[value.side]} · ${value.relation}`;
  const target = draft.components.find((c) => c.id === value.otherId)?.name ?? value.otherId;
  return `${target} · ${value.kind === 'layer' ? layers[value.relation] : value.relation}`;
}

function CharacterChangeValue({
  value,
  update,
}: {
  value: CharacterValue;
  update: (value: CharacterValue) => void;
}) {
  const type = value.state === 'value' ? typeof value.value : value.state;
  return (
    <>
      <label>
        이번 값의 종류
        <select
          aria-label="이번 값의 종류"
          value={type}
          onChange={(e) => {
            const next = e.target.value;
            update(
              next === 'range'
                ? { state: 'range', min: 0, max: 0 }
                : next === 'absent'
                  ? { state: 'absent' }
                  : {
                      state: 'value',
                      value: next === 'number' ? 0 : next === 'boolean' ? false : '',
                    },
            );
          }}
        >
          <option value="string">설명</option>
          <option value="number">숫자</option>
          <option value="boolean">켜짐·꺼짐</option>
          <option value="range">수치 범위</option>
          <option value="absent">없도록 변경</option>
        </select>
      </label>
      {value.state === 'value' && (
        <label>
          이번 값
          {typeof value.value === 'boolean' ? (
            <select
              aria-label="이번 값"
              value={String(value.value)}
              onChange={(e) => update({ state: 'value', value: e.target.value === 'true' })}
            >
              <option value="true">켜짐(true)</option>
              <option value="false">꺼짐(false)</option>
            </select>
          ) : (
            <input
              aria-label="이번 값"
              type={typeof value.value === 'number' ? 'number' : 'text'}
              step="any"
              value={typeof value.value === 'number' ? numberText(value.value) : value.value}
              onChange={(e) =>
                update({
                  state: 'value',
                  value:
                    typeof value.value === 'number' ? numberInput(e.target.value) : e.target.value,
                })
              }
            />
          )}
        </label>
      )}
      {value.state === 'range' &&
        (['min', 'max'] as const).map((key) => (
          <label key={key}>
            {key === 'min' ? '이번 최솟값' : '이번 최댓값'}
            <input
              type="number"
              step="any"
              value={numberText(value[key])}
              onChange={(e) => update({ ...value, [key]: numberInput(e.target.value) })}
            />
          </label>
        ))}
    </>
  );
}

function CostumeChangeValue({
  value,
  draft,
  update,
}: {
  value: CostumeValue;
  draft: Costume;
  update: (value: CostumeValue) => void;
}) {
  return (
    <>
      {value.kind === 'count' && (
        <label>
          이번 총개수
          <input
            type="number"
            min="1"
            step="1"
            value={numberText(value.count)}
            onChange={(e) => update({ ...value, count: numberInput(e.target.value) })}
          />
        </label>
      )}
      {value.kind === 'side' && (
        <label>
          이번 해부학적 좌우
          <select
            aria-label="이번 해부학적 좌우"
            value={value.side}
            onChange={(e) => {
              const side = e.target.value as typeof value.side;
              // 한쪽이 아닌 위치로 바꾸면 반대쪽 설정을 함께 지웁니다.
              update({
                kind: 'side',
                side,
                ...((side === 'left' || side === 'right') && value.opposite
                  ? { opposite: value.opposite }
                  : {}),
              });
            }}
          >
            {Object.entries(sides).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {value.kind === 'side' && (value.side === 'left' || value.side === 'right') && (
        <label>
          이번 반대쪽
          <select
            aria-label="이번 반대쪽"
            value={value.opposite ?? ''}
            onChange={(e) => {
              const opposite = e.target.value as '' | 'absent' | 'unknown';
              update({ kind: 'side', side: value.side, ...(opposite ? { opposite } : {}) });
            }}
          >
            <option value="">적지 않음 (좌우만 전달)</option>
            <option value="absent">반대쪽에는 없음</option>
            <option value="unknown">원본에서 볼 수 없었음 (없다고 단정하지 않음)</option>
          </select>
        </label>
      )}
      {'otherId' in value && (
        <label>
          이번 관계 대상
          <select
            aria-label="이번 관계 대상"
            value={value.otherId}
            onChange={(e) => update({ ...value, otherId: e.target.value })}
          >
            {draft.components.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {value.kind === 'layer' && (
        <label>
          이번 레이어
          <select
            aria-label="이번 레이어"
            value={value.relation}
            onChange={(e) =>
              update({ ...value, relation: e.target.value as typeof value.relation })
            }
          >
            {Object.entries(layers).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {(value.kind === 'attachment' || value.kind === 'use') && (
        <label>
          이번 결합·사용 관계
          <input
            value={value.relation}
            onChange={(e) => update({ ...value, relation: e.target.value })}
          />
        </label>
      )}
      {value.kind === 'body_use' && <CostumeBodyUse value={value} onChange={update} />}
      {'value' in value && (
        <label>
          이번 값
          <input
            aria-label="이번 값"
            value={value.value}
            onChange={(e) => update({ ...value, value: e.target.value })}
          />
        </label>
      )}
    </>
  );
}

/** 변경은 조합 초안에만 보관하고 선택한 기준 자산의 값을 함께 보여 줍니다. */
export function SceneChanges({
  draft,
  sources,
  change,
}: {
  draft: Scene;
  sources: SceneSources;
  change: (edit: (next: Scene) => void) => void;
}) {
  const selections = draft.mode === 'original_trial' ? (draft.originalAssets ?? []) : draft.assets;
  const sourceFor = (selectionId: string) => {
    const selected = selections.find((a) => a.id === selectionId);
    return sources.assets.find(
      (a) =>
        a.kind === selected?.kind &&
        a.assetId === selected.assetId &&
        a.revision === selected.revision &&
        (!('runId' in selected) || a.runId === selected.runId),
    );
  };
  const add = (value: SceneChange) =>
    change((n) => {
      n.changes = [...(n.changes ?? []), value];
    });
  const changes = draft.changes ?? [];
  return (
    <section className="costume-card">
      <h2>이번 작업에서 바꿀 조건</h2>
      <p className="costume-hint">
        원래 기준 자료는 그대로 둡니다. 변경은 이번 장면에만 적용하며 참조 이미지의 같은 특징보다
        우선하도록 요청합니다. 실제 이미지가 그대로 따르는지는 결과를 검수해야 합니다.
      </p>
      {!selections.length && <p>먼저 캐릭터 또는 의상 기준을 선택하세요.</p>}
      {selections.map((pick) => {
        const source = sourceFor(pick.id);
        if (!source)
          return (
            <p role="alert" key={pick.id}>
              변경할 기준 자료를 찾지 못했습니다: {pick.assetId}
            </p>
          );
        const title = `${source.name} · v${pick.revision} · ${draft.subjects.find((s) => s.id === pick.subjectId)?.name ?? '대상 없음'}`;
        return (
          <details key={pick.id}>
            <summary>{title}의 변경 추가</summary>
            {source.kind === 'character' ? (
              <label>
                변경할 캐릭터 항목
                <select
                  aria-label={`${title} 변경할 캐릭터 항목`}
                  value=""
                  onChange={(e) => {
                    const field = source.draft.character.fields.find(
                      (f) => f.id === e.target.value,
                    );
                    if (!field) return;
                    const value = baseline(source, field);
                    add({
                      id: crypto.randomUUID(),
                      selectionId: pick.id,
                      kind: 'character_value',
                      fieldId: field.id,
                      value:
                        value.state === 'unknown' || value.state === 'empty'
                          ? { state: 'value', value: '' }
                          : structuredClone(value),
                      reason: '',
                    });
                  }}
                >
                  <option value="">항목을 선택하세요</option>
                  {source.draft.character.fields
                    .filter((f) => f.section !== '출력' && f.section !== '참조')
                    .map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        disabled={changes.some(
                          (c) =>
                            c.selectionId === pick.id &&
                            c.kind === 'character_value' &&
                            c.fieldId === f.id,
                        )}
                      >
                        {f.label} · {f.scope}
                      </option>
                    ))}
                </select>
              </label>
            ) : (
              <>
                <label>
                  변경할 의상 조건
                  <select
                    aria-label={`${title} 변경할 의상 조건`}
                    value=""
                    onChange={(e) => {
                      const condition = source.draft.constraints.find(
                        (c) => c.id === e.target.value,
                      );
                      if (condition)
                        add({
                          id: crypto.randomUUID(),
                          selectionId: pick.id,
                          kind: 'costume_value',
                          constraintId: condition.id,
                          value: structuredClone(condition.value),
                          reason: '',
                        });
                    }}
                  >
                    <option value="">조건을 선택하세요</option>
                    {source.draft.constraints.map((c) => (
                      <option
                        key={c.id}
                        value={c.id}
                        disabled={changes.some(
                          (v) =>
                            v.selectionId === pick.id &&
                            ((v.kind === 'costume_value' && v.constraintId === c.id) ||
                              (v.kind === 'exclude_component' && v.componentId === c.targetId)),
                        )}
                      >
                        {source.draft.components.find((p) => p.id === c.targetId)?.name} ·{' '}
                        {kinds[c.value.kind]} · {costumeText(c.value, source.draft)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  이번 장면에서 제외할 구성품
                  <select
                    aria-label={`${title} 제외할 구성품`}
                    value=""
                    onChange={(e) => {
                      if (e.target.value)
                        add({
                          id: crypto.randomUUID(),
                          selectionId: pick.id,
                          kind: 'exclude_component',
                          componentId: e.target.value,
                          reason: '',
                        });
                    }}
                  >
                    <option value="">구성품을 선택하세요</option>
                    {source.draft.components.map((c) => (
                      <option
                        key={c.id}
                        value={c.id}
                        disabled={changes.some(
                          (v) =>
                            v.selectionId === pick.id &&
                            ((v.kind === 'exclude_component' && v.componentId === c.id) ||
                              (v.kind === 'costume_value' &&
                                source.draft.constraints.find((item) => item.id === v.constraintId)
                                  ?.targetId === c.id)),
                        )}
                      >
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </details>
        );
      })}
      {changes.map((item, index) => {
        const source = sourceFor(item.selectionId);
        const field =
          source?.kind === 'character' && item.kind === 'character_value'
            ? source.draft.character.fields.find((f) => f.id === item.fieldId)
            : undefined;
        const condition =
          source?.kind === 'costume' && item.kind === 'costume_value'
            ? source.draft.constraints.find((c) => c.id === item.constraintId)
            : undefined;
        const component =
          source?.kind === 'costume'
            ? source.draft.components.find(
                (c) =>
                  c.id ===
                  (item.kind === 'exclude_component' ? item.componentId : condition?.targetId),
              )
            : undefined;
        const title =
          field?.label ??
          (component
            ? `${component.name}${condition ? ` · ${kinds[condition.value.kind]}` : ' 제외'}`
            : '기준 항목 없음');
        const update = (next: SceneChange) =>
          change((n) => {
            n.changes![index] = next;
          });
        return (
          <fieldset key={item.id}>
            <legend>
              변경 {index + 1} · {title}
            </legend>
            <p>
              {source?.name ?? '자료 없음'} ·{' '}
              {draft.subjects.find(
                (s) => s.id === selections.find((a) => a.id === item.selectionId)?.subjectId,
              )?.name ?? '대상 없음'}
            </p>
            {field && source?.kind === 'character' && (
              <>
                <p>
                  원본 관찰값: {characterText(field.original)} {field.unit}
                </p>
                <p>
                  선택한 기준값: {characterText(baseline(source, field))} {field.unit} · 범위:{' '}
                  {field.scope}
                </p>
                {field.derived && (
                  <p className="costume-hint">
                    계산 관계가 있는 항목입니다. 기초 수치를 바꿨다면 관련 비율도 확인하세요.
                  </p>
                )}
              </>
            )}
            {condition && source?.kind === 'costume' && (
              <p>
                선택한 기준값: {costumeText(condition.value, source.draft)}
                {condition.required ? ' · 필수 조건 유지' : ''}
              </p>
            )}
            {item.kind === 'character_value' && (
              <CharacterChangeValue
                value={item.value}
                update={(value) => update({ ...item, value })}
              />
            )}
            {item.kind === 'costume_value' && source?.kind === 'costume' && (
              <CostumeChangeValue
                draft={source.draft}
                value={item.value}
                update={(value) => update({ ...item, value })}
              />
            )}
            {item.kind === 'exclude_component' && (
              <p>
                참조 이미지에 있어도 이번 장면에서는 이 구성품을 착용하거나 사용하지 않도록
                요청합니다. 연결된 다른 구성품의 관계가 남으면 미리보기에서 알립니다.
              </p>
            )}
            <label>
              변경 이유
              <input
                aria-label={`변경 ${index + 1} 이유`}
                value={item.reason}
                onChange={(e) => update({ ...item, reason: e.target.value })}
                placeholder="이번 장면에서 바꾸는 이유를 적으세요"
              />
            </label>
            <button
              onClick={() =>
                change((n) => {
                  n.changes!.splice(index, 1);
                })
              }
            >
              변경 {index + 1} 취소
            </button>
          </fieldset>
        );
      })}
    </section>
  );
}
