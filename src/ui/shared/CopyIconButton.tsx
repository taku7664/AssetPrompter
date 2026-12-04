import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

/** 텍스트 영역 안에 놓는 작은 복사 버튼입니다. */
export function CopyIconButton({
  text,
  disabled = false,
  label = '복사',
}: {
  text: string;
  disabled?: boolean;
  label?: string;
}) {
  const [lastCopy, setLastCopy] = useState<{ text: string; status: string } | null>(null);
  const status = lastCopy?.text === text ? lastCopy.status : '';
  return (
    <div className="copy-icon-action">
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setLastCopy({ text, status: '복사했습니다.' });
          } catch {
            setLastCopy({ text, status: '복사하지 못했습니다. 내용을 직접 선택해 복사하세요.' });
          }
        }}
      >
        {status === '복사했습니다.' ? <Check size={16} /> : <Copy size={16} />}
      </button>
      <span className="visually-hidden" role="status">
        {status}
      </span>
    </div>
  );
}
