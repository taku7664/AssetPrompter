import { CopyPromptButton } from './CopyPromptButton.tsx';
import { WorkspaceHeader } from './WorkspaceHeader.tsx';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { useEffect, useState } from 'react';
import { Save, Undo2 } from 'lucide-react';
import type { Scene } from '../core/scene.ts';
import type { SceneSources } from '../core/scene-sources.ts';
import type { SceneRun } from '../core/scene-runs.ts';
import type { compileScene } from '../../server/scene-compiler.ts';
import { request } from './api.ts';
import { SceneSelection } from './SceneSelection.tsx';
import { SceneChanges } from './SceneChanges.tsx';
import { SceneFollowups } from './SceneFollowups.tsx';
import { SceneOriginals } from './SceneOriginals.tsx';
import { SceneRunDialog } from './SceneRunDialog.tsx';
import { SceneEditBranch } from './SceneEditBranch.tsx';
import './costume-workspace.css';
import './scene-workspace.css';

type Saved = { draft: Scene; revision: number; latestRevision?: number };
type Work = { id: string; name: string; revision: number };
const fresh = (): Scene => ({
  schemaVersion: 1,
  id: crypto.randomUUID(),
  name: '새 장면',
  goal: '',
  subjects: [],
  assets: [],
  guides: [],
  relations: [],
});
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

