import { useEffect, useState } from 'react';
import type { SceneRun, SceneSubmission } from '../core/scene-runs.ts';
import type { Scene } from '../core/scene.ts';
import { Dialog } from './shared/Dialog.tsx';
import { api, request } from './api.ts';
import { SceneReviewPanel } from './SceneReviewPanel.tsx';
import { SceneDecisionPanel } from './SceneDecisionPanel.tsx';

function ImageList({
  files,
  label,
  change,
}: {
  files: string[];
  label: string;
  change?: (files: string[]) => void;
}) {
  return (
    <div className="scene-run-images">
      {!files.length && <p>이미지 없음</p>}
      {files.map((file, index) => (
        <figure key={`${index}-${file}`}>
          <a href={`/api/images/${file}`} target="_blank" rel="noreferrer">
            <img src={`/api/images/${file}`} alt={`${label} ${index + 1}`} />
          </a>
          <figcaption>
            {label} {index + 1}
          </figcaption>
          {change && (
            <div className="costume-row">
              <button
                disabled={index === 0}
                aria-label={`${label} ${index + 1} 앞으로`}
                onClick={() => {
                  const next = [...files];
                  [next[index - 1], next[index]] = [next[index], next[index - 1]];
                  change(next);
                }}
              >
                앞으로
              </button>
              <button
                disabled={index === files.length - 1}
                aria-label={`${label} ${index + 1} 뒤로`}
                onClick={() => {
                  const next = [...files];
                  [next[index + 1], next[index]] = [next[index], next[index + 1]];
                  change(next);
                }}
              >
                뒤로
              </button>
              <button
                aria-label={`${label} ${index + 1} 제거`}
                onClick={() => change(files.filter((_, i) => i !== index))}
              >
                제거
              </button>
            </div>
          )}
        </figure>
      ))}
    </div>
  );
}

