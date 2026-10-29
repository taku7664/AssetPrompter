import { useState } from 'react';
import {
  CHARACTER_SECTIONS,
  type CharacterDocument,
  type CharacterField,
} from '../core/character.ts';

type Value = CharacterField['original'];
type Evidence = CharacterField['evidence'];
type Candidate = CharacterField['candidates'][number];

function ValueEditor({
  value,
  onChange,
  prefix = '',
}: {
  value: Value;
  onChange: (value: Value) => void;
  prefix?: string;
}) {
  const type = value.state === 'value' ? typeof value.value : 'string';
  return (
    <div className="character-value-editor">
      <label>
        {prefix}값 상태
        <select
          aria-label={`${prefix}값 상태`}
          value={value.state}
          onChange={(e) => {
            const state = e.target.value;
            onChange(
              state === 'value'
                ? { state, value: '' }
                : state === 'range'
                  ? { state, min: 0, max: 0 }
                  : state === 'unknown'
                    ? { state, reason: '' }
                    : { state: state as 'empty' | 'absent' },
            );
          }}
        >
          <option value="empty">미입력</option>
          <option value="value">값 있음</option>
          <option value="range">수치 범위</option>
          <option value="absent">없음 확인</option>
          <option value="unknown">미확정</option>
        </select>
      </label>
      {value.state === 'value' && (
        <>
          <label>
            {prefix}값 종류
            <select
              aria-label={`${prefix}값 종류`}
              value={type}
              onChange={(e) =>
                onChange({
                  state: 'value',
                  value:
                    e.target.value === 'number' ? 0 : e.target.value === 'boolean' ? false : '',
                })
              }
            >
              <option value="string">설명</option>
              <option value="number">숫자</option>
              <option value="boolean">켜짐·꺼짐</option>
            </select>
          </label>
          <label>
            {prefix}값
            {type === 'boolean' ? (
              <select
                aria-label={`${prefix}값`}
                value={String(value.value)}
                onChange={(e) => onChange({ state: 'value', value: e.target.value === 'true' })}
              >
                <option value="false">꺼짐(false)</option>
                <option value="true">켜짐(true)</option>
              </select>
            ) : (
              <input
                aria-label={`${prefix}값`}
                type={type === 'number' ? 'number' : 'text'}
                step="any"
                value={
                  typeof value.value === 'number' && !Number.isFinite(value.value)
                    ? ''
                    : String(value.value)
                }
                onChange={(e) =>
                  onChange({
                    state: 'value',
                    value:
                      type === 'number'
                        ? e.target.value === ''
                          ? NaN
                          : Number(e.target.value)
                        : e.target.value,
                  })
                }
              />
            )}
          </label>
        </>
      )}
      {value.state === 'range' && (
        <div className="character-two">
          {(['min', 'max'] as const).map((key, i) => (
            <label key={key}>
              {prefix}
              {i ? '최댓값' : '최솟값'}
              <input
                aria-label={`${prefix}${i ? '최댓값' : '최솟값'}`}
                type="number"
                step="any"
                value={Number.isFinite(value[key]) ? value[key] : ''}
                onChange={(e) =>
                  onChange({
                    ...value,
                    [key]: e.target.value === '' ? NaN : Number(e.target.value),
                  })
                }
              />
            </label>
          ))}
        </div>
      )}
      {value.state === 'unknown' && (
        <label>
          {prefix}확인할 수 없는 이유
          <input
            value={value.reason}
            onChange={(e) => onChange({ state: 'unknown', reason: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}

function EvidenceEditor({
  value,
  images,
  onChange,
  prefix,
}: {
  value: Evidence;
  images: CharacterDocument['images'];
  onChange: (value: Evidence) => void;
  prefix: string;
}) {
  return (
    <div className="character-evidence">
      <strong>{prefix}근거 이미지와 영역</strong>
      {value.map((evidence, index) => (
        <div className="character-evidence-row" key={index}>
          <label>
            {prefix}근거 {index + 1}
            <select
              aria-label={`${prefix}근거 ${index + 1}`}
              value={evidence.imageId}
              onChange={(e) =>
                onChange(value.map((v, i) => (i === index ? { ...v, imageId: e.target.value } : v)))
              }
            >
              <option value="">이미지 선택</option>
              {images.map((img, i) => (
                <option key={img.id} value={img.id}>
                  {i + 1}. {img.role}
                </option>
              ))}
            </select>
          </label>
          <label>
            {prefix}영역 {index + 1}
            <input
              value={evidence.region}
              placeholder="예: 왼쪽 머리 묶음의 연결점"
              onChange={(e) =>
                onChange(value.map((v, i) => (i === index ? { ...v, region: e.target.value } : v)))
              }
            />
          </label>
          <button onClick={() => onChange(value.filter((_, i) => i !== index))}>근거 제외</button>
        </div>
      ))}
      <button
        disabled={!images.length}
        onClick={() => onChange([...value, { imageId: images[0].id, region: '' }])}
      >
        {prefix}근거 추가
      </button>
    </div>
  );
}

function CandidateEditor({
  field,
  images,
  update,
  proposeEstimates,
  onPending,
}: {
  field: CharacterField;
  images: CharacterDocument['images'];
  update: (edit: (f: CharacterField) => void) => void;
  proposeEstimates: boolean;
  onPending: (pending: boolean) => void;
}) {
  const [editing, storeEditing] = useState<Candidate | null>(null);
  const setEditing = (value: Candidate | null) => {
    storeEditing(value);
    onPending(value !== null);
  };
  const [error, setError] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const prompt =
    showPrompt && proposeEstimates && ['unknown', 'empty'].includes(field.original.state)
      ? `첨부 이미지에서 다음 항목의 추정 후보를 제안하세요.\n항목: ${field.label}\n적용 범위: ${field.scope}\n확인할 수 없는 이유: ${field.original.state === 'unknown' ? field.original.reason : '미입력: 추정 대상을 사용자가 직접 선택함'}\n${images.map((img, i) => `이미지 ${i + 1}: ${img.role}; 제외: ${img.ignore || '지정 없음'}`).join('\n')}\n값 또는 범위, 근거 이미지 번호와 영역, 추정 이유와 남은 불확실성을 구분하세요. 근거가 없으면 미확정으로 남기고 새 설정은 별도 제안하세요. 확인된 다른 특징은 바꾸지 마세요. 네 시점이 공유할 하나의 구조로 제안하세요. 채택 여부는 사용자가 정합니다.`
      : '';
  const kindLabels = { inferred: '추정', designed: '새 설정', specified: '직접 지정' };
  const valueText = (v: Value) =>
    v.state === 'value'
      ? String(v.value)
      : v.state === 'range'
        ? `${v.min}~${v.max}`
        : v.state === 'absent'
          ? '없음'
          : '미완성';
  function add() {
    if (!editing) return;
    if (!editing.reason.trim()) {
      setError('근거 또는 지정 이유를 적으세요.');
      return;
    }
    const v = editing.value;
    if (
      v.state === 'unknown' ||
      v.state === 'empty' ||
      (v.state === 'value' &&
        ((typeof v.value === 'string' && !v.value.trim()) ||
          (typeof v.value === 'number' && !Number.isFinite(v.value)))) ||
      (v.state === 'range' && (!Number.isFinite(v.min) || !Number.isFinite(v.max) || v.min > v.max))
    ) {
      setError('후보 값이나 범위를 완성하세요.');
      return;
    }
    if (editing.kind === 'inferred' && !editing.evidence.length) {
      setError('추정 근거 이미지를 연결하세요. 근거가 없으면 새 설정이나 직접 지정을 선택하세요.');
      return;
    }
    if (editing.evidence.some((e) => !images.some((i) => i.id === e.imageId) || !e.region.trim())) {
      setError('연결한 근거 이미지와 영역을 확인하세요.');
      return;
    }
    const candidate = { ...editing, id: crypto.randomUUID() };
    if (candidate.source)
      candidate.source = { ...candidate.source, recordedAt: new Date().toISOString() };
    update((f) => {
      f.candidates.push(candidate);
    });
    setEditing(null);
    setError('');
  }
  return (
    <details className="character-subdetails">
      <summary>추정·새 설정·직접 지정 후보 ({field.candidates.length})</summary>
      <p className="muted">원본은 유지합니다. 후보를 저장한 뒤 채택해야 이번 제작에 적용됩니다.</p>
      <button
        disabled={
          !proposeEstimates ||
          !['unknown', 'empty'].includes(field.original.state) ||
          !images.length
        }
        onClick={() => {
          setShowPrompt(true);
        }}
      >
        이 항목의 추정 요청문 만들기
      </button>
      {prompt && (
        <label>
          추정 요청문
          <textarea aria-label="추정 요청문" readOnly value={prompt} rows={8} />
          <small>등록한 이미지 순서대로 외부 서비스에 첨부하고 요청문을 제출하세요.</small>
        </label>
      )}
      <div className="candidate-list">
        {field.candidates.map((c) => (
          <article
            key={c.id}
            className={`candidate-card ${field.acceptedId === c.id ? 'accepted' : ''}`}
          >
            <strong>
              {kindLabels[c.kind]} · {valueText(c.value)}
            </strong>
            <p>{c.reason}</p>
            {c.source && (
              <details className="candidate-source">
                <summary>보관한 외부 응답 원문</summary>
                <p>
                  {c.source.service || '서비스 미기록'} · {c.source.recordedAt}
                </p>
                <pre>{c.source.raw}</pre>
                <details>
                  <summary>보관한 요청문</summary>
                  <pre>{c.source.request || '요청문 미기록'}</pre>
                </details>
              </details>
            )}
            <small>
              {c.evidence
                .map(
                  (e) =>
                    `${images.find((i) => i.id === e.imageId)?.role ?? '연결 없음'} · ${e.region}`,
                )
                .join(' / ')}
            </small>
            <div className="character-inline">
              <button
                aria-pressed={field.acceptedId === c.id}
                onClick={() =>
                  update((f) => {
                    f.acceptedId = f.acceptedId === c.id ? null : c.id;
                  })
                }
              >
                {field.acceptedId === c.id ? '채택 해제' : '이 후보 채택'}
              </button>
              <button
                onClick={() => {
                  setEditing(structuredClone(c));
                  setError('');
                }}
              >
                수정안 만들기
              </button>
            </div>
          </article>
        ))}
      </div>
      <button
        onClick={() => {
          setEditing({
            id: crypto.randomUUID(),
            kind: 'inferred',
            value: { state: 'value', value: '' },
            reason: '',
            evidence: [],
          });
          setError('');
        }}
      >
        후보 작성
      </button>
      {editing && (
        <div className="candidate-form">
          <label>
            후보 종류
            <select
              aria-label="후보 종류"
              value={editing.kind}
              onChange={(e) =>
                setEditing({ ...editing, kind: e.target.value as Candidate['kind'] })
              }
            >
              <option value="inferred">근거를 바탕으로 추정</option>
              <option value="designed">새 설정 제안</option>
              <option value="specified">사용자 직접 지정</option>
            </select>
          </label>
          <ValueEditor
            prefix="후보 "
            value={editing.value}
            onChange={(value) => setEditing({ ...editing, value })}
          />
          <label>
            후보 근거·지정 이유
            <textarea
              value={editing.reason}
              onChange={(e) => setEditing({ ...editing, reason: e.target.value })}
            />
          </label>
          <EvidenceEditor
            prefix="후보 "
            value={editing.evidence}
            images={images}
            onChange={(evidence) => setEditing({ ...editing, evidence })}
          />
          <details className="character-subdetails">
            <summary>외부 응답 원문 보관</summary>
            <p className="muted">
              응답을 그대로 붙여 넣으세요. 위 후보 값과 별도로 저장하며 생성 입력에는 보내지
              않습니다.
            </p>
            <label>
              외부 서비스·모델
              <input
                value={editing.source?.service ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    source: {
                      ...(editing.source ?? { raw: '', request: '', service: '', recordedAt: '' }),
                      service: e.target.value,
                    },
                  })
                }
              />
            </label>
            <label>
              외부 응답 원문
              <textarea
                rows={8}
                value={editing.source?.raw ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    source: {
                      ...(editing.source ?? { raw: '', request: '', service: '', recordedAt: '' }),
                      raw: e.target.value,
                    },
                  })
                }
              />
            </label>
            <label>
              실제로 보낸 요청문
              <textarea
                rows={5}
                value={editing.source?.request ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    source: {
                      ...(editing.source ?? { raw: '', request: '', service: '', recordedAt: '' }),
                      request: e.target.value,
                    },
                  })
                }
              />
            </label>
          </details>
          {error && (
            <p role="alert" className="warning-text">
              {error}
            </p>
          )}
          <div className="character-inline">
            <button onClick={add}>후보 보관</button>
            <button onClick={() => setEditing(null)}>후보 작성 취소</button>
          </div>
        </div>
      )}
    </details>
  );
}

