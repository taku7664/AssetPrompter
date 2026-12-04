import { useEffect, useState } from 'react';
import type { CharacterDecision as Decision, DecisionInput } from '../core/character-decision.ts';
import type { CharacterReview } from '../core/character-review.ts';
import { request } from './api.ts';

const names = { accepted: '기준 자료로 채택', rejected: '반려', preview: '미리보기로 보관' };
/** 검수 창 위쪽에 보여 줄 현재 판정입니다. stale은 판정한 뒤 검수가 바뀐 경우입니다. */
export type CurrentDecision = { name: string; reviewRevision: number; stale: boolean } | null;
export function CharacterDecision({
  runId,
  review,
  disabled,
  onBusy,
  onDirty,
  onCurrent,
}: {
  runId: string;
  review?: CharacterReview;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onCurrent?: (current: CurrentDecision) => void;
}) {
  const [history, setHistory] = useState<Decision[]>([]);
  const [status, setStatus] = useState<DecisionInput['status']>('preview');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    request<Decision[]>(`/character-runs/${runId}/decisions`)
      .then((data) => {
        if (alive) setHistory(data);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (!alive) return;
        setBusy(false);
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [runId]);
  const latest = history.find((d) => d.candidateFileId === review?.candidateFileId);
  const latestStatus = latest?.status;
  const latestReview = latest?.reviewRevision;
  const stale = latestReview !== undefined && latestReview !== review?.revision;
  useEffect(() => {
    if (!loaded || !onCurrent) return;
    onCurrent(
      latestStatus && latestReview !== undefined
        ? { name: names[latestStatus], reviewRevision: latestReview, stale }
        : null,
    );
  }, [loaded, onCurrent, latestStatus, latestReview, stale]);
  return (
    <section className="character-decision">
      <h3>검수 후 처리</h3>
      <p>
        저장한 검수에 판정을 연결합니다. 채택은 모든 목표가 일치해야 하며 자동 시각 판정이 아닙니다.
        반려한 후보는 재시도에 자동 첨부하지 않습니다.
      </p>
      {latest && (
        <p>
          현재 기록: {names[latest.status]} · 검수 버전 {latest.reviewRevision} · {latest.reason}
          {latest.reviewRevision !== review?.revision
            ? ' · 이후 검수가 바뀌었습니다. 다시 판정하세요.'
            : ''}
        </p>
      )}
      <fieldset disabled={disabled || busy || !review}>
        <label>
          검수 후 판정
          <select
            aria-label="검수 후 판정"
            value={status}
            onChange={(e) => setStatus(e.target.value as DecisionInput['status'])}
          >
            {Object.entries(names).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          판정 근거
          <textarea
            aria-label="판정 근거"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              onDirty(!!e.target.value.trim());
            }}
          />
        </label>
        <button
          disabled={!reason.trim()}
          onClick={async () => {
            if (!review) return;
            setBusy(true);
            onBusy(true);
            setError('');
            try {
              const result = await request<{ decision: Decision }>(
                `/character-runs/${runId}/decisions`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    decision: { reviewRevision: review.revision, status, reason },
                    revision: history[0]?.revision ?? 0,
                  }),
                },
              );
              setHistory((h) => [result.decision, ...h]);
              setReason('');
              onDirty(false);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              onBusy(false);
            }
          }}
        >
          판정 저장
        </button>
      </fieldset>
      <button
        disabled={busy || !reason}
        onClick={() => {
          setReason('');
          onDirty(false);
        }}
      >
        판정 작성 취소
      </button>
      {(disabled || !review) && <p>작성 중인 검수를 먼저 저장하세요.</p>}
      {error && <p role="alert">{error}</p>}
      {latest?.status === 'accepted' && latest.reviewRevision === review?.revision && (
        <a
          href={`/api/images/${latest.candidateFileId}`}
          download={`character-baseline-${runId}.${latest.candidateFileId.split('.').at(-1)}`}
        >
          채택한 기준 이미지 내려받기
        </a>
      )}
      <details>
        <summary>판정 이력 · {history.length}개</summary>
        {history.map((d) => (
          <p key={d.revision}>
            판정 {d.revision} · {names[d.status]} · 검수 {d.reviewRevision} · {d.reason}
          </p>
        ))}
      </details>
    </section>
  );
}
