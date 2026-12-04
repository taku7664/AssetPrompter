import { useEffect, useState } from 'react';
import {
  characterReviewSchema,
  type CharacterReview as Review,
  type CharacterReviewInput,
} from '../core/character-review.ts';
import type { CharacterRun } from '../core/character-runs.ts';
import { request } from './api.ts';
import { reviewCoverage, type ReviewTarget } from '../core/character-review-targets.ts';
import { CharacterMeasurement, MeasurementEvidence } from './CharacterMeasurement.tsx';
import { CharacterDecision, type CurrentDecision } from './CharacterDecision.tsx';
import {
  groupReviewItems,
  reviewCounts,
  reviewCountsText,
} from '../core/character-review-groups.ts';

const verdictNames = { match: '일치', mismatch: '불일치', unverifiable: '확인 불가' };
function CompareImage({ fileId, label }: { fileId: string; label: string }) {
  const [zoom, setZoom] = useState(100);
  return (
    <div className="review-image">
      <label>
        {label} 확대
        <input
          aria-label={`${label} 확대`}
          type="range"
          min="100"
          max="300"
          step="25"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
        />
      </label>
      <span>{zoom}% · 확대 후 스크롤로 위치 이동</span>
      <div className="review-viewport">
        <img src={`/api/images/${fileId}`} alt={label} style={{ width: `${zoom}%` }} />
      </div>
      <a href={`/api/images/${fileId}`} target="_blank" rel="noreferrer">
        원본 크기로 열기
      </a>
    </div>
  );
}