export function CharacterFieldEditor({
  field: f,
  document,
  update,
  remove,
  onPending,
  expanded,
  onExpanded,
}: {
  field: CharacterField;
  document: CharacterDocument;
  update: (edit: (f: CharacterField) => void) => void;
  remove: () => void;
  onPending: (pending: boolean) => void;
  expanded?: boolean;
  onExpanded?: (open: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  return (
    <details
      className="character-details"
      open={expanded ?? true}
      onToggle={(e) => onExpanded?.(e.currentTarget.open)}
    >
      <summary>
        {f.label || '이름 없는 항목'}
        <span>
          {f.acceptedId ? '후보 채택 · ' : ''}
          {f.included ? '포함' : '제외'}
        </span>
      </summary>
      <div className="character-field-body">
        <label>
          항목 이름
          <input
            value={f.label}
            onChange={(e) =>
              update((n) => {
                n.label = e.target.value;
              })
            }
          />
        </label>
        <div className="character-two">
          <label>
            구역
            <select
              aria-label="구역"
              value={f.section}
              onChange={(e) =>
                update((n) => {
                  n.section = e.target.value as CharacterField['section'];
                })
              }
            >
              {CHARACTER_SECTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            적용 범위
            <input
              value={f.scope}
              onChange={(e) =>
                update((n) => {
                  n.scope = e.target.value;
                })
              }
            />
          </label>
        </div>
        <strong className="character-original-label">원본에서 확인한 정보</strong>
        <ValueEditor
          value={f.original}
          onChange={(value) =>
            update((n) => {
              n.original = value;
            })
          }
        />
        {f.original.state === 'unknown' && (
          <label>
            이번 처리 방침
            <input
              value={f.unresolvedAction}
              onChange={(e) =>
                update((n) => {
                  n.unresolvedAction = e.target.value;
                })
              }
            />
          </label>
        )}
        <label>
          단위
          <input
            value={f.unit}
            onChange={(e) =>
              update((n) => {
                n.unit = e.target.value;
              })
            }
          />
        </label>
        <div className="character-flags">
          {(['included', 'required', 'critical'] as const).map((k, i) => (
            <label key={k} className="check-label">
              <input
                type="checkbox"
                checked={f[k]}
                onChange={(e) =>
                  update((n) => {
                    n[k] = e.target.checked;
                  })
                }
              />
              {['이번 입력에 포함', '필수', '핵심 유지'][i]}
            </label>
          ))}
        </div>
        <details className="character-subdetails">
          <summary>전달 방식·원본 근거·계산 관계</summary>
          <label>
            전달 방식
            <select
              aria-label="전달 방식"
              value={f.delivery}
              onChange={(e) =>
                update((n) => {
                  n.delivery = e.target.value as CharacterField['delivery'];
                })
              }
            >
              <option value="text">텍스트·수치</option>
              <option value="image">이미지</option>
              <option value="both">이미지와 텍스트·수치</option>
            </select>
          </label>
          <EvidenceEditor
            prefix="원본 "
            value={f.evidence}
            images={document.images}
            onChange={(value) =>
              update((n) => {
                n.evidence = value;
              })
            }
          />
          <label>
            범위 전달 방식
            <select
              aria-label="범위 전달 방식"
              value={f.rangeMode}
              onChange={(e) =>
                update((n) => {
                  n.rangeMode = e.target.value as CharacterField['rangeMode'];
                })
              }
            >
              <option value="range">원래 범위 그대로</option>
              <option value="midpoint">범위 중앙값</option>
              <option value="chosen">범위 안에서 직접 지정</option>
            </select>
          </label>
          {f.rangeMode === 'chosen' && (
            <label>
              범위 안 지정값
              <input
                type="number"
                step="any"
                value={f.chosenValue ?? ''}
                onChange={(e) =>
                  update((n) => {
                    n.chosenValue = e.target.value === '' ? null : Number(e.target.value);
                  })
                }
              />
            </label>
          )}
          <label className="check-label">
            <input
              type="checkbox"
              checked={!!f.derived}
              disabled={!f.derived && document.fields.filter((x) => x.id !== f.id).length < 2}
              onChange={(e) =>
                update((n) => {
                  const others = document.fields.filter((x) => x.id !== f.id);
                  n.derived = e.target.checked
                    ? { numeratorId: others[0].id, denominatorId: others[1].id }
                    : null;
                })
              }
            />
            다른 두 항목에서 계산한 비율
          </label>
          {f.derived && (
            <div className="character-two">
              {(['numeratorId', 'denominatorId'] as const).map((key, i) => (
                <label key={key}>
                  {i ? '분모 항목' : '분자 항목'}
                  <select
                    aria-label={i ? '분모 항목' : '분자 항목'}
                    value={f.derived![key]}
                    onChange={(e) =>
                      update((n) => {
                        if (n.derived) n.derived[key] = e.target.value;
                      })
                    }
                  >
                    {document.fields
                      .filter((x) => x.id !== f.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.label}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          <p className="muted">
            계산 관계를 연결해도 원래 값을 다시 계산해 덮어쓰지 않습니다. 현재 출력 수치와 일치할
            때만 생략 후보가 됩니다.
          </p>
        </details>
        <CandidateEditor
          field={f}
          images={document.images}
          update={update}
          proposeEstimates={document.options.proposeEstimates}
          onPending={(value) => {
            setPending(value);
            onPending(value);
          }}
        />
        <button disabled={pending} onClick={remove}>
          항목 삭제
        </button>
      </div>
    </details>
  );
}
