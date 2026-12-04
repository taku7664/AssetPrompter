import { useEffect, useState } from 'react';
import type { SceneRun } from '../core/scene-runs.ts';
import {
  sceneReviewSummary,
  type SceneReview,
  type SavedSceneReview,
  type SceneSupportingCandidate,
} from '../core/scene-review.ts';
import { request } from './api.ts';
import { SceneComparison } from './SceneComparison.tsx';

const statusLabels = {
  pending: '미검수',
  input_missing: '입력 누락',
  input_unknown: '입력 확인 전',
  generation_mismatch: '결과 불일치',
  deferred: '확인 불가',
  match: '일치',
};

/** 제출 당시 목표와 실제 후보를 비교한 수동 검수를 새 이력으로 보관합니다. */
export function SceneReviewPanel({
  record,
  onDirty,
  onBusy,
  onRetryReview,
}: {
  record: SceneRun;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
  onRetryReview: (revision: number) => void;
}) {
  const candidates = record.outcome?.status === 'images' ? record.outcome.fileIds : [];
  const references = [
    ...new Set([...record.images.map((i) => i.fileId), ...(record.submission?.fileIds ?? [])]),
  ];
  const [review, setReview] = useState<SceneReview>({
    candidateFileId: candidates[0] ?? '',
    referenceFileIds: [],
    items: [],
    note: '',
  });
  const [history, setHistory] = useState<SavedSceneReview[]>([]);
  const [supportingCandidates, setSupportingCandidates] = useState<SceneSupportingCandidate[]>([]);
  const [supportingError, setSupportingError] = useState('');
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [openedRevision, setOpenedRevision] = useState(0);
  const path = `/scene-runs/${record.id}/reviews`;
  useEffect(() => {
    let live = true;
    Promise.all([
      request<SavedSceneReview[]>(path),
      request<SceneSupportingCandidate[]>(`/scene-runs/${record.id}/supporting-candidates`)
        .then((candidates) => {
          if (live) setSupportingError('');
          return candidates;
        })
        .catch(() => {
          if (live)
            setSupportingError(
              '보조 결과 목록을 읽지 못했습니다. 앱을 다시 시작한 뒤 최신 검수를 읽으세요.',
            );
          return [];
        }),
    ])
      .then(([items, candidates]) => {
        if (!live) return;
        setHistory(items);
        setSupportingCandidates(candidates);
        if (items[0]) {
          setReview(items[0]);
          setOpenedRevision(items[0].revision);
        }
        setReady(true);
      })
      .catch((e: Error) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [path, record.id]);
  const change = (next: SceneReview) => {
    setReview(next);
    setDirty(true);
    onDirty(true);
    setMessage('');
  };
  const discard = () => !dirty || confirm('저장하지 않은 검수를 버릴까요?');
  const resetComparison = (candidateFileId: string, referenceFileIds: string[]) => {
    if (
      (dirty || review.items.length > 0) &&
      !confirm('비교 이미지를 바꾸면 작성 중인 항목 판정을 초기화합니다. 계속할까요?')
    )
      return;
    change({ candidateFileId, referenceFileIds, items: [], note: '' });
    setOpenedRevision(0);
  };
  const loadHistory = async () => {
    if (!discard()) return;
    onBusy(true);
    setError('');
    try {
      const [items, candidates] = await Promise.all([
        request<SavedSceneReview[]>(path),
        request<SceneSupportingCandidate[]>(`/scene-runs/${record.id}/supporting-candidates`)
          .then((candidates) => {
            setSupportingError('');
            return candidates;
          })
          .catch(() => {
            setSupportingError(
              '보조 결과 목록을 읽지 못했습니다. 앱을 다시 시작한 뒤 최신 검수를 읽으세요.',
            );
            return [];
          }),
      ]);
      setHistory(items);
      setSupportingCandidates(candidates);
      setReady(true);
      setReview(
        items[0] ?? { candidateFileId: candidates[0], referenceFileIds: [], items: [], note: '' },
      );
      setOpenedRevision(items[0]?.revision ?? 0);
      setDirty(false);
      onDirty(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      onBusy(false);
    }
  };
  const save = async () => {
    onBusy(true);
    setError('');
    try {
      // 저장한 버전과 시각을 다시 보내지 않고 관찰 내용만 새 이력으로 전달합니다.
      const { candidateFileId, referenceFileIds, comparisonFrames, items, note } = review;
      const saved = await request<SavedSceneReview>(path, {
        method: 'POST',
        body: JSON.stringify({
          revision: history[0]?.revision ?? 0,
          review: { candidateFileId, referenceFileIds, comparisonFrames, items, note },
        }),
      });
      setHistory([saved, ...history]);
      setReview(saved);
      setOpenedRevision(saved.revision);
      setDirty(false);
      onDirty(false);
      setMessage(`검수 ${saved.revision} 저장됨`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      onBusy(false);
    }
  };
  const targets = record.reviewTargets ?? [];
  const summary = sceneReviewSummary(targets, review);
  return (
    <section className="scene-review" aria-label="장면 항목별 검수">
      <h3>참조·결과 비교와 항목별 검수</h3>
      <p>
        목표는 제출 준비 당시 값입니다. 이미지를 눌러 확대하고 관찰한 내용을 기록하세요. 검수 저장은
        기준 채택이 아닙니다.
      </p>
      {!targets.length ? (
        <p>
          이전 기록에는 고정된 항목별 목표가 없습니다. 기존 기록은 유지하고 새 제출을 준비하세요.
        </p>
      ) : (
        <>
          {error && <p role="alert">{error}</p>}
          {supportingError && <p role="alert">{supportingError}</p>}
          <p role="status">{message || (dirty ? '저장하지 않은 검수가 있습니다.' : '')}</p>
          <button onClick={() => void loadHistory()}>최신 검수 다시 읽기</button>
          <fieldset disabled={!ready}>
            <label>
              검수 이력
              <select
                aria-label="검수 이력"
                value={openedRevision}
                onChange={(e) => {
                  const selected = history.find((h) => h.revision === Number(e.target.value));
                  if (selected && discard()) {
                    setReview(selected);
                    setOpenedRevision(selected.revision);
                    setDirty(false);
                    onDirty(false);
                    setMessage('');
                  }
                }}
              >
                <option value={0} disabled>
                  새 검수
                </option>
                {history.map((h) => (
                  <option key={h.revision} value={h.revision}>
                    검수 {h.revision} · {new Date(h.recordedAt).toLocaleString('ko-KR')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              검수할 결과 후보
              <select
                value={review.candidateFileId}
                onChange={(e) => resetComparison(e.target.value, review.referenceFileIds)}
              >
                {candidates.map((id, i) => (
                  <option value={id} key={id}>
                    후보 {i + 1}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend>비교할 참조</legend>
              {!references.length && <p>첨부한 참조가 없습니다. 목표 문구와 결과를 비교하세요.</p>}
              {references.map((id, i) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={review.referenceFileIds.includes(id)}
                    onChange={(e) =>
                      resetComparison(
                        review.candidateFileId,
                        e.target.checked
                          ? [...review.referenceFileIds, id]
                          : review.referenceFileIds.filter((f) => f !== id),
                      )
                    }
                  />
                  참조 {i + 1} ·{' '}
                  {record.submission?.fileIds.includes(id)
                    ? `실제 첨부 ${record.submission.fileIds.indexOf(id) + 1}`
                    : '준비에만 포함'}
                </label>
              ))}
            </fieldset>
            <SceneComparison
              frames={review.comparisonFrames}
              onChange={(comparisonFrames) => change({ ...review, comparisonFrames })}
              images={[
                ...review.referenceFileIds.map((id) => ({
                  id,
                  label: `비교 참조 ${references.indexOf(id) + 1}`,
                })),
                { id: review.candidateFileId, label: '검수 후보' },
              ]}
            />
            <p aria-label="검수 집계">
              {Object.entries(statusLabels)
                .map(
                  ([status, label]) =>
                    `${label} ${summary.filter((s) => s.status === status).length}`,
                )
                .join(' · ')}
            </p>
            {targets.map((target, index) => {
              const item: SceneReview['items'][number] = review.items.find(
                (i) => i.targetId === target.id,
              ) ?? {
                targetId: target.id,
                input: 'unknown' as const,
                verdict: 'unreviewed' as const,
                region: '',
                observation: '',
                nextChange: '',
              };
              const edit = (patch: Partial<typeof item>) =>
                change({
                  ...review,
                  items: [
                    ...review.items.filter((i) => i.targetId !== target.id),
                    { ...item, ...patch },
                  ],
                });
              const availableEvidence = supportingCandidates.filter(
                (candidate) => candidate.parentCandidateFileId === review.candidateFileId,
              );
              return (
                <details key={target.id} open={index === 0}>
                  <summary>
                    {index + 1}. {target.label} · {target.required ? '필수' : '선택'} ·{' '}
                    {statusLabels[summary[index].status as keyof typeof statusLabels]}
                  </summary>
                  <pre>{target.target}</pre>
                  <label>
                    실제 입력 전달
                    <select
                      value={item.input}
                      onChange={(e) => edit({ input: e.target.value as typeof item.input })}
                    >
                      <option value="unknown">아직 확인하지 않음</option>
                      <option value="present">실제 문구·첨부에 있음</option>
                      <option value="missing">실제 문구·첨부에서 빠짐</option>
                    </select>
                  </label>
                  <label>
                    이미지 판정
                    <select
                      value={item.verdict}
                      onChange={(e) => edit({ verdict: e.target.value as typeof item.verdict })}
                    >
                      <option value="unreviewed">미검수</option>
                      <option value="match">일치</option>
                      <option value="mismatch">불일치</option>
                      <option value="unverifiable">확인 불가</option>
                    </select>
                  </label>
                  <label>
                    비교한 부위·위치
                    <input value={item.region} onChange={(e) => edit({ region: e.target.value })} />
                  </label>
                  <label>
                    관찰 내용·확인 불가 이유
                    <textarea
                      aria-label="관찰 내용·확인 불가 이유"
                      value={item.observation}
                      onChange={(e) => edit({ observation: e.target.value })}
                    />
                  </label>
                  <label>
                    이 결과에서 이어 만든 보조 시점 근거
                    <select
                      aria-label={`${index + 1}. 보조 결과 추가`}
                      value=""
                      disabled={!availableEvidence.length}
                      onChange={(e) => {
                        const candidate = availableEvidence.find(
                          (entry) => `${entry.runId}:${entry.candidateFileId}` === e.target.value,
                        );
                        if (
                          candidate &&
                          !item.supportingEvidence?.some(
                            (entry) =>
                              entry.runId === candidate.runId &&
                              entry.candidateFileId === candidate.candidateFileId,
                          )
                        )
                          edit({
                            supportingEvidence: [
                              ...(item.supportingEvidence ?? []),
                              {
                                runId: candidate.runId,
                                candidateFileId: candidate.candidateFileId,
                                continuityNote: '',
                              },
                            ],
                          });
                      }}
                    >
                      <option value="">보조 결과 선택</option>
                      {availableEvidence.map((candidate) => (
                        <option
                          key={`${candidate.runId}:${candidate.candidateFileId}`}
                          value={`${candidate.runId}:${candidate.candidateFileId}`}
                        >
                          {candidate.sceneName} · {candidate.candidateFileId.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!availableEvidence.length && (
                    <p>이 후보에서 직접 이어 만든 제출·결과가 없습니다.</p>
                  )}
                  {item.supportingEvidence?.map((evidence) => (
                    <fieldset key={`${evidence.runId}:${evidence.candidateFileId}`}>
                      <legend>보조 결과 {evidence.candidateFileId.slice(0, 8)}</legend>
                      <a
                        href={`/api/images/${evidence.candidateFileId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <img
                          src={`/api/images/${evidence.candidateFileId}`}
                          alt="검수에 연결한 보조 결과"
                          style={{ maxWidth: '100%', maxHeight: 260 }}
                        />
                      </a>
                      <label>
                        같은 인물·의상으로 이어졌다고 판단한 근거와 한계
                        <textarea
                          aria-label={`${index + 1}. 보조 결과 연결 근거`}
                          value={evidence.continuityNote}
                          onChange={(e) =>
                            edit({
                              supportingEvidence: item.supportingEvidence?.map((entry) =>
                                entry === evidence
                                  ? { ...entry, continuityNote: e.target.value }
                                  : entry,
                              ),
                            })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          edit({
                            supportingEvidence: item.supportingEvidence?.filter(
                              (entry) => entry !== evidence,
                            ),
                          })
                        }
                      >
                        보조 근거 제거
                      </button>
                    </fieldset>
                  ))}
                  <p>
                    출발 기록은 출처만 보여 줍니다. 동일 인물·의상 여부는 이미지를 직접 확인하세요.
                  </p>
                  <label>
                    다음 시도에서 바꿀 내용
                    <textarea
                      aria-label="다음 시도에서 바꿀 내용"
                      value={item.nextChange}
                      onChange={(e) => edit({ nextChange: e.target.value })}
                    />
                  </label>
                </details>
              );
            })}
            <label>
              검수 메모
              <textarea
                aria-label="검수 메모"
                value={review.note}
                onChange={(e) => change({ ...review, note: e.target.value })}
              />
            </label>
            <p className="costume-hint">
              입력 누락만으로 조립기 결함을 단정하지 않습니다. 다음 변경 메모는 재시도 입력에 자동
              적용하지 않습니다. 이전 이력을 열어 수정해도 새 검수로 저장합니다.
            </p>
            <button disabled={!dirty} onClick={() => void save()}>
              검수 새 버전 저장
            </button>
            <button
              disabled={dirty || !openedRevision}
              onClick={() => onRetryReview(openedRevision)}
            >
              이 검수의 수정 메모로 재시도
            </button>
            <p className="costume-hint">
              저장한 검수의 수정 메모를 가져옵니다. 새 작업에서 제출할 보완 문구를 고르세요. 후보
              이미지는 자동 첨부하지 않습니다.
            </p>
          </fieldset>
        </>
      )}
    </section>
  );
}
