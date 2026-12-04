import { useCallback, useEffect, useState } from 'react';
import type { Costume } from '../core/costume.ts';
import type {
  CostumeRun,
  CostumeReview,
  CostumeReviewInput,
  CostumeReviewTarget,
} from '../core/costume-runs.ts';
import type { CharacterDecision } from '../core/character-decision.ts';
import type { CharacterSubmission } from '../core/character-runs.ts';
import { api, request } from './api.ts';
import { Dialog } from './shared/Dialog.tsx';
import { CostumeQuickReview } from './CostumeQuickReview.tsx';
import { downloadCharacterExport } from './character-export.ts';
import { groupCostumeReviewTargets } from '../core/costume-review-groups.ts';

type Details = {
  run: CostumeRun;
  schemaVersion: 1 | 2;
  targets: CostumeReviewTarget[];
  reviews: CostumeReview[];
  decisions: CharacterDecision[];
};
const blankSubmission: CharacterSubmission = {
  prompt: '',
  fileIds: [],
  service: '',
  model: '',
  note: '',
};
const blankReview: CostumeReviewInput = { candidateFileId: '', items: [], note: '' };

export function CostumeRuns({
  costumeId,
  revision,
  onClose,
  onRetry,
}: {
  costumeId: string;
  revision: number;
  onClose: () => void;
  onRetry: (draft: Costume) => void;
}) {
  const [runs, setRuns] = useState<CostumeRun[]>([]);
  const [details, setDetails] = useState<Details | null>(null);
  const [submission, setSubmission] = useState(blankSubmission);
  const [review, setReview] = useState(blankReview);
  const [outcomeFiles, setOutcomeFiles] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<'accepted' | 'rejected' | 'preview'>('preview');
  const [decisionReason, setDecisionReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const active = details?.run;
  const execute = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const load = useCallback(
    async (id: string) => {
      const result = await request<Details>(`/costume-runs/${id}`);
      setDetails(result);
      setSubmission(
        result.run.submission ?? {
          ...blankSubmission,
          prompt: result.run.prompt,
          fileIds: result.run.images.map((i) => i.fileId),
        },
      );
      const latest = result.reviews[0];
      setReview(
        latest
          ? { candidateFileId: latest.candidateFileId, items: latest.items, note: latest.note }
          : {
              ...blankReview,
              candidateFileId:
                result.run.outcome?.status === 'images' ? result.run.outcome.fileIds[0] : '',
            },
      );
      setOutcomeFiles([]);
      setReason('');
      setDecisionReason('');
      setDirty(false);
      setRuns(await request<CostumeRun[]>(`/costumes/${costumeId}/runs`));
    },
    [costumeId],
  );
  useEffect(() => {
    void request<CostumeRun[]>(`/costumes/${costumeId}/runs`)
      .then(async (items) => {
        setRuns(items);
        if (items[0]) await load(items[0].id);
      })
      .catch((e) => setError(e.message));
  }, [costumeId, load]);
  useEffect(() => {
    if (!dirty && !decisionReason) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, decisionReason]);
  const leave = () =>
    !busy && (!(dirty || decisionReason) || confirm('저장하지 않은 기록을 버릴까요?'));
  const editItem = (index: number, edit: (item: CostumeReviewInput['items'][number]) => void) => {
    const next = structuredClone(review);
    edit(next.items[index]);
    setReview(next);
    setDirty(true);
  };
  return (
    <Dialog
      title={active?.outcome ? '결과 비교·검수' : '제출과 결과 기록'}
      onClose={() => {
        if (leave()) onClose();
      }}
    >
      <div className="costume-runs">
        <p>
          {active?.outcome
            ? '저장한 원본과 결과를 비교하고, 차이가 있으면 검수에 남기세요.'
            : `저장 버전 ${revision}에서 제출을 준비합니다. 내보내기는 실제 생성 요청이 아닙니다.`}
        </p>
        {error && (
          <p role="alert" className="costume-error">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        <fieldset disabled={busy}>
          <legend>작업 기록</legend>
          {!active?.outcome && (
            <button
              onClick={() => {
                if (!leave()) return;
                void execute(async () => {
                  const run = await request<CostumeRun>(`/costumes/${costumeId}/runs`, {
                    method: 'POST',
                    body: JSON.stringify({ revision }),
                  });
                  await load(run.id);
                });
              }}
            >
              현재 저장 버전으로 제출 준비
            </button>
          )}
          <select
            aria-label="작업 기록 선택"
            value={active?.id ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              if (id && leave()) void execute(() => load(id));
            }}
          >
            <option value="">{runs.length ? '작업 기록 선택' : '아직 기록이 없습니다'}</option>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.preparedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} · 버전{' '}
                {r.revision} · {r.outcome ? '결과 기록됨' : r.submission ? '실제 제출됨' : '준비됨'}
              </option>
            ))}
          </select>
        </fieldset>
        {active && (
          <fieldset disabled={busy}>
            <legend>{active.outcome ? '결과 검수' : '준비한 자료'}</legend>
            <details open={!active.outcome}>
              <summary>제출 자료와 기록</summary>
              <details>
                <summary>준비한 요청문</summary>
                <pre>{active.prompt}</pre>
              </details>
              <button
                onClick={() =>
                  void execute(() => downloadCharacterExport(active, 'prepared', 'costume'))
                }
              >
                준비한 의상 제출 자료 내려받기
              </button>
              {active.submission && (
                <button
                  onClick={() =>
                    void execute(() => downloadCharacterExport(active, 'submitted', 'costume'))
                  }
                >
                  실제 의상 제출 자료 내려받기
                </button>
              )}
              <button
                onClick={() => {
                  if (!leave()) return;
                  void execute(async () => {
                    onRetry(await request<Costume>(`/costume-runs/${active.id}/retry`));
                  });
                }}
              >
                이 제출 설정으로 의상 재시도
              </button>
              <details>
                <summary>
                  실제 제출 내용{' '}
                  {active.submission ? '· 기록됨' : '· 외부 서비스에 보낸 뒤 기록하세요'}
                </summary>
                <fieldset disabled={busy || !!active.submission}>
                  <legend>실제 보낸 입력</legend>
                  <label>
                    실제 의상 제출문
                    <textarea
                      value={submission.prompt}
                      onChange={(e) => {
                        setSubmission({ ...submission, prompt: e.target.value });
                        setDirty(true);
                      }}
                    />
                  </label>
                  <label>
                    사용한 서비스
                    <input
                      value={submission.service}
                      onChange={(e) => {
                        setSubmission({ ...submission, service: e.target.value });
                        setDirty(true);
                      }}
                    />
                  </label>
                  <label>
                    모델 (알고 있는 경우)
                    <input
                      value={submission.model}
                      onChange={(e) => {
                        setSubmission({ ...submission, model: e.target.value });
                        setDirty(true);
                      }}
                    />
                  </label>
                  {submission.fileIds.map((file, index) => (
                    <div className="costume-row" key={`${file}:${index}`}>
                      <img
                        className="costume-run-thumb"
                        src={`/api/images/${file}`}
                        alt={`실제 첨부 ${index + 1}`}
                      />
                      <span>{index + 1}번째</span>
                      <button
                        disabled={!index}
                        onClick={() => {
                          const ids = [...submission.fileIds];
                          [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
                          setSubmission({ ...submission, fileIds: ids });
                          setDirty(true);
                        }}
                      >
                        앞으로
                      </button>
                      <button
                        onClick={() => {
                          setSubmission({
                            ...submission,
                            fileIds: submission.fileIds.filter((_, n) => n !== index),
                          });
                          setDirty(true);
                        }}
                      >
                        첨부 제외
                      </button>
                    </div>
                  ))}
                  <label>
                    실제로 첨부한 이미지 추가
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file)
                          void execute(async () => {
                            const image = await api.upload(file);
                            setSubmission({
                              ...submission,
                              fileIds: [...submission.fileIds, image.fileId],
                            });
                            setDirty(true);
                          });
                      }}
                    />
                  </label>
                  <label>
                    실제 제출 메모
                    <textarea
                      value={submission.note}
                      onChange={(e) => {
                        setSubmission({ ...submission, note: e.target.value });
                        setDirty(true);
                      }}
                    />
                  </label>
                  <button
                    onClick={() =>
                      void execute(async () => {
                        await request(`/costume-runs/${active.id}/submission`, {
                          method: 'POST',
                          body: JSON.stringify(submission),
                        });
                        await load(active.id);
                        setMessage('실제 제출을 기록했습니다.');
                      })
                    }
                  >
                    실제 의상 제출 기록
                  </button>
                </fieldset>
              </details>
              {active.submission && !active.outcome && (
                <fieldset>
                  <legend>외부 생성 결과</legend>
                  <label>
                    의상 후보 이미지 등록
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const selected = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        void execute(async () => {
                          const ids = [...outcomeFiles];
                          for (const file of selected) ids.push((await api.upload(file)).fileId);
                          setOutcomeFiles(ids);
                          setDirty(true);
                        });
                      }}
                    />
                  </label>
                  <p>등록 대기 이미지 {outcomeFiles.length}장</p>
                  <button
                    disabled={!outcomeFiles.length}
                    onClick={() =>
                      void execute(async () => {
                        await request(`/costume-runs/${active.id}/outcome`, {
                          method: 'POST',
                          body: JSON.stringify({
                            status: 'images',
                            fileIds: outcomeFiles,
                            note: '',
                          }),
                        });
                        await load(active.id);
                      })
                    }
                  >
                    의상 결과 이미지 기록
                  </button>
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
                  <button
                    disabled={!reason.trim() || !!outcomeFiles.length}
                    onClick={() =>
                      void execute(async () => {
                        await request(`/costume-runs/${active.id}/outcome`, {
                          method: 'POST',
                          body: JSON.stringify({ status: 'no_image', reason }),
                        });
                        await load(active.id);
                      })
                    }
                  >
                    이미지 없음 기록
                  </button>
                </fieldset>
              )}
            </details>
            {active.outcome?.status === 'no_image' && <p>이미지 없음: {active.outcome.reason}</p>}
            {active.outcome?.status === 'images' && active.submission && (
              <>
                <h3>원본·후보 비교</h3>
                <p>
                  {details.schemaVersion === 2
                    ? '구성품별 앞뒤의 구조·세부·추정 영역을 확인하고 가장 큰 차이부터 적으세요.'
                    : '패널별 구조·세부·추정 영역을 따로 확인하고 가장 큰 차이부터 적으세요.'}
                </p>
                {details.schemaVersion === 1 && (
                  <label>
                    검수할 의상 후보
                    <select
                      value={review.candidateFileId}
                      onChange={(e) => {
                        if (!leave()) return;
                        const file = e.target.value;
                        const previous = details.reviews.find((r) => r.candidateFileId === file);
                        setReview(
                          previous
                            ? { candidateFileId: file, items: previous.items, note: previous.note }
                            : { candidateFileId: file, items: [], note: '' },
                        );
                        setDirty(true);
                      }}
                    >
                      {active.outcome.fileIds.map((file, i) => (
                        <option value={file} key={`${file}:${i}`}>
                          후보 {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="costume-compare">
                  <div>
                    {active.submission.fileIds.map((file, i) => (
                      <figure key={`${file}:${i}`}>
                        <figcaption>실제 참조 {i + 1}</figcaption>
                        <a href={`/api/images/${file}`} target="_blank" rel="noreferrer">
                          <img src={`/api/images/${file}`} alt={`비교 원본 ${i + 1}`} />
                        </a>
                      </figure>
                    ))}
                  </div>
                  <div>
                    {(details.schemaVersion === 2
                      ? active.outcome.fileIds
                      : [review.candidateFileId]
                    ).map((fileId, index) => (
                      <figure key={fileId}>
                        <figcaption>
                          {details.schemaVersion === 2 ? `${index + 1}번째 시트` : '검수 후보'} ·
                          클릭하면 원본 크기로 열립니다
                        </figcaption>
                        <a href={`/api/images/${fileId}`} target="_blank" rel="noreferrer">
                          <img src={`/api/images/${fileId}`} alt={`의상 검수 시트 ${index + 1}`} />
                        </a>
                      </figure>
                    ))}
                  </div>
                </div>
                {details.schemaVersion === 2 && (
                  <CostumeQuickReview
                    groups={groupCostumeReviewTargets(details.targets)}
                    review={review}
                    dirty={dirty}
                    busy={busy}
                    hasSavedReview={details.reviews.length > 0}
                    verdict={status}
                    verdictReason={decisionReason}
                    onReviewChange={(next) => {
                      setReview(next);
                      setDirty(true);
                    }}
                    onSaveReview={() =>
                      void execute(async () => {
                        await request(`/costume-runs/${active.id}/reviews`, {
                          method: 'POST',
                          body: JSON.stringify({
                            review,
                            revision: details.reviews[0]?.revision ?? 0,
                          }),
                        });
                        await load(active.id);
                        setMessage('검수를 저장했습니다.');
                      })
                    }
                    onVerdictChange={setStatus}
                    onVerdictReasonChange={setDecisionReason}
                    onSaveVerdict={() =>
                      void execute(async () => {
                        await request(`/costume-runs/${active.id}/decisions`, {
                          method: 'POST',
                          body: JSON.stringify({
                            decision: {
                              reviewRevision: details.reviews[0].revision,
                              status,
                              reason: decisionReason,
                            },
                            revision: details.decisions[0]?.revision ?? 0,
                          }),
                        });
                        await load(active.id);
                        setMessage('판정을 저장했습니다.');
                      })
                    }
                  />
                )}
                <details className="costume-review-detail" open={details.schemaVersion === 1}>
                  <summary>세부 검수 항목 직접 편집</summary>
                  <details>
                    <summary>
                      제출 당시 검수 목표 · {review.items.length}/{details.targets.length}개 기록 중
                    </summary>
                    {details.targets.map((target) => (
                      <div className="costume-target" key={target.id}>
                        <span>{target.target}</span>
                        <button
                          disabled={review.items.some((item) => item.id === target.id)}
                          onClick={() => {
                            setReview({
                              ...review,
                              items: [
                                ...review.items,
                                {
                                  ...target,
                                  input: 'unchecked',
                                  verdict: 'unverifiable',
                                  region: '',
                                  observation: '',
                                },
                              ],
                            });
                            setDirty(true);
                          }}
                        >
                          검수에 추가
                        </button>
                      </div>
                    ))}
                  </details>
                  {review.items.map((item, i) => (
                    <fieldset key={item.id}>
                      <legend>검수 {i + 1}</legend>
                      <p>{item.target}</p>
                      <label>
                        입력 전달 확인
                        <select
                          value={item.input}
                          onChange={(e) =>
                            editItem(i, (v) => {
                              v.input = e.target.value as typeof item.input;
                            })
                          }
                        >
                          <option value="unchecked">아직 확인하지 않음</option>
                          <option value="present">실제 입력에 있음</option>
                          <option value="missing">실제 입력에서 누락</option>
                        </select>
                      </label>
                      <label>
                        검수 부위
                        <input
                          value={item.region}
                          onChange={(e) =>
                            editItem(i, (v) => {
                              v.region = e.target.value;
                            })
                          }
                        />
                      </label>
                      <label>
                        의상 검수 판정
                        <select
                          aria-label="의상 검수 판정"
                          value={item.verdict}
                          onChange={(e) =>
                            editItem(i, (v) => {
                              v.verdict = e.target.value as typeof item.verdict;
                            })
                          }
                        >
                          <option value="unverifiable">확인 불가</option>
                          <option value="match">일치</option>
                          <option value="mismatch">불일치</option>
                        </select>
                      </label>
                      <label>
                        관찰 근거
                        <textarea
                          value={item.observation}
                          onChange={(e) =>
                            editItem(i, (v) => {
                              v.observation = e.target.value;
                            })
                          }
                        />
                      </label>
                      <button
                        onClick={() => {
                          setReview({
                            ...review,
                            items: review.items.filter((_, index) => index !== i),
                          });
                          setDirty(true);
                        }}
                      >
                        검수 항목 제거
                      </button>
                    </fieldset>
                  ))}
                  <button
                    disabled={!review.items.length}
                    onClick={() =>
                      void execute(async () => {
                        await request(`/costume-runs/${active.id}/reviews`, {
                          method: 'POST',
                          body: JSON.stringify({
                            review,
                            revision: details.reviews[0]?.revision ?? 0,
                          }),
                        });
                        await load(active.id);
                        setMessage('의상 검수를 새 버전으로 저장했습니다.');
                      })
                    }
                  >
                    의상 검수 저장
                  </button>
                  <fieldset disabled={dirty || !details.reviews.length}>
                    <legend>저장한 최신 검수로 판정</legend>
                    <p>
                      전체 목표의 입력 전달과 일치를 기록해야 채택할 수 있습니다. 자동 이미지 판정은
                      아닙니다.
                    </p>
                    <label>
                      최종 의상 판정
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as typeof status)}
                      >
                        <option value="preview">미리보기로 보관</option>
                        <option value="rejected">반려</option>
                        <option value="accepted">기준 자료로 채택</option>
                      </select>
                    </label>
                    <label>
                      판정 이유
                      <textarea
                        value={decisionReason}
                        onChange={(e) => setDecisionReason(e.target.value)}
                      />
                    </label>
                    <button
                      disabled={!decisionReason.trim()}
                      onClick={() =>
                        void execute(async () => {
                          await request(`/costume-runs/${active.id}/decisions`, {
                            method: 'POST',
                            body: JSON.stringify({
                              decision: {
                                reviewRevision: details.reviews[0].revision,
                                status,
                                reason: decisionReason,
                              },
                              revision: details.decisions[0]?.revision ?? 0,
                            }),
                          });
                          await load(active.id);
                          setMessage('의상 판정을 기록했습니다.');
                        })
                      }
                    >
                      의상 판정 저장
                    </button>
                  </fieldset>
                </details>
                <details>
                  <summary>검수·판정 이력</summary>
                  {details.reviews.map((r) => (
                    <details key={r.revision}>
                      <summary>
                        검수 v{r.revision} · {r.recordedAt} ·{' '}
                        {r.items.filter((i) => i.verdict !== 'match').length}개 불일치 또는 확인
                        불가
                      </summary>
                      <a href={`/api/images/${r.candidateFileId}`} target="_blank" rel="noreferrer">
                        이 검수의 후보 보기
                      </a>
                      {r.items.map((item) => (
                        <p key={item.id}>
                          {item.target} / {item.region} /{' '}
                          {item.input === 'present'
                            ? '입력에 있음'
                            : item.input === 'missing'
                              ? '입력 누락'
                              : '입력 미확인'}{' '}
                          /{' '}
                          {item.verdict === 'match'
                            ? '일치'
                            : item.verdict === 'mismatch'
                              ? '불일치'
                              : '확인 불가'}{' '}
                          / {item.observation}
                        </p>
                      ))}
                    </details>
                  ))}
                  {details.decisions.map((d) => (
                    <p key={d.revision}>
                      {d.status === 'accepted'
                        ? '채택'
                        : d.status === 'rejected'
                          ? '반려'
                          : '미리보기'}{' '}
                      · 검수 v{d.reviewRevision} · {d.reason}
                      {d.reviewRevision !== details.reviews[0]?.revision ? ' · 이전 검수 기준' : ''}
                    </p>
                  ))}
                </details>
              </>
            )}
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
