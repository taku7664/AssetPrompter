import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.tsx';
import { request } from './api.ts';

export type WorkSummary = { id: string; name: string; revision: number };
type Version = { revision: number; name: string; savedAt?: string };

/** 저장한 작업과 버전 이력을 같은 모양으로 고르는 대화상자입니다. 실제 열기는 작업실이 맡습니다. */
export function WorkPicker({
  base,
  busy,
  describe,
  onOpen,
  onClose,
}: {
  /** `/characters`처럼 목록과 버전을 읽을 API 경로입니다. */
  base: string;
  busy: boolean;
  /** 이름 앞에 붙일 설명(가이드 종류 등)입니다. */
  describe?: (work: WorkSummary & Record<string, unknown>) => string;
  onOpen: (id: string, revision?: number) => void;
  onClose: () => void;
}) {
  const [works, setWorks] = useState<(WorkSummary & Record<string, unknown>)[] | null>(null);
  const [versions, setVersions] = useState<Record<string, Version[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    request<typeof works>(base)
      .then((items) => {
        if (alive) setWorks(items);
      })
      .catch((e) => {
        if (alive) {
          setWorks([]);
          setError((e as Error).message);
        }
      });
    return () => {
      alive = false;
    };
  }, [base]);
  async function history(id: string) {
    setLoading(true);
    try {
      const items = await request<Version[]>(`${base}/${encodeURIComponent(id)}/versions`);
      setVersions((v) => ({ ...v, [id]: items }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <Dialog title="저장한 작업 열기" onClose={onClose}>
      {error && <p role="alert">{error}</p>}
      <div className="work-list">
        {works === null ? (
          <p>불러오는 중…</p>
        ) : works.length ? (
          works.map((w) => (
            <article className="work-card" key={w.id} data-id={w.id}>
              <button disabled={busy || loading} onClick={() => onOpen(w.id)}>
                <span className="work-name">
                  {describe ? `${describe(w)} · ` : ''}
                  {w.name}
                </span>
                <span>버전 {w.revision}</span>
              </button>
              <button disabled={busy || loading} onClick={() => void history(w.id)}>
                저장 버전 보기
              </button>
              {versions[w.id] && (
                <ol>
                  {versions[w.id].map((v) => (
                    <li key={v.revision}>
                      <button disabled={busy || loading} onClick={() => onOpen(w.id, v.revision)}>
                        버전 {v.revision} 열기
                      </button>
                      <span>
                        {v.revision === w.revision ? '최신' : ''}
                        {v.revision === w.revision && v.savedAt ? ' · ' : ''}
                        {v.savedAt ? new Date(v.savedAt).toLocaleString('ko-KR') : ''}
                        {v.name !== w.name ? ` · ${v.name}` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </article>
          ))
        ) : (
          <p>저장한 작업이 없습니다.</p>
        )}
      </div>
    </Dialog>
  );
}
