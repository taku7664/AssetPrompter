import { useEffect, useState } from 'react';
import type { Scene } from '../core/scene.ts';
import type { SceneRun } from '../core/scene-runs.ts';
import type { SavedSceneReview } from '../core/scene-review.ts';
import { request } from './api.ts';

type Followup = NonNullable<Scene['reviewFollowups']>[number];

/** 과거 관찰은 읽기 전용으로 보여 주고 이번 보완 문구와 제출 선택만 바꿉니다. */
export function SceneFollowups({
  items,
  change,
}: {
  items: Followup[];
  change: (items: Followup[]) => void;
}) {
  const [sources, setSources] = useState<
    Record<string, { run: SceneRun; reviews: SavedSceneReview[] }>
  >({});
  const [error, setError] = useState('');
  const key = JSON.stringify([...new Set(items.map((i) => i.runId))].sort());
  useEffect(() => {
    let live = true;
    const ids = JSON.parse(key) as string[];
    Promise.all(
      ids.map(async (id) => {
        const [run, reviews] = await Promise.all([
          request<SceneRun>(`/scene-runs/${id}`),
          request<SavedSceneReview[]>(`/scene-runs/${id}/reviews`),
        ]);
        return [id, { run, reviews }] as const;
      }),
    )
      .then((entries) => {
        if (live) {
          setSources(Object.fromEntries(entries));
          setError('');
        }
      })
      .catch((e: Error) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [key]);
  if (!items.length) return null;
  return (
    <section className="costume-card" aria-label="검수 후 보완">
      <h2>검수 후 이번 시도에서 보완할 내용</h2>
      <p>
        원래 목표와 기준 조건은 유지됩니다. 참조를 바꾸거나 기존 조건을 교체해야 한다면 위의 자료
        선택·작업별 변경도 함께 수정하세요. 보완 문구의 의미 충돌은 자동 판정하지 않습니다.
      </p>
      {error && <p role="alert">검수 근거를 읽지 못했습니다: {error}</p>}
      {items.map((item, index) => {
        const source = sources[item.runId];
        const target = source?.run.reviewTargets?.find((t) => t.id === item.targetId);
        const review = source?.reviews.find((r) => r.revision === item.reviewRevision);
        const observed = review?.items.find((i) => i.targetId === item.targetId);
        const edit = (patch: Partial<Followup>) =>
          change(items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)));
        return (
          <div key={item.id}>
            <h3>
              보완 {index + 1} · 검수 {item.reviewRevision}
            </h3>
            <details>
              <summary>원래 목표와 검수 근거</summary>
              {target && observed ? (
                <>
                  <p>{target.label}</p>
                  <pre>{target.target}</pre>
                  <p>관찰: {observed.observation || '기록 없음'}</p>
                  <p>비교 부위: {observed.region || '기록 없음'}</p>
                  <p>당시 수정 메모: {observed.nextChange}</p>
                  <a
                    href={`/api/images/${review!.candidateFileId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    검수했던 후보 보기
                  </a>
                  <p>이 후보를 이번 참조에 추가한 것은 아닙니다.</p>
                </>
              ) : (
                <p>검수 근거를 확인하지 못했습니다.</p>
              )}
            </details>
            <label>
              <input
                type="checkbox"
                checked={item.included}
                disabled={!target || !observed}
                onChange={(e) => edit({ included: e.target.checked })}
              />
              보완 {index + 1}을 이번 입력에 포함
            </label>
            <label>
              이번 보완 문구
              <textarea
                aria-label={`보완 ${index + 1} 문구`}
                value={item.instruction}
                onChange={(e) => edit({ instruction: e.target.value })}
              />
            </label>
          </div>
        );
      })}
    </section>
  );
}