/** 기준 자료를 대상별로 조합하고 저장 버전에서 제출 준비 기록을 만듭니다. */
export function SceneWorkspace() {
  const [draft, setDraft] = useState(fresh);
  const [revision, setRevision] = useState(0);
  const [latest, setLatest] = useState(0);
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const [past, setPast] = useState<Scene[]>([]);
  const [sources, setSources] = useState<SceneSources>({ assets: [], guides: [] });
  const [works, setWorks] = useState<Work[]>([]);
  const [versions, setVersions] = useState<Work[]>([]);
  const [runs, setRuns] = useState<SceneRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof compileScene> | null>(null);
  const [previewKey, setPreviewKey] = useState('');
  const dirty = savedText !== JSON.stringify(draft);
  const historical = revision > 0 && revision < latest;
  const current = previewKey === JSON.stringify(draft);
  const readableError = (text: string) => {
    for (const [index, item] of (draft.changes ?? []).entries())
      text = text.replaceAll(item.id, `변경 ${index + 1}`);
    return text;
  };
  useEffect(() => {
    let cancelled = false;
    void Promise.all([request<SceneSources>('/scene-sources'), request<Work[]>('/scenes')])
      .then(([catalog, list]) => {
        if (!cancelled) {
          setSources(catalog);
          setWorks(list);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const change = (edit: (next: Scene) => void) => {
    const next = structuredClone(draft);
    edit(next);
    setPast((p) => [...p.slice(-49), draft]);
    setDraft(next);
  };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const apply = (value: Saved) => {
    setDraft(value.draft);
    setRevision(value.revision);
    setLatest(value.latestRevision ?? value.revision);
    setSavedText(JSON.stringify(value.draft));
    setPast([]);
    setPreview(null);
    setPreviewKey('');
  };
  const open = (id: string, version?: number) => {
    if (dirty && !confirm('저장하지 않은 변경을 버리고 장면을 열까요?')) return;
    void run(async () => {
      const [value, list, records, catalog] = await Promise.all([
        request<Saved>(`/scenes/${encodeURIComponent(id)}${version ? `?revision=${version}` : ''}`),
        request<Work[]>(`/scenes/${encodeURIComponent(id)}/versions`),
        request<SceneRun[]>(`/scenes/${encodeURIComponent(id)}/runs`),
        request<SceneSources>('/scene-sources'),
      ]);
      apply(value);
      setVersions(list);
      setRuns(records);
      setSources(catalog);
      setMessage(`버전 ${value.revision}을 열었습니다.`);
    });
  };
  const save = (copy: boolean) =>
    void run(async () => {
      if (historical && !copy) throw new Error('과거 버전은 사본으로 저장하세요.');
      const payload = copy
        ? {
            ...draft,
            id: crypto.randomUUID(),
            name: `${draft.name} · 사본`,
            ...(revision ? { basedOn: { sceneId: draft.id, revision } } : {}),
          }
        : draft;
      const value = await request<Saved>(
        '/scenes',
        post({ draft: payload, revision: copy ? 0 : revision }),
      );
      apply(value);
      if (copy) setRuns([]);
      setMessage(`버전 ${value.revision} 저장됨`);
      const [list, all] = await Promise.all([
        request<Work[]>(`/scenes/${value.draft.id}/versions`),
        request<Work[]>('/scenes'),
      ]);
      setVersions(list);
      setWorks(all);
    });
  const inspect = () =>
    void run(async () => {
      const result = await request<ReturnType<typeof compileScene>>(
        '/scene-preview',
        post({ draft }),
      );
      setPreview(result);
      setPreviewKey(JSON.stringify(draft));
      setMessage(
        result.ok
          ? '제출문을 확인했습니다. 저장 후 제출 준비 기록을 만드세요.'
          : '제출 전에 아래 오류를 해결하세요.',
      );
    });
  const prepare = () =>
    void run(async () => {
      if (dirty || !revision) throw new Error('현재 변경을 먼저 저장하세요.');
      const record = await request<SceneRun>(`/scenes/${draft.id}/runs`, post({ revision }));
      setRuns((items) => [record, ...items]);
      setMessage('제출 준비 기록을 만들었습니다. 외부 서비스에 보낸 기록과는 별개입니다.');
    });
  const download = (record: SceneRun) =>
    void run(async () => {
      const response = await fetch(`/api/scene-runs/${record.id}/export?mode=prepared`);
      if (!response.ok) throw new Error((await response.json()).error);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'scene-submission.html';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('준비한 문구와 첨부 이미지를 HTML로 내보냈습니다.');
    });
  useSaveShortcut(() => void save(false), !busy && dirty && !historical);
  return (
    <div className="costume-app scene-app">
      <WorkspaceHeader
        path="/scene"
        title="장면 조합"
        description="기준 자료를 고르고 이번 장면에 필요한 조건을 확인"
      />
      <fieldset className="scene-controls" disabled={busy}>
        <nav className="costume-toolbar" aria-label="조합 작업">
          <button
            onClick={() => {
              if (dirty && !confirm('저장하지 않은 변경을 버리고 새 장면을 만들까요?')) return;
              apply({ draft: fresh(), revision: 0 });
              setVersions([]);
              setRuns([]);
              setMessage('새 장면을 만들었습니다.');
              setError('');
            }}
          >
            새 장면
          </button>
          <select
            aria-label="저장한 장면 열기"
            value={works.some((w) => w.id === draft.id) ? draft.id : ''}
            onChange={(e) => {
              if (e.target.value) open(e.target.value);
            }}
          >
            <option value="">저장한 장면</option>
            {works.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} · v{w.revision}
              </option>
            ))}
          </select>
          <select
            aria-label="장면 저장 버전"
            value={revision || ''}
            disabled={!revision}
            onChange={(e) => open(draft.id, Number(e.target.value))}
          >
            <option value="" disabled>
              저장 전
            </option>
            {versions.map((v) => (
              <option key={v.revision} value={v.revision}>
                v{v.revision} · {v.name}
              </option>
            ))}
          </select>
          <button disabled={historical} onClick={() => save(false)}>
            <Save size={16} /> 저장
          </button>
          <button onClick={() => save(true)}>사본 저장</button>
          <button
            disabled={!past.length}
            onClick={() => {
              setDraft(past.at(-1)!);
              setPast(past.slice(0, -1));
            }}
          >
            <Undo2 size={16} /> 되돌리기
          </button>
          <button
            onClick={() =>
              void run(async () => {
                setSources(await request<SceneSources>('/scene-sources'));
                setPreviewKey('');
                setMessage('기준 자료의 최신 검수 상태를 확인했습니다.');
              })
            }
          >
            자료 새로고침
          </button>
        </nav>
        <p role="status">
          {busy
            ? '처리 중입니다…'
            : message ||
              (dirty ? '저장하지 않은 변경이 있습니다.' : '저장한 기준 자료를 선택하세요.')}
        </p>
        {error && (
          <p role="alert" className="scene-error">
            {error}
          </p>
        )}
        {historical && (
          <p className="scene-notice">과거 버전을 보고 있습니다. 변경은 사본으로 저장하세요.</p>
        )}
        {draft.basedOn && (
          <p className="costume-hint">
            출발한 장면: {draft.basedOn.sceneId} · v{draft.basedOn.revision}
          </p>
        )}
        <div className="scene-layout">
          <main>
            {draft.editBranch ? (
              <>
                <SceneEditBranch draft={draft} change={change} onBusy={setBusy} />
                <SceneFollowups
                  items={draft.reviewFollowups ?? []}
                  change={(items) =>
                    change((n) => {
                      n.reviewFollowups = items;
                      n.editBranch!.confirmed = false;
                    })
                  }
                />
              </>
            ) : (
              <>
                <section className="costume-card">
                  <h2>1. 장면과 대상</h2>
                  <label>
                    조합 방식
                    <select
                      aria-label="조합 방식"
                      value={draft.mode ?? 'accepted'}
                      onChange={(e) => {
                        const mode = e.target.value as NonNullable<Scene['mode']>;
                        if (
                          (draft.assets.length ||
                            draft.originalAssets?.length ||
                            draft.changes?.length) &&
                          !confirm(
                            '조합 방식을 바꾸면 현재 자산 선택·이번 변경·첨부 순서를 비웁니다. 원본 자료와 가이드는 유지합니다. 계속할까요?',
                          )
                        )
                          return;
                        change((n) => {
                          n.mode = mode;
                          n.assets = [];
                          n.originalAssets = [];
                          n.changes = [];
                          delete n.imageOrder;
                        });
                      }}
                    >
                      <option value="accepted">채택한 기준 조합</option>
                      <option value="original_trial">원본만 사용하는 시험</option>
                    </select>
                  </label>
                  {draft.mode === 'original_trial' && (
                    <p className="guide-notice">
                      원본 시험입니다. 기준 제작·검수 완료나 결과 채택을 뜻하지 않습니다.
                    </p>
                  )}
                  <label>
                    장면 이름
                    <input
                      aria-label="장면 이름"
                      value={draft.name}
                      onChange={(e) =>
                        change((n) => {
                          n.name = e.target.value;
                        })
                      }
                    />
                  </label>
                  <label>
                    이번 생성 목표
                    <textarea
                      aria-label="이번 생성 목표"
                      value={draft.goal}
                      onChange={(e) =>
                        change((n) => {
                          n.goal = e.target.value;
                        })
                      }
                      placeholder="누가 어디에서 무엇을 하는 장면인지 적으세요."
                    />
                  </label>
                  {draft.subjects.map((s, i) => (
                    <div className="costume-row" key={s.id}>
                      <label>
                        대상 {i + 1}
                        <input
                          aria-label={`대상 ${i + 1} 이름`}
                          value={s.name}
                          onChange={(e) =>
                            change((n) => {
                              n.subjects[i].name = e.target.value;
                              n.originalAssets?.forEach((a) => {
                                if (a.subjectId === s.id) a.confirmedOriginals = false;
                              });
                              n.guides.forEach((g) => {
                                if (g.subjectIds.includes(s.id) || g.sceneWide) g.reviewed = false;
                              });
                            })
                          }
                        />
                      </label>
                      <button
                        onClick={() => {
                          if (
                            draft.assets.some((a) => a.subjectId === s.id) ||
                            draft.originalAssets?.some((a) => a.subjectId === s.id) ||
                            draft.guides.some((g) => g.subjectIds.includes(s.id)) ||
                            draft.relations.some((r) => r.subjectId === s.id || r.targetId === s.id)
                          ) {
                            setError(
                              '이 대상에 연결된 기준·가이드·관계를 먼저 제거하거나 다른 대상으로 바꾸세요.',
                            );
                            return;
                          }
                          change((n) => {
                            n.subjects.splice(i, 1);
                            n.guides.forEach((g) => {
                              if (g.sceneWide) g.reviewed = false;
                            });
                          });
                        }}
                      >
                        대상 제거
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() =>
                      change((n) => {
                        n.subjects.push({
                          id: crypto.randomUUID(),
                          name: `인물 ${n.subjects.length + 1}`,
                        });
                        n.guides.forEach((g) => {
                          if (g.sceneWide) g.reviewed = false;
                        });
                      })
                    }
                  >
                    대상 추가
                  </button>
                </section>
                {draft.mode === 'original_trial' && (
                  <SceneOriginals draft={draft} sources={sources} change={change} />
                )}
                <SceneSelection draft={draft} sources={sources} change={change} />
                <section className="costume-card">
                  <h2>4. 대상 간 관계</h2>
                  <p className="costume-hint">좌우는 각 인물 자신의 신체를 기준으로 적으세요.</p>
                  {draft.relations.map((r, i) => (
                    <fieldset key={r.id}>
                      <legend>관계 {i + 1}</legend>
                      {(['subjectId', 'targetId'] as const).map((key) => (
                        <label key={key}>
                          {key === 'subjectId' ? '주체' : '상대'}
                          <select
                            aria-label={`관계 ${i + 1} ${key === 'subjectId' ? '주체' : '상대'}`}
                            value={r[key]}
                            onChange={(e) =>
                              change((n) => {
                                n.relations[i][key] = e.target.value;
                              })
                            }
                          >
                            {draft.subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                      {(
                        [
                          ['subjectPart', '주체의 부위'],
                          ['targetPart', '상대의 부위'],
                          ['action', '행동'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key}>
                          {label}
                          <input
                            aria-label={`관계 ${i + 1} ${label}`}
                            value={r[key]}
                            onChange={(e) =>
                              change((n) => {
                                n.relations[i][key] = e.target.value;
                              })
                            }
                          />
                        </label>
                      ))}
                      <button
                        onClick={() =>
                          change((n) => {
                            n.relations.splice(i, 1);
                          })
                        }
                      >
                        관계 제거
                      </button>
                    </fieldset>
                  ))}
                  <button
                    disabled={!draft.subjects.length}
                    onClick={() =>
                      change((n) =>
                        n.relations.push({
                          id: crypto.randomUUID(),
                          subjectId: n.subjects[0].id,
                          targetId: n.subjects[1]?.id ?? n.subjects[0].id,
                          subjectPart: '',
                          targetPart: '',
                          action: '',
                        }),
                      )
                    }
                  >
                    관계 추가
                  </button>
                </section>
                <SceneChanges draft={draft} sources={sources} change={change} />
                <SceneFollowups
                  items={draft.reviewFollowups ?? []}
                  change={(items) =>
                    change((n) => {
                      n.reviewFollowups = items;
                    })
                  }
                />
              </>
            )}
          </main>
          <aside className="workspace-preview" aria-label="장면 제출 확인과 이력" tabIndex={0}>
            <section className="costume-card">
              <h2>5. 최종 입력 확인</h2>
              <CopyPromptButton
                text={preview?.prompt ?? ''}
                disabled={busy || !current || !preview?.ok}
              />
              <label>
                최대 문자 수 (선택)
                <input
                  aria-label="최대 문자 수"
                  type="number"
                  min="1"
                  step="1"
                  value={draft.maxCharacters ?? ''}
                  onChange={(e) =>
                    change((n) => {
                      if (e.target.value === '') delete n.maxCharacters;
                      else n.maxCharacters = Number(e.target.value);
                    })
                  }
                />
              </label>
              <p className="costume-hint">
                정한 문자 수를 넘으면 제출 준비를 막습니다. 조건을 몰래 자르지 않습니다. 토큰 수
                기준이 아닙니다.
              </p>
              <div className="costume-row">
                <button onClick={inspect}>제출문 확인</button>
                <button disabled={dirty || !revision || !current || !preview?.ok} onClick={prepare}>
                  제출 준비 기록 만들기
                </button>
              </div>
              {preview && (
                <>
                  {!current && (
                    <p className="scene-notice">내용이 바뀌었습니다. 제출문을 다시 확인하세요.</p>
                  )}
                  {preview.errors.map((e, i) => (
                    <p role="alert" key={i}>
                      {readableError(e)}
                    </p>
                  ))}
                  <p>
                    {preview.characters}자 · {preview.bytes}바이트
                    {draft.maxCharacters ? ` · 기준 ${draft.maxCharacters}자` : ' · 분량 상한 없음'}
                  </p>
                  <pre aria-label="조합 제출문">{preview.prompt}</pre>
                  <h3>실제 첨부 순서와 역할</h3>
                  {!preview.images.length && <p>첨부 이미지 없음</p>}
                  {preview.images.map((img) => (
                    <figure key={img.fileId}>
                      <img src={`/api/images/${img.fileId}`} alt={`이미지 ${img.number}`} />
                      <figcaption>
                        이미지 {img.number}: {img.role}
                        <br />
                        적용하지 않을 특징: {img.ignore}
                      </figcaption>
                    </figure>
                  ))}
                  <details>
                    <summary>포함·제외 내역 ({preview.report.length})</summary>
                    {preview.report.map((item, i) => (
                      <p key={i}>
                        {item.status === 'excluded'
                          ? '제외'
                          : item.status === 'repeated'
                            ? '반복'
                            : '포함'}{' '}
                        · {item.conditionId}: {item.reason}
                      </p>
                    ))}
                  </details>
                </>
              )}
            </section>
            <section className="costume-card">
              <h2>제출 준비 이력</h2>
              <p className="costume-hint">
                과거 기록은 수정한 초안과 별개입니다. HTML에는 당시 문구와 이미지가 들어갑니다.
              </p>
              {!runs.length && <p>아직 제출 준비 기록이 없습니다.</p>}
              {runs.map((record) => (
                <details key={record.id}>
                  <summary>
                    v{record.revision} ·{' '}
                    {record.snapshot.mode === 'original_trial' ? '원본 시험 · ' : ''}
                    {new Date(record.preparedAt).toLocaleString('ko-KR')}
                  </summary>
                  <pre>{record.prompt}</pre>
                  <p>
                    {record.images.length}장 ·{' '}
                    {record.submission ? '실제 제출 기록 있음' : '실제 제출 미기록'}
                  </p>
                  <button onClick={() => download(record)}>준비한 입력 HTML 내려받기</button>
                  <button onClick={() => setSelectedRun(record.id)}>
                    실제 제출·결과 기록 열기
                  </button>
                </details>
              ))}
            </section>
          </aside>
        </div>
      </fieldset>
      {runs.find((record) => record.id === selectedRun) && (
        <SceneRunDialog
          key={selectedRun}
          record={runs.find((record) => record.id === selectedRun)!}
          onClose={() => setSelectedRun(null)}
          onUpdate={(record) =>
            setRuns((items) => items.map((item) => (item.id === record.id ? record : item)))
          }
          onRetry={(next) => {
            if (dirty && !confirm('현재 장면의 미저장 변경을 버리고 재시도를 열까요?')) return;
            apply({ draft: next, revision: 0 });
            setSavedText('');
            setVersions([]);
            setRuns([]);
            setSelectedRun(null);
            setMessage(
              next.editBranch
                ? '선택한 출발 이미지에서 편집합니다. 변경·유지 조건을 확인하고 새 작업으로 저장하세요.'
                : '준비 당시 조합으로 재시도를 시작했습니다. 변경을 확인하고 새 작업으로 저장하세요.',
            );
          }}
        />
      )}
    </div>
  );
}
