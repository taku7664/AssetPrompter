import { useEffect, useState } from 'react';
import type { CharacterRun, CharacterSubmission } from '../core/character-runs.ts';
import { api, request } from './api.ts';
import { Dialog } from './Dialog.tsx';
import { CharacterReview } from './CharacterReview.tsx';
import { downloadCharacterExport } from './character-export.ts';
import type { CharacterProduction } from '../core/character-production.ts';
import { CharacterAssembly } from './CharacterAssembly.tsx';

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
  const [confirmed, setConfirmed] = useState(false);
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
  return (
    <section className="run-details">
      <h3>
        버전 {run.revision} · {new Date(run.preparedAt).toLocaleString('ko-KR')}
      </h3>
      <button
        disabled={busy}
        onClick={() => void execute(() => downloadCharacterExport(run, 'prepared'))}
      >
        준비한 제출 자료 내려받기
      </button>
      {run.submission && (
        <button
          disabled={busy}
          onClick={() => void execute(() => downloadCharacterExport(run, 'submitted'))}
        >
          기록한 실제 제출 자료 내려받기
        </button>
      )}
      <p>
        요청문과 참조 원본이 들어 있는 HTML 파일입니다. 열어서 요청문과 이미지를 각각 내려받으세요.
        작성 중인 미기록 변경은 포함하지 않습니다.
      </p>
      <details>
        <summary>준비 당시 입력·첨부 역할</summary>
        <pre>{run.prompt}</pre>
        <ol>
          {run.images.map((i, index) => (
            <li key={index}>
              {i.role}
              {i.ignore && ` · 제외: ${i.ignore}`}
            </li>
          ))}
        </ol>
        <p>분량 기준: {run.maxCharacters === null ? '제한 없음' : `${run.maxCharacters}문자`}</p>
      </details>
      {error && <p role="alert">{error}</p>}
      {!run.submission ? (
        <fieldset disabled={busy}>
          <p>
            외부 서비스에 직접 제출한 내용으로 맞춘 뒤 기록하세요. 이 버튼은 생성 요청을 보내지
            않습니다.
          </p>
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
          <label>
            사용한 서비스
            <input value={submission.service} onChange={(e) => edit({ service: e.target.value })} />
          </label>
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
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            위 입력과 이미지 순서로 실제 제출했습니다
          </label>
          <button
            disabled={
              !confirmed ||
              !submission.service.trim() ||
              !submission.prompt.trim() ||
              !submission.fileIds.length
            }
            onClick={() =>
              void execute(async () => {
                const result = await request<{
                  submission: NonNullable<CharacterRun['submission']>;
                }>(`/character-runs/${run.id}/submission`, {
                  method: 'POST',
                  body: JSON.stringify(submission),
                });
                changed({ ...run, submission: result.submission });
                onDirty(false);
              })
            }
          >
            실제 제출 기록
          </button>
        </fieldset>
      ) : (
        <>
          <h4>실제 제출 기록</h4>
          <p>
            {run.submission.service} · {run.submission.model || '모델 미확인'}
          </p>
          <details>
            <summary>실제 제출한 입력·이미지 확인</summary>
            <pre>{run.submission.prompt}</pre>
            <ImageList files={run.submission.fileIds} />
            <p>{run.submission.note}</p>
          </details>
          {run.outcome ? (
            run.outcome.status === 'no_image' ? (
              <p role="status">결과 이미지 없음 · {run.outcome.reason}</p>
            ) : (
              <>
                <p role="status">결과 이미지 등록됨 · 아래 검수와 판정을 확인하세요</p>
                <details>
                  <summary>후보 이미지 전체 보기</summary>
                  <div className="run-result-images">
                    <ImageList files={run.outcome.fileIds} />
                  </div>
                </details>
                <p>{run.outcome.note}</p>
                <CharacterAssembly run={run} onBusy={onBusy} />
                <CharacterReview run={run} onDirty={onDirty} onBusy={onBusy} />
              </>
            )
          ) : (
            <fieldset disabled={busy}>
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
                  <label>
                    생성 결과 이미지 추가
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={(e) => {
                        void upload(e.target.files, true);
                        e.target.value = '';
                      }}
                    />
                  </label>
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
  maxCharacters,
  onClose,
  onRetry,
}: {
  characterId: string;
  revision: number;
  canPrepare: boolean;
  maxCharacters?: number;
  onClose: () => void;
  onRetry: (draft: CharacterProduction) => void;
}) {
  const [runs, setRuns] = useState<CharacterRun[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    let alive = true;
    request<CharacterRun[]>(`/characters/${characterId}/runs`)
      .then((result) => {
        if (alive) {
          setRuns(result);
          setSelected(result[0]?.id ?? null);
        }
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
  }, [characterId]);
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
      title="제출과 결과 기록"
      onClose={() => {
        if (!busy && !working && leave()) onClose();
      }}
    >
      <div className="character-runs">
        <p>준비한 입력과 실제 제출한 내용을 따로 보관합니다.</p>
        <button
          disabled={busy || working || !selectedRun}
          onClick={async () => {
            if (!selectedRun || !leave()) return;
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
        <button
          disabled={busy || working || !canPrepare}
          onClick={async () => {
            if (!leave()) return;
            setBusy(true);
            setError('');
            try {
              const { run } = await request<{ run: CharacterRun }>(
                `/characters/${characterId}/runs`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    revision,
                    ...(maxCharacters === undefined ? {} : { maxCharacters }),
                  }),
                },
              );
              setRuns((list) => [run, ...list]);
              setSelected(run.id);
              setDirty(false);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          현재 저장 버전으로 제출 준비
        </button>
        {!canPrepare && <p>작업을 저장하고 미리보기 오류를 해결한 뒤 제출을 준비하세요.</p>}
        {error && <p role="alert">{error}</p>}
        <label>
          제출 기록 선택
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
                    ? '검수 전 후보'
                    : '이미지 없음'
                  : r.submission
                    ? '결과 미등록'
                    : '제출 준비'}
              </option>
            ))}
          </select>
        </label>
        {selectedRun && (
          <RunDetails
            key={selectedRun.id}
            run={selectedRun}
            onDirty={setDirty}
            onBusy={setWorking}
            changed={(next) => setRuns((list) => list.map((r) => (r.id === next.id ? next : r)))}
          />
        )}
      </div>
    </Dialog>
  );
}
