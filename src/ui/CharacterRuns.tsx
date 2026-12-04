import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type { CharacterProduction } from '../core/character-production.ts';
import type { CharacterRun, CharacterSubmission } from '../core/character-runs.ts';
import { api, request } from './api.ts';
import { downloadCharacterExport } from './character-export.ts';
import { Dialog } from './shared/Dialog.tsx';
import { CharacterViewCrops } from './CharacterViewCrops.tsx';
import { CharacterReview } from './CharacterReview.tsx';
import { CharacterAssembly } from './CharacterAssembly.tsx';

function ResultImageDropzone({
  disabled,
  onFiles,
}: {
  disabled: boolean;
  onFiles: (files: FileList) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={`run-result-drop ${dragging ? 'is-over' : ''}`}
      tabIndex={0}
      aria-label="결과 이미지 넣기"
      onDragOver={(event) => {
        if (disabled || !event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        setDragging(false);
        if (disabled || !event.dataTransfer.files.length) return;
        event.preventDefault();
        onFiles(event.dataTransfer.files);
      }}
      onPaste={(event) => {
        if (disabled || !event.clipboardData.files.length) return;
        event.preventDefault();
        onFiles(event.clipboardData.files);
      }}
    >
      <ImagePlus size={30} aria-hidden="true" />
      <strong>받은 결과 이미지를 넣으세요</strong>
      <p>이곳에 끌어 놓거나 클릭한 뒤 Ctrl+V로 붙여넣으세요.</p>
      <button type="button" disabled={disabled} onClick={() => input.current?.click()}>
        이미지 선택
      </button>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        aria-label="생성 결과 이미지 파일"
        onChange={(event) => {
          if (event.target.files?.length) onFiles(event.target.files);
          event.target.value = '';
        }}
      />
    </div>
  );
}

function ImageList({ files, change }: { files: string[]; change?: (files: string[]) => void }) {
  return (
    <ol className="run-images">
      {files.map((file, i) => (
        <li key={`${file}-${i}`}>
          <a href={`/api/images/${file}`} target="_blank" rel="noreferrer">
            <img src={`/api/images/${file}`} alt={`이미지 ${i + 1} · 새 탭에서 원본 보기`} />
          </a>
          <span>이미지 {i + 1}</span>
          {change && (
            <>
              <button
                disabled={i === 0}
                aria-label={`첨부 ${i + 1} 앞으로`}
                onClick={() => {
                  const next = [...files];
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  change(next);
                }}
              >
                앞으로
              </button>
              <button
                aria-label={`첨부 ${i + 1} 제외`}
                onClick={() => change(files.filter((_, index) => index !== i))}
              >
                제외
              </button>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

function RunDetails({
  run,
  changed,
  onDirty,
  onBusy,
}: {
  run: CharacterRun;
  changed: (run: CharacterRun) => void;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [submission, setSubmission] = useState<CharacterSubmission>(
    () =>
      run.submission ?? {
        prompt: run.prompt,
        fileIds: run.images.map((i) => i.fileId),
        service: '',
        model: '',
        note: '',
      },
  );
  const [outcomeKind, setOutcomeKind] = useState<'images' | 'no_image'>('images');
  const [resultFiles, setResultFiles] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const edit = (patch: Partial<CharacterSubmission>) => {
    setSubmission((s) => ({ ...s, ...patch }));
    onDirty(true);
  };
  async function execute(action: () => Promise<void>) {
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  async function upload(files: FileList | null, result: boolean) {
    if (!files?.length) return;
    await execute(async () => {
      for (const file of Array.from(files)) {
        const image = await api.upload(file);
        if (result) setResultFiles((ids) => [...ids, image.fileId]);
        else setSubmission((s) => ({ ...s, fileIds: [...s.fileIds, image.fileId] }));
        onDirty(true);
      }
    });
  }
  /** 보낸 내용과 결과를 한 번에 기록합니다. 결과 기록만 실패하면 제출 기록은 남고 아래 결과 등록 칸이 열립니다. */
  const record = (outcome: object) =>
    execute(async () => {
      const actual = { ...submission, service: submission.service.trim() || '미기록' };
      const recorded = await request<{
        submission: NonNullable<CharacterRun['submission']>;
      }>(`/character-runs/${run.id}/submission`, {
        method: 'POST',
        body: JSON.stringify(actual),
      });
      changed({ ...run, submission: recorded.submission });
      const result = await request<{ outcome: NonNullable<CharacterRun['outcome']> }>(
        `/character-runs/${run.id}/outcome`,
        { method: 'POST', body: JSON.stringify(outcome) },
      );
      changed({ ...run, submission: recorded.submission, outcome: result.outcome });
      onDirty(false);
    });
  const canSubmit = !!submission.prompt.trim() && !!submission.fileIds.length;
  return (
    <section className="run-details">
      <h3>
        버전 {run.revision} · {new Date(run.preparedAt).toLocaleString('ko-KR')}
      </h3>
      {error && <p role="alert">{error}</p>}
      {!run.submission ? (
        <fieldset disabled={busy}>
          <h4>결과 이미지 붙여넣기</h4>
          <p>생성된 이미지를 여기에 붙여넣거나 끌어 놓으세요.</p>
          <ResultImageDropzone disabled={busy} onFiles={(files) => void upload(files, true)} />
          {!!resultFiles.length && (
            <ImageList
              files={resultFiles}
              change={(files) => {
                setResultFiles(files);
                onDirty(true);
              }}
            />
          )}
          <button
            disabled={!resultFiles.length || !canSubmit}
            onClick={() => void record({ status: 'images', fileIds: resultFiles, note: '' })}
          >
            결과 이미지 저장하고 검수하기
          </button>
          <details className="run-advanced">
            <summary>보낸 내용 수정·기록 (선택)</summary>
            <details>
              <summary>요청문이나 첨부를 바꿔 제출했다면 수정</summary>
              <label>
                실제 제출한 입력
                <textarea
                  aria-label="실제 제출한 입력"
                  value={submission.prompt}
                  onChange={(e) => edit({ prompt: e.target.value })}
                />
              </label>
              <ImageList files={submission.fileIds} change={(fileIds) => edit({ fileIds })} />
              <label>
                실제 첨부 이미지 추가
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  onChange={(e) => {
                    void upload(e.target.files, false);
                    e.target.value = '';
                  }}
                />
              </label>
            </details>
            <label>
              사용한 서비스
              <input
                value={submission.service}
                onChange={(e) => edit({ service: e.target.value })}
              />
            </label>
            <details>
              <summary>모델·메모 추가</summary>
              <label>
                사용한 모델 · 모르면 비워 두세요
                <input value={submission.model} onChange={(e) => edit({ model: e.target.value })} />
              </label>
              <label>
                제출 메모
                <textarea
                  aria-label="제출 메모"
                  value={submission.note}
                  onChange={(e) => edit({ note: e.target.value })}
                />
              </label>
            </details>
          </details>
          <details className="run-advanced">
            <summary>이미지를 받지 못했다면</summary>
            <p>
              보낸 내용은 그대로 기록하고 결과는 ‘이미지 없음’으로 남깁니다. 위에서 요청문이나
              첨부를 고쳤다면 고친 내용으로 기록합니다.
            </p>
            <label>
              이미지를 받지 못한 이유
              <textarea
                aria-label="이미지를 받지 못한 이유"
                placeholder="예: 서비스가 요청을 거부함, 오류로 중단됨"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  onDirty(true);
                }}
              />
            </label>
            {!!resultFiles.length && (
              <p>넣어 둔 결과 이미지가 있습니다. 이미지 없이 기록하려면 먼저 제외하세요.</p>
            )}
            <button
              disabled={!note.trim() || !canSubmit || !!resultFiles.length}
              onClick={() => void record({ status: 'no_image', reason: note })}
            >
              이미지 없이 기록
            </button>
          </details>
          <details className="run-advanced">
            <summary>제출 자료 내려받기</summary>
            <p>이 버전의 요청문과 첨부 이미지를 HTML 파일 하나로 받습니다.</p>
            <button onClick={() => void execute(() => downloadCharacterExport(run, 'prepared'))}>
              준비한 제출 자료 내려받기
            </button>
          </details>
        </fieldset>
      ) : (
        <>
          <h4>3. 실제 제출 기록</h4>
          <p>
            {run.submission.service} · {run.submission.model || '모델 미확인'}
          </p>
          <details>
            <summary>실제 제출한 입력·이미지 확인</summary>
            <pre>{run.submission.prompt}</pre>
            <ImageList files={run.submission.fileIds} />
            <p>{run.submission.note}</p>
            <button
              disabled={busy}
              onClick={() => void execute(() => downloadCharacterExport(run, 'prepared'))}
            >
              준비한 제출 자료 내려받기
            </button>
            <button
              disabled={busy}
              onClick={() => void execute(() => downloadCharacterExport(run, 'submitted'))}
            >
              기록한 실제 제출 자료 내려받기
            </button>
          </details>
          {run.outcome ? (
            run.outcome.status === 'no_image' ? (
              <p role="status">결과 이미지 없음 · {run.outcome.reason}</p>
            ) : (
              <>
                <h4>4. 결과 이미지</h4>
                <p role="status">결과 이미지 등록됨 · 아래 검수와 판정을 확인하세요</p>
                <details>
                  <summary>후보 이미지 전체 보기</summary>
                  <div className="run-result-images">
                    <ImageList files={run.outcome.fileIds} />
                  </div>
                </details>
                <p>{run.outcome.note}</p>
                <CharacterViewCrops run={run} onBusy={onBusy} />
                <CharacterAssembly run={run} onBusy={onBusy} />
                <CharacterReview run={run} onDirty={onDirty} onBusy={onBusy} />
              </>
            )
          ) : (
            <fieldset
              disabled={busy}
              onPaste={(event) => {
                if (!event.clipboardData.files.length || event.defaultPrevented) return;
                event.preventDefault();
                void upload(event.clipboardData.files, true);
              }}
            >
              <h4>4. 결과 이미지 등록</h4>
              <label>
                생성 결과
                <select
                  aria-label="생성 결과"
                  value={outcomeKind}
                  onChange={(e) => {
                    setOutcomeKind(e.target.value as typeof outcomeKind);
                    onDirty(true);
                  }}
                >
                  <option value="images">이미지를 받음</option>
                  <option value="no_image">이미지를 받지 못함</option>
                </select>
              </label>
              {outcomeKind === 'images' && (
                <>
                  <ImageList
                    files={resultFiles}
                    change={(files) => {
                      setResultFiles(files);
                      onDirty(true);
                    }}
                  />
                  <ResultImageDropzone
                    disabled={busy}
                    onFiles={(files) => void upload(files, true)}
                  />
                </>
              )}
              <label>
                {outcomeKind === 'images' ? '결과 메모' : '이미지를 받지 못한 이유'}
                <textarea
                  aria-label={outcomeKind === 'images' ? '결과 메모' : '이미지를 받지 못한 이유'}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    onDirty(true);
                  }}
                />
              </label>
              <p>등록한 결과는 이 제출 기록에 고정됩니다. 기준 이미지로 자동 채택하지 않습니다.</p>
              <button
                disabled={outcomeKind === 'images' ? !resultFiles.length : !note.trim()}
                onClick={() =>
                  void execute(async () => {
                    const outcome =
                      outcomeKind === 'images'
                        ? { status: 'images', fileIds: resultFiles, note }
                        : { status: 'no_image', reason: note };
                    const result = await request<{ outcome: NonNullable<CharacterRun['outcome']> }>(
                      `/character-runs/${run.id}/outcome`,
                      { method: 'POST', body: JSON.stringify(outcome) },
                    );
                    changed({ ...run, outcome: result.outcome });
                    onDirty(false);
                  })
                }
              >
                결과 기록
              </button>
            </fieldset>
          )}
        </>
      )}
    </section>
  );
}

export function CharacterRuns({
  characterId,
  revision,
  canPrepare,
  onClose,
  onRetry,
}: {
  characterId: string;
  revision: number;
  canPrepare: boolean;
  onClose: () => void;
  onRetry: (draft: CharacterProduction) => void;
}) {
  const [runs, setRuns] = useState<CharacterRun[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [working, setWorking] = useState(false);
  const autoPrepared = useRef<Promise<CharacterRun> | null>(null);
  useEffect(() => {
    let alive = true;
    request<CharacterRun[]>(`/characters/${characterId}/runs`)
      .then(async (result) => {
        if (!canPrepare || result[0]?.revision === revision) return result;
        autoPrepared.current ??= request<{ run: CharacterRun }>(`/characters/${characterId}/runs`, {
          method: 'POST',
          body: JSON.stringify({ revision }),
        }).then(({ run }) => run);
        const run = await autoPrepared.current;
        return [run, ...result];
      })
      .then((result) => {
        if (!alive) return;
        setRuns(result);
        setSelected(result[0]?.id ?? null);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [characterId, revision, canPrepare]);
  useEffect(() => {
    if (!dirty && !working) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, working]);
  const leave = () => !dirty || window.confirm('아직 기록하지 않은 입력을 버리고 이동할까요?');
  const selectedRun = runs.find((r) => r.id === selected);
  return (
    <Dialog
      title="결과 이미지 저장"
      onClose={() => {
        if (!busy && !working && leave()) onClose();
      }}
    >
      <div className="character-runs">
        {runs.length > 1 && (
          <details className="run-history">
            <summary>이전 결과 보기</summary>
            <div className="run-record-picker">
              <label>
                진행할 제출 기록
                <select
                  aria-label="제출 기록 선택"
                  disabled={busy || working}
                  value={selected ?? ''}
                  onChange={(e) => {
                    if (leave()) {
                      setSelected(e.target.value);
                      setDirty(false);
                    }
                  }}
                >
                  <option value="" disabled>
                    {busy ? '불러오는 중…' : '아직 기록이 없습니다'}
                  </option>
                  {runs.map((r, i) => (
                    <option key={r.id} value={r.id}>
                      #{runs.length - i} · 버전 {r.revision} ·{' '}
                      {r.outcome
                        ? r.outcome.status === 'images'
                          ? '결과 이미지 등록됨'
                          : '이미지 없음'
                        : r.submission
                          ? '결과 미등록'
                          : '제출 준비'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
        )}
        {!canPrepare && <p>작업을 저장하고 미리보기 오류를 해결한 뒤 제출을 준비하세요.</p>}
        {error && <p role="alert">{error}</p>}
        {selectedRun && (
          <RunDetails
            key={selectedRun.id}
            run={selectedRun}
            onDirty={setDirty}
            onBusy={setWorking}
            changed={(next) => setRuns((list) => list.map((r) => (r.id === next.id ? next : r)))}
          />
        )}
        {selectedRun?.outcome && (
          <button
            disabled={busy || working || !canPrepare}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const { run } = await request<{ run: CharacterRun }>(
                  `/characters/${characterId}/runs`,
                  {
                    method: 'POST',
                    body: JSON.stringify({ revision }),
                  },
                );
                setRuns((list) => [run, ...list]);
                setSelected(run.id);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            새 결과 이미지 등록
          </button>
        )}
        {selectedRun?.outcome && (
          <>
            <button
              disabled={busy || working}
              onClick={async () => {
                if (!leave()) return;
                setBusy(true);
                setError('');
                try {
                  const { draft } = await request<{ draft: CharacterProduction }>(
                    `/character-runs/${selectedRun.id}/retry`,
                  );
                  onRetry(draft);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              이 제출 설정으로 수정·재시도
            </button>
            <p>
              제출 당시 원본·설정으로 새 작업을 엽니다. 결과 후보나 외부에서 바꾼 입력은 자동으로
              가져오지 않습니다.
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}