export function CharacterReview({
  run,
  onDirty,
  onBusy,
}: {
  run: CharacterRun;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const candidates = run.outcome?.status === 'images' ? run.outcome.fileIds : [];
  const references = run.submission?.fileIds ?? [];
  const [draft, setDraft] = useState<CharacterReviewInput>({
    candidateFileId: candidates[0],
    referenceFileIds: [references[0]],
    items: [],
    note: '',
  });
  const [history, setHistory] = useState<Review[]>([]);
  const [targets, setTargets] = useState<ReviewTarget[]>([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [decisionDirty, setDecisionDirty] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [measuring, setMeasuring] = useState<number | null>(null);
  // 아직 받지 못했으면 undefined, 판정이 없으면 null입니다.
  const [decision, setDecision] = useState<CurrentDecision | undefined>(undefined);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let alive = true;
    Promise.all([
      request<Review[]>(`/character-runs/${run.id}/reviews`),
      request<ReviewTarget[]>(`/character-runs/${run.id}/review-targets`),
    ])
      .then(([result, targetList]) => {
        if (!alive) return;
        setTargets(targetList);
        setHistory(result);
        const latest = result[0];
        if (latest) {
          setRevision(latest.revision);
          setDraft({
            candidateFileId: latest.candidateFileId,
            referenceFileIds: latest.referenceFileIds,
            items: latest.items,
            note: latest.note,
          });
          // 저장한 검수를 다시 열면 모두 일치로 적은 묶음은 접어 두고 손볼 묶음만 펴 둡니다.
          setOpenGroups(
            Object.fromEntries(
              groupReviewItems(latest.items).map((group) => [
                group.id,
                group.counts.match !== group.entries.length,
              ]),
            ),
          );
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
  }, [run.id]);
  function edit(change: (next: CharacterReviewInput) => void) {
    setDraft((previous) => {
      const next = structuredClone(previous);
      change(next);
      return next;
    });
    setDirty(true);
    onDirty(true);
    setMessage('');
  }
  async function save() {
    const parsed = characterReviewSchema.safeParse(draft);
    if (!parsed.success) {
      setError('검수 항목마다 이름·목표 조건·비교 위치·관찰 내용을 적으세요.');
      return;
    }
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      const result = await request<{ review: Review }>(`/character-runs/${run.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ review: parsed.data, revision }),
      });
      setHistory((list) => [result.review, ...list]);
      setRevision(result.review.revision);
      setDirty(false);
      onDirty(false);
      setMessage(`검수 버전 ${result.review.revision} 저장됨 · 기준 자료 채택 아님`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const groups = groupReviewItems(draft.items);
  const anyOpen = groups.some((group) => openGroups[group.id] ?? true);
  return (
    <section className="character-review">
      <h3>원본·후보 비교</h3>
      <p>
        실제 제출한 이미지와 결과를 대조하세요. 관찰한 사실과 추정을 구분하고, 보이지 않는 부분은
        확인 불가로 남기세요. 항목의 일치는 전체 검수 통과나 기준 자료 채택을 뜻하지 않습니다.
      </p>
      <div className="review-status" role="group" aria-label="검수 진행과 현재 판정">
        <p>
          <strong>현재 판정</strong>{' '}
          {decision === undefined
            ? '불러오는 중'
            : decision
              ? `${decision.name} · 검수 버전 ${decision.reviewRevision}${decision.stale ? ' · 이후 검수가 바뀌었습니다. 아래 ‘검수 후 처리’에서 다시 판정하세요.' : ''}`
              : '아직 없습니다. 검수를 저장한 뒤 아래 ‘검수 후 처리’에서 판정합니다.'}
        </p>
        <p>
          <strong>검수 진행</strong> 제출 당시 조건 {targets.length}개 중{' '}
          {targets.filter((t) => draft.items.some((i) => i.requirementId === t.id)).length}개를
          검수에 추가함 · {reviewCountsText(reviewCounts(draft.items)) || '작성한 항목 없음'}
          {dirty ? ' · 저장하지 않은 변경 있음' : ''}
        </p>
        {groups.length > 0 && (
          <div className="review-status-groups">
            {groups.map((group) => (
              <button
                type="button"
                key={group.id}
                onClick={() => {
                  setOpenGroups((old) => ({ ...old, [group.id]: true }));
                  document
                    .getElementById(`review-group-${run.id}-${group.id}`)
                    ?.scrollIntoView({ block: 'start' });
                }}
              >
                {group.label} {group.entries.length}개 · {reviewCountsText(group.counts)}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setOpenGroups(Object.fromEntries(groups.map((group) => [group.id, !anyOpen])))
              }
            >
              {anyOpen ? '묶음 모두 접기' : '묶음 모두 펴기'}
            </button>
          </div>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy || decisionDirty || decisionBusy}>
        <details className="review-targets">
          <summary>제출 당시 제작·필수·핵심 조건 확인</summary>
          <p>
            제출에 사용한 저장 버전의 제작 조건과 포함한 필수·핵심 항목입니다. 수동으로 바꿔 제출한
            문구·이미지에도 조건이 있는지 먼저 확인하세요. 아래 상태는 현재 작성 중인 검수 기준이며
            전체 통과 판정이 아닙니다.
          </p>
          <button
            type="button"
            disabled={targets.every((t) => draft.items.some((i) => i.requirementId === t.id))}
            onClick={() =>
              edit((n) => {
                for (const target of targets)
                  if (!n.items.some((i) => i.requirementId === target.id))
                    n.items.push({
                      id: crypto.randomUUID(),
                      requirementId: target.id,
                      inputConfirmed: false,
                      label: target.label,
                      target: target.target,
                      region: '',
                      verdict: 'unverifiable',
                      observation: '',
                    });
              })
            }
          >
            남은 조건 모두 추가
          </button>
          <ul>
            {reviewCoverage(targets, draft).map((target) => (
              <li key={target.id}>
                <strong>
                  {target.label} · {target.state}
                </strong>
                <p>
                  {target.target} · 출처: {target.source}
                </p>
                <button
                  disabled={draft.items.some((i) => i.requirementId === target.id)}
                  onClick={() =>
                    edit((n) => {
                      n.items.push({
                        id: crypto.randomUUID(),
                        requirementId: target.id,
                        inputConfirmed: false,
                        label: target.label,
                        target: target.target,
                        region: '',
                        verdict: 'unverifiable',
                        observation: '',
                      });
                    })
                  }
                >
                  {target.label} 검수에 추가
                </button>
              </li>
            ))}
          </ul>
        </details>
        <div className="review-selectors">
          <label>
            비교할 참조
            <select
              aria-label="비교할 참조"
              disabled={measuring !== null}
              value={draft.referenceFileIds[0]}
              onChange={(e) => {
                if (
                  draft.items.length &&
                  !window.confirm(
                    '참조가 바뀌면 비교 근거도 달라집니다. 작성 중인 항목을 비우고 새로 검수할까요? 저장된 검수는 남습니다.',
                  )
                )
                  return;
                edit((n) => {
                  n.referenceFileIds = [e.target.value];
                  n.items = [];
                  n.note = '';
                });
              }}
            >
              {references.map((id, i) => (
                <option key={`${id}-${i}`} value={id}>
                  제출 이미지 {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            검수할 후보
            <select
              aria-label="검수할 후보"
              disabled={measuring !== null}
              value={draft.candidateFileId}
              onChange={(e) => {
                if (
                  draft.items.length &&
                  !window.confirm(
                    '다른 후보의 검수를 새로 작성합니다. 작성 중인 항목을 비울까요? 저장된 검수는 남습니다.',
                  )
                )
                  return;
                edit((n) => {
                  n.candidateFileId = e.target.value;
                  n.items = [];
                  n.note = '';
                });
              }}
            >
              {candidates.map((id, i) => (
                <option key={`${id}-${i}`} value={id}>
                  결과 이미지 {i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="review-comparison">
          <CompareImage
            key={`reference-${draft.referenceFileIds[0]}`}
            fileId={draft.referenceFileIds[0]}
            label="참조 이미지"
          />
          <CompareImage
            key={`candidate-${draft.candidateFileId}`}
            fileId={draft.candidateFileId}
            label="후보 이미지"
          />
        </div>
        <p>
          시점 순서가 다를 수 있습니다. 같은 시점을 찾아 비교하세요. 체형 수치는 원래 목표 범위로
          판정하고, 입력에 없던 조건을 결과에 맞춰 추가하지 마세요.
        </p>
        {groups.map((group) => (
          <details
            className="review-group"
            key={group.id}
            id={`review-group-${run.id}-${group.id}`}
            open={openGroups[group.id] ?? true}
            onToggle={(e) => {
              const open = e.currentTarget.open;
              setOpenGroups((old) => (old[group.id] === open ? old : { ...old, [group.id]: open }));
            }}
          >
            <summary>
              {group.label} · {group.entries.length}개<span>{reviewCountsText(group.counts)}</span>
            </summary>
            {group.entries.map(({ item, index: i }) => (
              <fieldset className="review-item" key={item.id}>
                <legend>검수 항목 {i + 1}</legend>
                <label>
                  항목 이름
                  <input
                    aria-label={`검수 ${i + 1} 항목 이름`}
                    value={item.label}
                    onChange={(e) =>
                      edit((n) => {
                        n.items[i].label = e.target.value;
                      })
                    }
                  />
                </label>
                <label>
                  원래 목표 조건
                  <textarea
                    aria-label={`검수 ${i + 1} 목표 조건`}
                    readOnly={!!item.requirementId}
                    value={item.target}
                    onChange={(e) =>
                      edit((n) => {
                        n.items[i].target = e.target.value;
                      })
                    }
                  />
                </label>
                {item.requirementId && (
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={!!item.inputConfirmed}
                      onChange={(e) =>
                        edit((n) => {
                          n.items[i].inputConfirmed = e.target.checked;
                          if (e.target.checked) n.items[i].inputMissing = false;
                        })
                      }
                    />
                    실제 제출문·첨부에 이 조건이 있음을 확인했습니다
                  </label>
                )}
                {item.requirementId && (
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={!!item.inputMissing}
                      onChange={(e) =>
                        edit((n) => {
                          n.items[i].inputMissing = e.target.checked;
                          if (e.target.checked) n.items[i].inputConfirmed = false;
                        })
                      }
                    />
                    실제 제출문·첨부에서 이 조건이 빠졌습니다
                  </label>
                )}
                <label>
                  비교한 시점·부위
                  <input
                    aria-label={`검수 ${i + 1} 비교 위치`}
                    placeholder="예: 원본 상체와 후보 정면의 어깨·허리"
                    value={item.region}
                    onChange={(e) =>
                      edit((n) => {
                        n.items[i].region = e.target.value;
                      })
                    }
                  />
                </label>
                <label>
                  판정
                  <select
                    aria-label={`검수 ${i + 1} 판정`}
                    value={item.verdict}
                    onChange={(e) =>
                      edit((n) => {
                        n.items[i].verdict = e.target.value as typeof item.verdict;
                      })
                    }
                  >
                    {Object.entries(verdictNames).map(([value, label]) => (
                      <option value={value} key={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  관찰한 차이·판정 근거
                  <textarea
                    aria-label={`검수 ${i + 1} 관찰`}
                    placeholder="확인 불가라면 가림·해상도·원본 부재 등 이유를 적으세요"
                    value={item.observation}
                    onChange={(e) =>
                      edit((n) => {
                        n.items[i].observation = e.target.value;
                      })
                    }
                  />
                </label>
                <button
                  disabled={measuring !== null}
                  onClick={() => {
                    setMeasuring(i);
                    onDirty(true);
                  }}
                >
                  항목 {i + 1} 수치 측정
                </button>
                {measuring === i && (
                  <CharacterMeasurement
                    files={[
                      { fileId: draft.candidateFileId, label: '검수 후보' },
                      ...draft.referenceFileIds.map((fileId, j) => ({
                        fileId,
                        label: `비교 참조 ${j + 1}`,
                      })),
                    ]}
                    onSave={(measurement) => {
                      edit((n) => {
                        n.items[i].measurements = [...(n.items[i].measurements ?? []), measurement];
                      });
                      setMeasuring(null);
                    }}
                    onCancel={() => {
                      setMeasuring(null);
                      onDirty(dirty);
                    }}
                  />
                )}
                {item.measurements?.map((m) => (
                  <div key={m.id}>
                    <MeasurementEvidence measurement={m} />
                    {m.fileId === draft.candidateFileId ? '후보' : '참조'}{' '}
                    <button
                      disabled={measuring !== null}
                      onClick={() =>
                        edit((n) => {
                          n.items[i].measurements = n.items[i].measurements?.filter(
                            (x) => x.id !== m.id,
                          );
                        })
                      }
                    >
                      측정 삭제
                    </button>
                  </div>
                ))}
                <button
                  disabled={measuring !== null}
                  onClick={() =>
                    edit((n) => {
                      n.items.splice(i, 1);
                    })
                  }
                >
                  항목 {i + 1} 삭제
                </button>
              </fieldset>
            ))}
          </details>
        ))}
        <button
          onClick={() =>
            edit((n) => {
              n.items.push({
                id: crypto.randomUUID(),
                label: '',
                target: '',
                region: '',
                verdict: 'unverifiable',
                observation: '',
              });
            })
          }
        >
          검수 항목 추가
        </button>
        <label>
          검수 메모
          <textarea
            aria-label="검수 메모"
            value={draft.note}
            onChange={(e) =>
              edit((n) => {
                n.note = e.target.value;
              })
            }
          />
        </label>
        <button disabled={!dirty || measuring !== null} onClick={() => void save()}>
          검수 기록 저장
        </button>
      </fieldset>
      {message && <p role="status">{message}</p>}
      <CharacterDecision
        key={`${run.id}:${revision}`}
        runId={run.id}
        review={history[0]}
        disabled={busy || dirty || measuring !== null}
        onCurrent={setDecision}
        onBusy={(value) => {
          setDecisionBusy(value);
          onBusy(value);
        }}
        onDirty={(value) => {
          setDecisionDirty(value);
          onDirty(dirty || value);
        }}
      />
      <details>
        <summary>이전 검수 기록 · {history.length}개</summary>
        {history.map((review) => (
          <article key={review.revision}>
            <h4>
              검수 버전 {review.revision} · {new Date(review.recordedAt).toLocaleString('ko-KR')}
            </h4>
            <a href={`/api/images/${review.candidateFileId}`} target="_blank" rel="noreferrer">
              이 기록의 후보 보기
            </a>
            {review.items.map((item) => (
              <div key={item.id}>
                <strong>
                  {item.label} · {verdictNames[item.verdict]}
                </strong>
                <br />
                목표: {item.target}
                <br />
                위치: {item.region}
                <br />
                관찰: {item.observation}
                {item.measurements?.map((m) => (
                  <MeasurementEvidence key={m.id} measurement={m} />
                ))}
              </div>
            ))}
            <p>{review.note}</p>
          </article>
        ))}
      </details>
    </section>
  );
}
