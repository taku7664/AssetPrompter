import { useEffect, useState } from 'react';
import type { SceneRun } from '../core/scene-runs.ts';
import type { SceneDecision, SceneDecisionInput } from '../core/scene-decision.ts';
import type { SavedSceneReview } from '../core/scene-review.ts';
import { request } from './api.ts';

const labels = { accepted: '채택', rejected: '반려', preview: '미리보기 보관' };

/** 저장한 최신 검수에 근거해 장면 결과의 채택·반려·보관 이력을 남깁니다. */
export function SceneDecisionPanel({
  record,
  reviewDirty,
  onBusy,
  onDirty,
}: {
  record: SceneRun;
  reviewDirty: boolean;
  onBusy: (busy: boolean) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [review, setReview] = useState<SavedSceneReview | null>(null);
  const [decisions, setDecisions] = useState<SceneDecision[]>([]);
  const [status, setStatus] = useState<SceneDecisionInput['status']>('preview');
  const [reason, setReason] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const path = `/scene-runs/${record.id}`;
  const refresh = async () => {
    if (dirty && !confirm('저장하지 않은 판정 입력을 버릴까요?')) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      const [reviews, saved] = await Promise.all([
        request<SavedSceneReview[]>(`${path}/reviews`),
        request<SceneDecision[]>(`${path}/decisions`),
      ]);
      setReview(reviews[0] ?? null);
      setDecisions(saved);
      setReady(true);
      setDirty(false);
      onDirty(false);
      setMessage('최신 검수와 판정을 읽었습니다.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  useEffect(() => {
    let live = true;
    Promise.all([
      request<SavedSceneReview[]>(`${path}/reviews`),
      request<SceneDecision[]>(`${path}/decisions`),
    ])
      .then(([reviews, saved]) => {
        if (!live) return;
        setReview(reviews[0] ?? null);
        setDecisions(saved);
        setReady(true);
      })
      .catch((e: Error) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [path]);
  const change = () => {
    setDirty(true);
    onDirty(true);
    setMessage('');
  };
  const save = async () => {
    if (!review) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      const saved = await request<SceneDecision>(`${path}/decisions`, {
        method: 'POST',
        body: JSON.stringify({
          revision: decisions[0]?.revision ?? 0,
          decision: { reviewRevision: review.revision, status, reason },
        }),
      });
      setDecisions([saved, ...decisions]);
      setDirty(false);
      onDirty(false);
      setMessage(`${labels[saved.status]} 판정 ${saved.revision} 저장됨`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  const latest = decisions[0];
  return (
    <section className="scene-review" aria-label="장면 결과 판정">
      <h3>결과 채택·반려</h3>
      <p>
        최신 검수와 실제 제출 입력을 확인합니다. 채택은 모든 검수 목표의 입력과 결과가 일치할 때만
        저장할 수 있습니다. 새 검수가 생기면 판정을 다시 남기세요.
      </p>
      {error && <p role="alert">{error}</p>}
      <p role="status">{message}</p>
      <button disabled={busy} onClick={() => void refresh()}>
        최신 검수·판정 다시 읽기
      </button>
      {latest && (
        <p>
          최근 판정: {labels[latest.status]} · 후보 {latest.candidateFileId} · 검수{' '}
          {latest.reviewRevision} · 판정 {latest.revision}
          {review && latest.reviewRevision !== review.revision && ' · 새 검수 뒤 다시 판정 필요'}
        </p>
      )}
      <p>판정할 검수: {review ? `검수 ${review.revision}` : '저장한 검수 없음'}</p>
      <fieldset disabled={!ready || busy || reviewDirty || !review}>
        <label>
          판정
          <select
            aria-label="장면 결과 판정"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as SceneDecisionInput['status']);
              change();
            }}
          >
            <option value="preview">미리보기 보관</option>
            <option value="rejected">반려</option>
            <option value="accepted">채택</option>
          </select>
        </label>
        <label>
          판정 근거
          <textarea
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              change();
            }}
          />
        </label>
        <button disabled={!dirty || !reason.trim()} onClick={() => void save()}>
          판정 새 버전 저장
        </button>
      </fieldset>
    </section>
  );
}
