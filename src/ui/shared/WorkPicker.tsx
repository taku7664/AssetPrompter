import { useEffect, useState } from 'react';
import { Dialog } from './Dialog.tsx';
import { request } from '../api.ts';
import type { SceneSources } from '../../core/scene-sources.ts';
import {
  adoptionText,
  revisionAdoptionText,
  workAdoptions,
  type AdoptionKind,
  type WorkAdoption,
} from '../../core/work-adoption.ts';

export type WorkSummary = { id: string; name: string; revision: number };
type Version = { revision: number; name: string; savedAt?: string };

/** 저장한 작업과 버전 이력을 같은 모양으로 고르는 대화상자입니다. 실제 열기는 작업실이 맡습니다. */
export function WorkPicker({
  base,
  busy,
  describe,
  filter,
  adoption,
  onOpen,
  onClose,
}: {
  /** 채택 여부를 보여 줄 작업 종류입니다. 채택 절차가 없는 작업실은 생략합니다. */
  adoption?: AdoptionKind;
  /** `/characters`처럼 목록과 버전을 읽을 API 경로입니다. */
  base: string;
  busy: boolean;
  /** 이름 앞에 붙일 설명(가이드 종류 등)입니다. */
  describe?: (work: WorkSummary & Record<string, unknown>) => string;
  /** 작업실이 종류별로 나뉘어 있을 때 다른 종류의 저장본을 숨깁니다. */
  filter?: (work: WorkSummary & Record<string, unknown>) => boolean;
  onOpen: (id: string, revision?: number) => void;
  onClose: () => void;
}) {
  const [works, setWorks] = useState<(WorkSummary & Record<string, unknown>)[] | null>(null);
  const [versions, setVersions] = useState<Record<string, Version[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [adopted, setAdopted] = useState<Map<string, WorkAdoption> | null>(null);
  useEffect(() => {
    if (!adoption) return;
    let alive = true;
    // 채택 표시는 덧붙이는 정보입니다. 읽지 못해도 목록은 그대로 엽니다.
    request<SceneSources>('/scene-sources')
      .then((sources) => {
        if (alive) setAdopted(workAdoptions(sources, adoption));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [adoption]);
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
        ) : works.filter((w) => !filter || filter(w)).length ? (
          works
            .filter((w) => !filter || filter(w))
            .map((w) => (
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
                {adopted && (
                  <p
                    className="work-adoption"
                    data-state={
                      adopted.get(w.id)?.usable.length
                        ? 'usable'
                        : adopted.get(w.id)?.held.length
                          ? 'held'
                          : 'none'
                    }
                  >
                    {adoptionText(adopted.get(w.id))}
                  </p>
                )}
                {versions[w.id] && (
                  <ol>
                    {versions[w.id].map((v) => (
                      <li key={v.revision}>
                        <button disabled={busy || loading} onClick={() => onOpen(w.id, v.revision)}>
                          버전 {v.revision} 열기
                        </button>
                        <span>
                          {[
                            revisionAdoptionText(adopted?.get(w.id), v.revision),
                            v.revision === w.revision ? '최신' : '',
                            v.savedAt ? new Date(v.savedAt).toLocaleString('ko-KR') : '',
                            v.name !== w.name ? v.name : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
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
