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
import { CharacterFieldEditor } from './CharacterFieldEditor.tsx';
import { CharacterWorkPicker, type SavedCharacter } from './CharacterWorkPicker.tsx';
import { CharacterRuns } from './CharacterRuns.tsx';
import { CharacterGuide } from './CharacterGuide.tsx';
import { MEASUREMENT_GARMENT } from '../core/character-garment.ts';

type Preview = ReturnType<typeof compileCharacterProduction>;
type Saved = SavedCharacter;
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
  const [latestRevision, setLatestRevision] = useState(0);
  const historical = revision > 0 && revision < latestRevision;
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== savedText;
  const [pendingCandidates, setPendingCandidates] = useState<string[]>([]);
  const hasPendingCandidate = pendingCandidates.length > 0;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewPending, setPreviewPending] = useState(true);
  const [previewInput, setPreviewInput] = useState('');
  const [limit, setLimit] = useState('');
  const [help, setHelp] = useState<{ label: string; tooltip: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [showRuns, setShowRuns] = useState(false);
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
    if (!dirty && !hasPendingCandidate) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, hasPendingCandidate]);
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
    if (historical && !copy) {
      setFailure('과거 버전은 사본으로 저장하세요. 최신 작업은 그대로 유지합니다.');
      return;
    }
    if (hasPendingCandidate) {
      setFailure('작성 중인 후보를 먼저 보관하거나 취소하세요.');
      return;
    }
    setBusy(true);
    setFailure('');
    const snapshot = structuredClone(current.current);
    if (copy) {
      if (revision > 0) snapshot.basedOn = { characterId: snapshot.character.id, revision };
      snapshot.character.id = crypto.randomUUID();
      snapshot.character.name += ' 사본';
    }
    try {
      const result = await request<Saved>('/characters', {
        method: 'POST',
        body: JSON.stringify({ draft: snapshot, revision: copy ? 0 : revision }),
      });
      setDraft(result.draft);
      if (copy) {
        setPast([]);
        setFuture([]);
      }
      setRevision(result.revision);
      setLatestRevision(result.revision);
      setSavedText(JSON.stringify(result.draft));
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
    setLatestRevision(saved.latestRevision ?? saved.revision);
    setSavedText(saved.revision > 0 ? JSON.stringify(saved.draft) : '');
    setPast([]);
    setFuture([]);
    setOpening(false);
    setReplacement(null);
    setFailure('');
    setMessage(saved.revision ? `버전 ${saved.revision} 불러옴` : '새 작업');
  };
  const replace = (saved: Saved) => {
    if (hasPendingCandidate) {
      setFailure('작성 중인 후보를 먼저 보관하거나 취소하세요.');
      return;
    }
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
        <nav aria-label="작업실 이동">
          <a href="/costume">의상 작업실</a> · <a href="/guides">가중치 가이드</a> · <a href="/scene">장면 조합</a> ·{' '}
          <a href="/legacy">기존 태그 작업실</a>
        </nav>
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
        <button
          className="primary"
          disabled={busy || !dirty || historical}
          onClick={() => void save()}
        >
          <Save size={16} />
          저장
        </button>
        <button disabled={busy} onClick={() => void save(true)}>
          사본 저장
        </button>
        <button
          aria-label="캐릭터 되돌리기"
          disabled={busy || hasPendingCandidate || !past.length}
          onClick={undo}
        >
          <Undo2 size={16} />
        </button>
        <button
          aria-label="캐릭터 다시 하기"
          disabled={busy || hasPendingCandidate || !future.length}
          onClick={redo}
        >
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
      {historical && (
        <div className="character-history-notice">
          과거 버전 {revision}을 열었습니다. 최신 버전은 {latestRevision}입니다. 변경 내용은
          사본으로 저장하세요.
        </div>
      )}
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
                aria-label="이번 제작의 기준복"
                placeholder="이번 작업에서 입힐 복장을 직접 지정하세요"
                value={draft.garment}
                onChange={(e) =>
                  change((n) => {
                    n.garment = e.target.value;
                    delete n.garmentProfile;
                  })
                }
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (
                  draft.garment.trim() &&
                  !window.confirm('작성한 기준복을 기존 크롭 상의·쇼츠 규칙으로 교체할까요?')
                )
                  return;
                change((n) => {
                  n.garment = MEASUREMENT_GARMENT.text;
                  n.garmentProfile = MEASUREMENT_GARMENT.id;
                });
              }}
            >
              기존 크롭 상의·쇼츠 규칙 넣기
            </button>
            <p>
              직접 문구를 수정하면 사용자 지정으로 전환되어 규칙 전용 검수 항목은 연결되지 않습니다.
            </p>
            {draft.garmentProfile && <p role="status">{MEASUREMENT_GARMENT.limitation}</p>}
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
              <details>
                <summary>수치로 가이드 작도</summary>
                <CharacterGuide draft={draft} change={change} onBusy={setBusy} />
              </details>
              <label>
                가이드 이미지
                <select
                  aria-label="가이드 이미지"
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
                제출·결과 기록에서 선택한 후보와 가이드를 조립해 PNG로 내려받을 수 있습니다.
              </p>
            </fieldset>
          </details>
          <div className="character-section-title">
            <h3>캐릭터 조건</h3>
            <button disabled={busy} onClick={addField}>
              항목 추가
            </button>
          </div>
          <details className="character-details">
            <summary>이번 입력에 포함할 구역</summary>
            <fieldset disabled={busy} className="character-flags">
              {CHARACTER_SECTIONS.map((section) => (
                <label className="check-label" key={section}>
                  <input
                    type="checkbox"
                    checked={draft.character.sections.includes(section)}
                    onChange={(e) =>
                      change((n) => {
                        n.character.sections = e.target.checked
                          ? CHARACTER_SECTIONS.filter(
                              (s) => s === section || n.character.sections.includes(s),
                            )
                          : n.character.sections.filter((s) => s !== section);
                      })
                    }
                  />
                  {section} 구역 포함
                </label>
              ))}
            </fieldset>
          </details>
          {!draft.character.fields.length && (
            <p className="muted">수치·고유 특징·유지 조건을 필요한 만큼 추가하세요.</p>
          )}
          <fieldset disabled={busy} className="character-fields">
            {draft.character.fields.map((f) => (
              <CharacterFieldEditor
                key={f.id}
                field={f}
                document={draft.character}
                update={(edit) => updateField(f.id, edit)}
                onPending={(value) =>
                  setPendingCandidates((ids) =>
                    value
                      ? ids.includes(f.id)
                        ? ids
                        : [...ids, f.id]
                      : ids.filter((id) => id !== f.id),
                  )
                }
                remove={() =>
                  change((n) => {
                    n.character.fields = n.character.fields.filter((x) => x.id !== f.id);
                  })
                }
              />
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
                각 항목에서 추정 요청문을 만들고 후보를 보관·채택하세요. 옵션만 켜도 값을 자동
                생성하거나 채택하지 않습니다.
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
            <button
              disabled={busy || revision === 0 || hasPendingCandidate}
              onClick={() => setShowRuns(true)}
            >
              제출·결과 기록
            </button>
            {revision === 0 && (
              <p className="muted">작업을 저장하면 제출·결과를 기록할 수 있습니다.</p>
            )}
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
      {showRuns && (
        <CharacterRuns
          characterId={draft.character.id}
          revision={revision}
          canPrepare={!dirty && !hasPendingCandidate && previewCurrent && !!preview?.ok}
          maxCharacters={limit ? Number(limit) : undefined}
          onClose={() => setShowRuns(false)}
          onRetry={(next) => {
            setShowRuns(false);
            replace({ draft: next, revision: 0, latestRevision: 0 });
          }}
        />
      )}
      {opening && (
        <Dialog title="캐릭터 작업 열기" onClose={() => setOpening(false)}>
          <CharacterWorkPicker works={works} busy={busy} onLoad={replace} onError={setFailure} />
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
