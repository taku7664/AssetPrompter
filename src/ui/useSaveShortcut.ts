import { useEffect } from 'react';

/** 입력 중에도 Ctrl/Cmd+S로 현재 작업을 저장하고 브라우저 저장 창을 막습니다. */
export function useSaveShortcut(save: () => void, enabled: boolean) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && !event.altKey) {
        if (document.querySelector('dialog[open]')) return;
        event.preventDefault();
        if (enabled) save();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [save, enabled]);
}
