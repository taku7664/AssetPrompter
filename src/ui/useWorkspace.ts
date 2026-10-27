import { useEffect, useRef, useState } from 'react';
import { commitHistory, redo, undo, type History } from '../core/edit.ts';
import type { Work } from '../core/model.ts';
import { api } from './api.ts';

export function useWorkspace() {
  const [history, setHistory] = useState<History<Work> | null>(null);
  const [status, setStatus] = useState('불러오는 중');
  const [error, setError] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const revision = useRef(0);
  const saved = useRef('');
  const queue = useRef<Promise<void>>(Promise.resolve());
  const blocked = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    let cancelled = false;
    alive.current = true;
    void api
      .draft()
      .then(({ work, revision: value }) => {
        if (cancelled) return;
        revision.current = value;
        saved.current = JSON.stringify(work);
        setSavedSnapshot(saved.current);
        setHistory({ past: [], present: work, future: [] });
        setStatus('자동 저장됨');
      })
      .catch((reason: Error) => {
        if (!cancelled) setError(reason.message);
      });
    return () => {
      cancelled = true;
      alive.current = false;
    };
  }, []);

  const work = history?.present;
  useEffect(() => {
    if (!work || blocked.current) return;
    if (JSON.stringify(work) !== saved.current) setStatus('저장 중');
    const timer = setTimeout(() => {
      const serialized = JSON.stringify(work);
      queue.current = queue.current.then(async () => {
        if (blocked.current || serialized === saved.current) return;
        try {
          const result = await api.saveDraft(work, revision.current);
          revision.current = result.revision;
          saved.current = serialized;
          if (alive.current) {
            setSavedSnapshot(serialized);
            setStatus('자동 저장됨');
          }
        } catch (reason) {
          blocked.current = true;
          if (alive.current) {
            setError(reason instanceof Error ? reason.message : '저장하지 못했습니다.');
            setStatus('저장 안 됨');
          }
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [work]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (work && JSON.stringify(work) !== saved.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [work]);

  function change(update: Work | ((current: Work) => Work)) {
    setHistory((current) =>
      current
        ? commitHistory(current, typeof update === 'function' ? update(current.present) : update)
        : current,
    );
  }
  async function retry() {
    if (!work) return;
    try {
      const current = await api.draft();
      if (current.revision !== revision.current)
        throw new Error(
          '다른 창에서 작업을 바꿨습니다. 현재 작업을 다른 이름으로 저장한 뒤 다시 불러오세요.',
        );
      const result = await api.saveDraft(work, revision.current);
      revision.current = result.revision;
      saved.current = JSON.stringify(work);
      setSavedSnapshot(saved.current);
      blocked.current = false;
      setError('');
      setStatus('자동 저장됨');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '재시도하지 못했습니다.');
    }
  }
  const saveStatus =
    status !== '저장 안 됨' && work && JSON.stringify(work) !== savedSnapshot ? '저장 중' : status;
  return {
    history,
    work,
    change,
    status: saveStatus,
    error,
    retry,
    undo: () => setHistory((current) => (current ? undo(current) : current)),
    redo: () => setHistory((current) => (current ? redo(current) : current)),
  };
}
