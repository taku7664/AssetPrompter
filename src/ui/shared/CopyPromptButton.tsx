import { useState } from 'react';

/** 검사를 마친 현재 제출문만 복사하고 권한 실패를 화면에 표시합니다. */
export function CopyPromptButton({ text, disabled }: { text: string; disabled: boolean }) {
  const [status, setStatus] = useState('');
  return (
    <div className="copy-prompt-action">
      <button
        disabled={disabled}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setStatus('제출문을 복사했습니다.');
          } catch {
            setStatus(
              '복사하지 못했습니다. 브라우저 권한을 확인하거나 제출문을 직접 선택해 복사하세요.',
            );
          }
        }}
      >
        제출문 복사
      </button>
      <span aria-live="polite" aria-label="제출문 복사 알림">
        {disabled ? '' : status}
      </span>
    </div>
  );
}
