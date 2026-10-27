import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  Layers3,
  Redo2,
  Save,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../core/character.ts';
import {
  compileCharacterProduction,
  newCharacterProduction,
  type CharacterProduction,
} from '../core/character-production.ts';
import { api, request } from './api.ts';
import { Dialog } from './Dialog.tsx';
import { CHARACTER_OPTION_LABELS } from './character-options.ts';
import './character-workspace.css';

type Preview = ReturnType<typeof compileCharacterProduction>;
type Saved = { revision: number; draft: CharacterProduction };
const viewLabels = { front: '정면', back: '후면', side: '측면', quarter: '사선' };
const conditionLabels = {
  sameScale: '동일 배율',
  sameCameraHeight: '동일 카메라 높이',
  sameFloor: '동일 바닥선',
  fullBody: '전신 포함',
  neutralPose: '중립 직립 자세',
  neutralExpression: '중립 표정',
  plainLighting: '단색 배경·고른 조명',
};
function fresh() {
  return newCharacterProduction({
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '새 캐릭터',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
}

export function CharacterWorkspace() {
  const [draft, setDraft] = useState(fresh);
  const current = useRef(draft);
  current.current = draft;
  const [past, setPast] = useState<CharacterProduction[]>([]);
  const [future, setFuture] = useState<CharacterProduction[]>([]);
  const [revision, setRevision] = useState(0);
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== savedText;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewPending, setPreviewPending] = useState(true);
  const [previewInput, setPreviewInput] = useState('');
  const [limit, setLimit] = useState('');
  const [help, setHelp] = useState<{ label: string; tooltip: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [works, setWorks] = useState<{ id: string; name: string; revision: number }[]>([]);
  const [replacement, setReplacement] = useState<Saved | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const change = (edit: (next: CharacterProduction) => void) => {
    const previous = current.current;
    const next = structuredClone(previous);
    edit(next);
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    setPast((p) => [...p.slice(-99), previous]);
    setFuture([]);
    current.current = next;
    setDraft(next);
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    setFuture((f) => [current.current, ...f]);
    setPast((p) => p.slice(0, -1));
    setDraft(previous);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setPast((p) => [...p, current.current]);
    setFuture((f) => f.slice(1));
    setDraft(next);
  };
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setPreviewPending(true);
      request<Preview>('/characters/preview', {
        method: 'POST',
        body: JSON.stringify({ draft, ...(limit ? { maxCharacters: Number(limit) } : {}) }),
      })
        .then((result) => {
          if (alive) {
            setPreview(result);
            setPreviewInput(JSON.stringify({ draft, limit }));
            setPreviewPending(false);
          }
        })
        .catch((error) => {
          if (alive) {
            setPreview({
              ok: false,
              prompt: '',
              errors: [error.message],
              warnings: [],
              images: [],
              report: [],
              characters: 0,
              bytes: 0,
              repeatedCharacters: 0,
            });
            setPreviewInput(JSON.stringify({ draft, limit }));
            setPreviewPending(false);
          }
        });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [draft, limit]);
  // 편집 직후 이전 미리보기를 복사하지 못하게 입력 스냅숏을 함께 확인합니다.
  const previewCurrent = previewInput === JSON.stringify({ draft, limit }) && !previewPending;
  async function save(copy = false) {
    setBusy(true);
    setFailure('');
    const snapshot = structuredClone(current.current);
    if (copy) {
      snapshot.character.id = crypto.randomUUID();
      snapshot.character.name += ' 사본';
    }
    try {
      const result = await request<Saved>('/characters', {
        method: 'POST',
        body: JSON.stringify({ draft: snapshot, revision: copy ? 0 : revision }),
      });
      if (copy) {
        setDraft(result.draft);
        setPast([]);
        setFuture([]);
      }
      setRevision(result.revision);
      setSavedText(JSON.stringify(snapshot));
      setMessage(`버전 ${result.revision} 저장됨`);
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const applySaved = (saved: Saved) => {
    setDraft(saved.draft);
    setRevision(saved.revision);
    setSavedText(JSON.stringify(saved.draft));
    setPast([]);
    setFuture([]);
    setOpening(false);
    setReplacement(null);
    setFailure('');
    setMessage(saved.revision ? `버전 ${saved.revision} 불러옴` : '새 작업');
  };
  const replace = (saved: Saved) => {
    if (dirty) setReplacement(saved);
    else applySaved(saved);
  };
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setFailure('');
    try {
      for (const file of Array.from(files)) {
        const image = await api.upload(file);
        change((next) => {
          next.character.images.push({
            id: image.id,
            fileId: image.fileId,
            role: file.name,
            ignore: '',
          });
        });
      }
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }
  const updateField = (id: string, edit: (f: CharacterField) => void) =>
    change((next) => {
      const f = next.character.fields.find((item) => item.id === id);
      if (f) edit(f);
    });
  const addField = () =>
    change((next) => {
      next.character.fields.push({
        id: crypto.randomUUID(),
        section: '고유 특징',
        label: '새 특징',
        scope: '공통',
        unit: '',
        original: { state: 'empty' },
        evidence: [],
        candidates: [],
        acceptedId: null,
        included: true,
        required: false,
        critical: false,
        delivery: 'text',
        rangeMode: 'range',
        chosenValue: null,
        unresolvedAction: '',
        derived: null,
      });
    });
  return (
    <main className="character-app">
      <header className="brandbar">
        <div className="brand">
          <Layers3 size={23} />
          <h1>AssetPrompter</h1>
          <span>캐릭터 작업실</span>
        </div>
        <a href="/legacy">기존 태그 작업실</a>
      </header>
      <section className="character-toolbar" aria-label="캐릭터 작업 관리">
        <label className="work-title">
          작업 이름
          <input
            value={draft.character.name}
            onChange={(e) =>
              change((n) => {
                n.character.name = e.target.value;
              })
            }
            disabled={busy}
          />
        </label>
        <button disabled={busy} onClick={() => replace({ draft: fresh(), revision: 0 })}>
          <FilePlus2 size={16} />새 작업
        </button>
        <button
          disabled={busy}
          onClick={() => {
            setOpening(true);
            request<typeof works>('/characters')
              .then(setWorks)
              .catch((e) => setFailure(e.message));
          }}
        >
          <FolderOpen size={16} />
          열기
        </button>
        <button className="primary" disabled={busy || !dirty} onClick={() => void save()}>
          <Save size={16} />
          저장
        </button>
        <button disabled={busy} onClick={() => void save(true)}>
          사본 저장
        </button>
        <button aria-label="캐릭터 되돌리기" disabled={busy || !past.length} onClick={undo}>
          <Undo2 size={16} />
        </button>
        <button aria-label="캐릭터 다시 하기" disabled={busy || !future.length} onClick={redo}>
          <Redo2 size={16} />
        </button>
        <span className="character-save-state" role="status">
          {busy
            ? '처리 중…'
            : dirty
              ? '저장하지 않은 변경'
              : revision
                ? `버전 ${revision} 저장됨`
                : '새 작업'}
        </span>
      </section>
      {failure && (
        <div className="character-error" role="alert">
          {failure}
        </div>
      )}
      <div className="character-layout">
        <section className="character-panel references-column">
          <div className="character-panel-head">
            <div>
              <small>01 · REFERENCE</small>
              <h2>기준 이미지</h2>
            </div>
            <button disabled={busy} onClick={() => fileInput.current?.click()}>
              <Upload size={16} />
              추가
            </button>
          </div>
          <input
            ref={fileInput}
            hidden
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            aria-label="캐릭터 참조 파일"
            onChange={(e) => void upload(e.target.files)}
          />
          {!draft.character.images.length && (
            <div className="character-empty">
              <Layers3 size={36} />
              <h3>기준이 될 이미지를 넣으세요</h3>
              <p>
                원본과 체형 가이드의 역할을 나누어
                <br />
                같은 인물을 네 시점으로 제작합니다.
              </p>
              <button disabled={busy} onClick={() => fileInput.current?.click()}>
                이미지 선택
              </button>
            </div>
          )}
          {draft.character.images.map((img, index) => (
            <article className="character-reference" key={img.id}>
              <img src={`/api/images/${img.fileId}`} alt={img.role} />
              <div className="reference-fields">
                <strong>참조 {index + 1}</strong>
                <label>
                  가져올 특징
                  <input
                    aria-label={`참조 ${index + 1} 역할`}
                    value={img.role}
                    disabled={busy}
                    onChange={(e) =>
                      change((n) => {
                        n.character.images[index].role = e.target.value;
                      })
                    }
                  />
                </label>
                <label>
                  가져오지 않을 특징
                  <input
                    value={img.ignore}
                    disabled={busy}
                    onChange={(e) =>
                      change((n) => {
                        n.character.images[index].ignore = e.target.value;
                      })
                    }
                  />
                </label>
                <div className="character-inline">
                  <button
                    aria-label={`참조 ${index + 1} 앞으로`}
                    disabled={busy || index === 0}
                    onClick={() =>
                      change((n) => {
                        [n.character.images[index - 1], n.character.images[index]] = [
                          n.character.images[index],
                          n.character.images[index - 1],
                        ];
                      })
                    }
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      change((n) => {
                        n.character.images.splice(index, 1);
                      })
                    }
                  >
                    목록에서 제외
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
        <section className="character-panel settings-column">
          <div className="character-panel-head">
            <div>
              <small>02 · SETUP</small>
              <h2>제작 설정</h2>
            </div>
            <span className="character-count">4 views</span>
          </div>
          <fieldset disabled={busy} className="character-settings">
            <legend>시점과 기준복</legend>
            <div className="view-order">
              {draft.views.map((v, i) => (
                <div key={v}>
                  <span>
                    {i + 1} · {viewLabels[v]}
                  </span>
                  <button
                    aria-label={`${viewLabels[v]} 앞으로`}
                    disabled={i === 0}
                    onClick={() =>
                      change((n) => {
                        [n.views[i - 1], n.views[i]] = [n.views[i], n.views[i - 1]];
                      })
                    }
                  >
                    <ArrowLeft size={12} />
                  </button>
                </div>
              ))}
            </div>
            <div className="character-two">
              <label>
                측면 방향
                <select
                  value={draft.side ?? ''}
                  onChange={(e) =>
                    change((n) => {
                      n.side = e.target.value as CharacterProduction['side'];
                    })
                  }
                >
                  <option value="unspecified">좌우 지정 없음</option>
                  <option value="left">인물의 왼쪽면</option>
                  <option value="right">인물의 오른쪽면</option>
                </select>
              </label>
              <label>
                사선 방향
                <select
                  value={draft.quarterSide ?? ''}
                  onChange={(e) =>
                    change((n) => {
                      n.quarterSide = e.target.value as CharacterProduction['quarterSide'];
                    })
                  }
                >
                  <option value="unspecified">좌우 지정 없음</option>
                  <option value="left">인물의 왼쪽 앞</option>
                  <option value="right">인물의 오른쪽 앞</option>
                </select>
              </label>
            </div>
            <label>
              사선 각도
              <input
                type="number"
                min="1"
                max="89"
                value={draft.quarterDegrees ?? ''}
                onChange={(e) =>
                  change((n) => {
                    n.quarterDegrees = e.target.value === '' ? null : Number(e.target.value);
                  })
                }
              />
            </label>
            <label>
              이번 제작의 기준복
              <textarea
                placeholder="이번 작업에서 입힐 복장을 직접 지정하세요"
                value={draft.garment}
                onChange={(e) =>
                  change((n) => {
                    n.garment = e.target.value;
                  })
                }
              />
            </label>
          </fieldset>
          <details className="character-details">
            <summary>공통 촬영·자세 조건</summary>
            <fieldset disabled={busy}>
              {Object.entries(conditionLabels).map(([key, label]) => {
                const k = key as keyof typeof conditionLabels;
                return (
                  <div key={key}>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={draft.conditions[k].enabled}
                        onChange={(e) =>
                          change((n) => {
                            n.conditions[k].enabled = e.target.checked;
                          })
                        }
                      />
                      {label}
                    </label>
                    {!draft.conditions[k].enabled && (
                      <input
                        aria-label={`${label} 대체 조건`}
                        placeholder="필요하면 대체 조건을 적으세요"
                        value={draft.conditions[k].alternative}
                        onChange={(e) =>
                          change((n) => {
                            n.conditions[k].alternative = e.target.value;
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </fieldset>
          </details>
          <details className="character-details">
            <summary>체형 가이드</summary>
            <fieldset disabled={busy}>
              <label>
                가이드 이미지
                <select
                  value={draft.guide.imageId ?? ''}
                  onChange={(e) =>
                    change((n) => {
                      n.guide.imageId = e.target.value || null;
                    })
                  }
                >
                  <option value="">선택 안 함</option>
                  {draft.character.images.map((img, i) => (
                    <option key={img.id} value={img.id}>
                      {i + 1}. {img.role}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={draft.guide.attachToRequest}
                  onChange={(e) =>
                    change((n) => {
                      n.guide.attachToRequest = e.target.checked;
                    })
                  }
                />
                생성 요청에 가이드 첨부
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={draft.guide.assembleWithResult}
                  onChange={(e) =>
                    change((n) => {
                      n.guide.assembleWithResult = e.target.checked;
                    })
                  }
                />
                완성된 4면도와 가이드 조립
              </label>
              <p className="muted">
                현재는 조립 설정을 보관합니다. 이미지 조립 기능은 연결 중입니다.
              </p>
            </fieldset>
          </details>
          <div className="character-section-title">
            <h3>캐릭터 조건</h3>
            <button disabled={busy} onClick={addField}>
              항목 추가
            </button>
          </div>
          {!draft.character.fields.length && (
            <p className="muted">수치·고유 특징·유지 조건을 필요한 만큼 추가하세요.</p>
          )}
          <fieldset disabled={busy} className="character-fields">
            {draft.character.fields.map((f) => (
              <details className="character-details" key={f.id} open>
                <summary>
                  {f.label || '이름 없는 항목'}
                  <span>{f.included ? '포함' : '제외'}</span>
                </summary>
                <div className="character-field-body">
                  <label>
                    항목 이름
                    <input
                      value={f.label}
                      onChange={(e) =>
                        updateField(f.id, (n) => {
                          n.label = e.target.value;
                        })
                      }
                    />
                  </label>
                  <div className="character-two">
                    <label>
                      구역
                      <select
                        value={f.section}
                        onChange={(e) =>
                          updateField(f.id, (n) => {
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
                          updateField(f.id, (n) => {
                            n.scope = e.target.value;
                          })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    값 상태
                    <select
                      value={f.original.state}
                      aria-label="값 상태"
                      onChange={(e) =>
                        updateField(f.id, (n) => {
                          const s = e.target.value;
                          n.original =
                            s === 'value'
                              ? { state: 'value', value: '' }
                              : s === 'range'
                                ? { state: 'range', min: 0, max: 0 }
                                : s === 'unknown'
                                  ? { state: 'unknown', reason: '' }
                                  : { state: s as 'empty' | 'absent' };
                        })
                      }
                    >
                      <option value="empty">미입력</option>
                      <option value="value">값 있음</option>
                      <option value="range">수치 범위</option>
                      <option value="absent">없음 확인</option>
                      <option value="unknown">미확정</option>
                    </select>
                  </label>
                  {f.original.state === 'value' && (
                    <label>
                      값
                      <input
                        value={String(f.original.value)}
                        onChange={(e) =>
                          updateField(f.id, (n) => {
                            n.original = { state: 'value', value: e.target.value };
                          })
                        }
                      />
                    </label>
                  )}
                  {f.original.state === 'range' && (
                    <div className="character-two">
                      <label>
                        최솟값
                        <input
                          type="number"
                          value={f.original.min}
                          onChange={(e) =>
                            updateField(f.id, (n) => {
                              if (n.original.state === 'range')
                                n.original.min = Number(e.target.value);
                            })
                          }
                        />
                      </label>
                      <label>
                        최댓값
                        <input
                          type="number"
                          value={f.original.max}
                          onChange={(e) =>
                            updateField(f.id, (n) => {
                              if (n.original.state === 'range')
                                n.original.max = Number(e.target.value);
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                  {f.original.state === 'unknown' && (
                    <>
                      <label>
                        확인할 수 없는 이유
                        <input
                          value={f.original.reason}
                          onChange={(e) =>
                            updateField(f.id, (n) => {
                              n.original = { state: 'unknown', reason: e.target.value };
                            })
                          }
                        />
                      </label>
                      <label>
                        이번 처리 방침
                        <input
                          value={f.unresolvedAction}
                          onChange={(e) =>
                            updateField(f.id, (n) => {
                              n.unresolvedAction = e.target.value;
                            })
                          }
                        />
                      </label>
                    </>
                  )}
                  <label>
                    단위
                    <input
                      value={f.unit}
                      onChange={(e) =>
                        updateField(f.id, (n) => {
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
                            updateField(f.id, (n) => {
                              n[k] = e.target.checked;
                            })
                          }
                        />
                        {['이번 입력에 포함', '필수', '핵심 유지'][i]}
                      </label>
                    ))}
                  </div>
                  <button
                    onClick={() =>
                      change((n) => {
                        n.character.fields = n.character.fields.filter((x) => x.id !== f.id);
                      })
                    }
                  >
                    항목 삭제
                  </button>
                </div>
              </details>
            ))}
          </fieldset>
          <details className="character-details" open>
            <summary>출력과 추정 옵션</summary>
            <fieldset disabled={busy}>
              {CHARACTER_OPTION_LABELS.map((o) => (
                <div className="character-option" key={o.key}>
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.character.options[o.key]}
                      onChange={(e) =>
                        change((n) => {
                          n.character.options[o.key] = e.target.checked;
                        })
                      }
                    />
                    {o.label}
                  </label>
                  <button
                    className="character-help"
                    aria-label={`${o.label} 도움말`}
                    title={o.tooltip}
                    onClick={() => setHelp(o)}
                  >
                    <HelpCircle size={16} />
                  </button>
                </div>
              ))}
              <p className="muted">
                추정 요청·후보 채택 화면은 연결 중입니다. 옵션만 켜도 값을 자동 생성하거나 채택하지
                않습니다.
              </p>
            </fieldset>
          </details>
        </section>
        <section className="character-panel preview-column">
          <div className="character-panel-head">
            <div>
              <small>03 · PREVIEW</small>
              <h2>제출 미리보기</h2>
            </div>
            <ArrowRight size={20} />
          </div>
          <div className="character-preview-content">
            <label>
              분량 기준 · 문자 수
              <input
                type="number"
                min="1"
                placeholder="제한 없음"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </label>
            <div className="character-metrics" aria-live="polite">
              {previewCurrent
                ? `${preview?.characters ?? 0}문자 · ${preview?.bytes ?? 0}바이트`
                : '입력 확인 중…'}
            </div>
            {preview?.errors?.length ? (
              <div className="character-issues">
                <strong>제출 전에 확인하세요</strong>
                <ul>
                  {preview.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {preview?.warnings?.map((w, i) => (
              <p className="warning-text" key={i}>
                {w}
              </p>
            ))}
            <pre aria-label="캐릭터 제출문" aria-busy={!previewCurrent}>
              {preview?.prompt || '이미지와 제작 조건을 선택하면 제출문을 보여 줍니다.'}
            </pre>
            <button
              className="primary"
              disabled={!previewCurrent || !preview?.ok}
              onClick={() => {
                navigator.clipboard
                  .writeText(preview!.prompt)
                  .then(() =>
                    setMessage('제출문을 복사했습니다. 아래 순서대로 이미지를 첨부하세요.'),
                  )
                  .catch(() =>
                    setFailure('클립보드에 접근하지 못했습니다. 제출문을 직접 선택해 복사하세요.'),
                  );
              }}
            >
              제출문 복사
            </button>
            <h3>실제 첨부 순서</h3>
            <ol>
              {preview?.images.map((img) => (
                <li key={img.id}>{img.role}</li>
              ))}
            </ol>
            <details className="character-details">
              <summary>포함·제외 내역</summary>
              <ul>
                {preview?.report.map((r, i) => (
                  <li key={i}>
                    {draft.character.fields.find((f) => f.id === r.id)?.label ??
                      (r.id.startsWith('section:')
                        ? r.id.slice(8)
                        : r.id === '__production'
                          ? '4면도 제작'
                          : '추정값')}{' '}
                    · {r.reason}
                  </li>
                ))}
              </ul>
            </details>
            {!!preview?.repeatedCharacters && (
              <p className="muted">핵심 조건 반복으로 {preview.repeatedCharacters}문자 추가</p>
            )}
          </div>
        </section>
      </div>
      <div className="character-notice" role="status">
        {message}
      </div>
      {help && (
        <Dialog title={help.label} onClose={() => setHelp(null)}>
          <p className="character-tooltip-text">{help.tooltip}</p>
        </Dialog>
      )}
      {opening && (
        <Dialog title="캐릭터 작업 열기" onClose={() => setOpening(false)}>
          <div className="character-work-list">
            {works.length ? (
              works.map((w) => (
                <button
                  key={w.id}
                  disabled={busy}
                  onClick={() =>
                    request<Saved>(`/characters/${encodeURIComponent(w.id)}`)
                      .then(replace)
                      .catch((e) => setFailure(e.message))
                  }
                >
                  {w.name}
                  <span>버전 {w.revision}</span>
                </button>
              ))
            ) : (
              <p>저장한 캐릭터 작업이 없습니다.</p>
            )}
          </div>
        </Dialog>
      )}
      {replacement && (
        <Dialog title="저장하지 않은 변경이 있습니다" onClose={() => setReplacement(null)}>
          <p>현재 변경을 저장하려면 닫고 저장하세요. 계속하면 현재 편집 내용을 바꿉니다.</p>
          <button
            onClick={() => {
              applySaved(replacement);
            }}
          >
            저장하지 않고 계속
          </button>
          <button onClick={() => setReplacement(null)}>돌아가기</button>
        </Dialog>
      )}
    </main>
  );
}
