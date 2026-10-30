import { useEffect, useRef, useState } from 'react';
import { request } from './api.ts';

/**
 * 입력이 바뀌면 잠시 뒤 서버에 제출문 검사를 요청해 결과를 들고 있습니다.
 * `current`는 지금 화면의 입력으로 받은 결과인지이며, 복사·내려받기는 이 값이 참일 때만 허용합니다.
 */
export function usePreview<T>({
  path,
  key,
  body,
  fallback,
  delay = 220,
}: {
  path: string;
  /** 입력 전체를 직렬화한 값입니다. 바뀔 때마다 다시 검사합니다. */
  key: string;
  body: () => unknown;
  /** 요청이 실패했을 때 오류만 담아 보여 줄 결과입니다. */
  fallback: (message: string) => T;
  delay?: number;
}) {
  const [preview, setPreview] = useState<T | null>(null);
  const [previewKey, setPreviewKey] = useState('');
  const [pending, setPending] = useState(true);
  const latest = useRef({ body, fallback });
  latest.current = { body, fallback };
  useEffect(() => {
    let alive = true;
    setPending(true);
    const timer = setTimeout(() => {
      request<T>(path, { method: 'POST', body: JSON.stringify(latest.current.body()) })
        .then((result) => {
          if (!alive) return;
          setPreview(result);
          setPreviewKey(key);
          setPending(false);
        })
        .catch((error: Error) => {
          if (!alive) return;
          // 서버 검증 메시지의 머리말은 오류 상자 제목과 겹치므로 떼어 냅니다.
          setPreview(latest.current.fallback(error.message.replace(/^입력을 확인하세요\.\s*/, '')));
          setPreviewKey(key);
          setPending(false);
        });
    }, delay);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [path, key, delay]);
  return { preview, current: previewKey === key && !pending, pending };
}