/** 외부에서 실제 제출한 내용과 받은 결과를 기록합니다. 생성 요청을 보내지 않습니다. */
export function SceneRunDialog({
  record,
  onUpdate,
  onClose,
  onRetry,
}: {
  record: SceneRun;
  onUpdate: (record: SceneRun) => void;
  onClose: () => void;
  onRetry: (draft: Scene) => void;
}) {
  const [submission, setSubmission] = useState<SceneSubmission>({
    prompt: '',
    fileIds: [],
    service: '',
    model: '',
    note: '',
  });
  const [resultFiles, setResultFiles] = useState<string[]>([]);
  const [resultKind, setResultKind] = useState<'images' | 'no_image'>('images');
  const [resultNote, setResultNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [decisionDirty, setDecisionDirty] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!dirty && !reviewDirty && !decisionDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, reviewDirty, decisionDirty]);
  const mayDiscard = () =>
    (!dirty && !reviewDirty && !decisionDirty) || confirm('아직 기록하지 않은 입력을 버릴까요?');
  const close = () => {
    if (!busy && !reviewBusy && !decisionBusy && mayDiscard()) onClose();
  };
  const change = (next: SceneSubmission) => {
    setSubmission(next);
    setDirty(true);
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
  const upload = (files: File[], target: 'submission' | 'result') =>
    void run(async () => {
      // 순서대로 추가하며 중간에 업로드가 실패해도 이미 등록한 파일은 화면에서 유지합니다.
      for (const file of files) {
        const image = await api.upload(file);
        if (target === 'submission')
          setSubmission((s) => ({ ...s, fileIds: [...s.fileIds, image.fileId] }));
        else setResultFiles((items) => [...items, image.fileId]);
        setDirty(true);
      }
      setMessage('이미지를 등록했습니다. 내용을 확인한 뒤 기록 버튼을 누르세요.');
    });
  const persist = (kind: 'submission' | 'outcome', value: unknown) =>
    void run(async () => {
      const saved = await request<SceneRun>(`/scene-runs/${record.id}/${kind}`, {
        method: 'POST',
        body: JSON.stringify(value),
      });
      onUpdate(saved);
      setDirty(false);
      setMessage(
        kind === 'submission'
          ? '실제 제출을 기록했습니다.'
          : '결과를 기록했습니다. 기준으로 채택한 것은 아닙니다.',
      );
    });
  const download = (mode: 'prepared' | 'submitted') =>
    void run(async () => {
      const response = await fetch(`/api/scene-runs/${record.id}/export?mode=${mode}`);
      if (!response.ok) throw new Error((await response.json()).error);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `scene-${mode}.html`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  return (
    <Dialog title="장면 제출·결과 기록" onClose={close}>
      <div className="scene-run">
        {record.snapshot.mode === 'original_trial' && (
          <p className="guide-notice">
            원본 시험 기록 · 이 결과는 기준 제작·검수 완료를 뜻하지 않습니다.
          </p>
        )}
        <p>
          준비한 버전 v{record.revision} · {new Date(record.preparedAt).toLocaleString('ko-KR')}
        </p>
        <p className="costume-hint">
          외부 서비스에서 직접 생성한 뒤 실제 입력과 결과를 기록하세요. 기록은 덮어쓰지 않으며, 다른
          시도는 새 제출 준비로 남깁니다.
        </p>
        <p role="status">
          {busy
            ? '처리 중입니다…'
            : message || (dirty ? '아직 기록하지 않은 변경이 있습니다.' : '')}
        </p>
        {error && (
          <p role="alert" className="scene-error">
            {error}
          </p>
        )}
        <fieldset disabled={busy || reviewBusy || decisionBusy}>
          <details>
            <summary>준비 당시 입력과 첨부</summary>
            <pre>{record.prompt}</pre>
            <ImageList label="준비 이미지" files={record.images.map((i) => i.fileId)} />
            {record.images.map((i) => (
              <p key={i.number}>
                이미지 {i.number}: {i.role} · 적용하지 않을 특징: {i.ignore}
              </p>
            ))}
            <button onClick={() => download('prepared')}>준비한 입력 내려받기</button>
          </details>
          <section>
            <h3>실제 제출</h3>
            {record.submission ? (
              <>
                <p>
                  {record.submission.service} · {record.submission.model || '모델 미기록'} ·{' '}
                  {new Date(record.submission.recordedAt).toLocaleString('ko-KR')}
                </p>
                <pre aria-label="기록한 실제 제출문">{record.submission.prompt}</pre>
                <p>{record.submission.note}</p>
                <ImageList label="실제 첨부" files={record.submission.fileIds} />
                <button onClick={() => download('submitted')}>실제 제출 입력 내려받기</button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    if (dirty && !confirm('작성 중인 제출문과 첨부를 준비한 내용으로 바꿀까요?'))
                      return;
                    change({
                      ...submission,
                      prompt: record.prompt,
                      fileIds: record.images.map((i) => i.fileId),
                    });
                  }}
                >
                  준비한 문구·첨부를 입력 칸에 불러오기
                </button>
                <p className="costume-hint">
                  불러온 뒤 외부 서비스에서 실제로 보낸 내용과 순서를 맞추세요. 불러오기만으로 제출
                  기록을 만들지는 않습니다.
                </p>
                <label>
                  실제로 보낸 문구
                  <textarea
                    aria-label="실제로 보낸 문구"
                    value={submission.prompt}
                    onChange={(e) => change({ ...submission, prompt: e.target.value })}
                  />
                </label>
                <ImageList
                  label="제출 첨부"
                  files={submission.fileIds}
                  change={(fileIds) => change({ ...submission, fileIds })}
                />
                <label>
                  실제로 첨부한 이미지 추가
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      e.target.value = '';
                      upload(files, 'submission');
                    }}
                  />
                </label>
                {(['service', 'model', 'note'] as const).map((key) => (
                  <label key={key}>
                    {
                      {
                        service: '사용한 서비스',
                        model: '사용한 모델 (선택)',
                        note: '제출 메모 (선택)',
                      }[key]
                    }
                    <input
                      value={submission[key]}
                      onChange={(e) => change({ ...submission, [key]: e.target.value })}
                    />
                  </label>
                ))}
                <button
                  disabled={!submission.prompt.trim() || !submission.service.trim()}
                  onClick={() => persist('submission', submission)}
                >
                  실제 제출 기록
                </button>
              </>
            )}
          </section>
          <section>
            <h3>생성 결과</h3>
            {!record.submission ? (
              <p>실제 제출을 기록한 뒤 결과를 등록하세요.</p>
            ) : record.outcome ? (
              <>
                {record.outcome.status === 'images' ? (
                  <>
                    <ImageList label="결과 후보" files={record.outcome.fileIds} />
                    {record.outcome.fileIds.map((file, index) => (
                      <button
                        key={file}
                        disabled={busy || reviewBusy || reviewDirty}
                        onClick={async () => {
                          setBusy(true);
                          setError('');
                          try {
                            onRetry(
                              await request<Scene>(`/scene-runs/${record.id}/branch`, {
                                method: 'POST',
                                body: JSON.stringify({ candidateFileId: file }),
                              }),
                            );
                          } catch (e) {
                            setError((e as Error).message);
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        결과 후보 {index + 1}에서 계속
                      </button>
                    ))}
                    <p>{record.outcome.note}</p>
                  </>
                ) : (
                  <p>이미지 없음: {record.outcome.reason}</p>
                )}
                <p className="costume-hint">
                  결과 등록은 기준 채택이 아닙니다. 재시도에서도 이 후보를 자동으로 참조하지
                  않습니다.
                </p>
              </>
            ) : (
              <>
                <label>
                  결과 종류
                  <select
                    aria-label="결과 종류"
                    value={resultKind}
                    onChange={(e) => {
                      setResultKind(e.target.value as typeof resultKind);
                      setDirty(true);
                    }}
                  >
                    <option value="images">이미지를 받음</option>
                    <option value="no_image">이미지를 받지 못함</option>
                  </select>
                </label>
                {resultKind === 'images' ? (
                  <>
                    <label>
                      결과 이미지 등록
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          const files = Array.from(e.target.files ?? []);
                          e.target.value = '';
                          upload(files, 'result');
                        }}
                      />
                    </label>
                    <ImageList
                      label="등록할 결과"
                      files={resultFiles}
                      change={(files) => {
                        setResultFiles(files);
                        setDirty(true);
                      }}
                    />
                    <label>
                      결과 메모
                      <textarea
                        value={resultNote}
                        onChange={(e) => {
                          setResultNote(e.target.value);
                          setDirty(true);
                        }}
                      />
                    </label>
                  </>
                ) : (
                  <label>
                    이미지를 받지 못한 이유
                    <textarea
                      value={reason}
                      onChange={(e) => {
                        setReason(e.target.value);
                        setDirty(true);
                      }}
                    />
                  </label>
                )}
                <button
                  disabled={
                    resultKind === 'images'
                      ? !resultFiles.length || resultFiles.length > 20
                      : !reason.trim()
                  }
                  onClick={() =>
                    persist(
                      'outcome',
                      resultKind === 'images'
                        ? { status: 'images', fileIds: resultFiles, note: resultNote }
                        : { status: 'no_image', reason },
                    )
                  }
                >
                  결과 기록
                </button>
                {resultFiles.length > 20 && (
                  <p role="alert">결과 이미지는 한 기록에 20장까지 등록하세요.</p>
                )}
              </>
            )}
          </section>
          {record.outcome?.status === 'images' && (
            <>
              <SceneReviewPanel
                record={record}
                onDirty={setReviewDirty}
                onBusy={setReviewBusy}
                onRetryReview={(revision) =>
                  void run(async () => {
                    const retry = await request<Scene>(
                      `/scene-runs/${record.id}/retry?reviewRevision=${revision}`,
                    );
                    onRetry(retry);
                  })
                }
              />
              <SceneDecisionPanel
                record={record}
                reviewDirty={reviewDirty}
                onDirty={setDecisionDirty}
                onBusy={setDecisionBusy}
              />
            </>
          )}
          <section>
            <h3>다음 시도</h3>
            <p className="costume-hint">
              준비 당시 조합을 새 작업으로 복사합니다. 실제 제출에서 수정한 문구나 결과 이미지를
              기준으로 자동 채택하지 않습니다.
            </p>
            <button
              onClick={() => {
                if (mayDiscard())
                  void run(async () => {
                    const retry = await request<Scene>(`/scene-runs/${record.id}/retry`);
                    onRetry(retry);
                  });
              }}
            >
              이 기록에서 재시도 시작
            </button>
          </section>
        </fieldset>
      </div>
    </Dialog>
  );
}
