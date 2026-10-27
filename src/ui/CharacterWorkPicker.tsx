import { useState } from 'react';
import { request } from './api.ts';
import type { CharacterProduction } from '../core/character-production.ts';

export type SavedCharacter = {
  revision: number;
  latestRevision?: number;
  draft: CharacterProduction;
};
type Version = { revision: number; name: string; savedAt: string };

export function CharacterWorkPicker({
  works,
  busy,
  onLoad,
  onError,
}: {
  works: { id: string; name: string; revision: number }[];
  busy: boolean;
  onLoad: (saved: SavedCharacter) => void;
  onError: (message: string) => void;
}) {
  const [versions, setVersions] = useState<Record<string, Version[]>>({});
  const [loading, setLoading] = useState(false);
  async function load(id: string, revision?: number) {
    setLoading(true);
    try {
      onLoad(
        await request<SavedCharacter>(
          `/characters/${encodeURIComponent(id)}${revision ? `?revision=${revision}` : ''}`,
        ),
      );
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }
  async function history(id: string) {
    setLoading(true);
    try {
      const items = await request<Version[]>(`/characters/${encodeURIComponent(id)}/versions`);
      setVersions((v) => ({ ...v, [id]: items }));
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="character-work-list">
      {works.length ? (
        works.map((w) => (
          <article className="character-version-card" key={w.id}>
            <button disabled={busy || loading} onClick={() => void load(w.id)}>
              {w.name}
              <span>버전 {w.revision}</span>
            </button>
            <button disabled={busy || loading} onClick={() => void history(w.id)}>
              저장 버전 보기
            </button>
            {versions[w.id] && (
              <ol>
                {versions[w.id].map((v) => (
                  <li key={v.revision}>
                    <button disabled={busy || loading} onClick={() => void load(w.id, v.revision)}>
                      버전 {v.revision} 열기
                    </button>
                    <span>
                      {v.revision === w.revision ? '최신 · ' : ''}
                      {new Date(v.savedAt).toLocaleString('ko-KR')}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </article>
        ))
      ) : (
        <p>저장한 캐릭터 작업이 없습니다.</p>
      )}
    </div>
  );
}
