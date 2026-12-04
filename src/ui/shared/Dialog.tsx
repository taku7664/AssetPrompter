import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { CustomScrollArea } from './CustomScrollArea.tsx';

export function Dialog({
  title,
  onClose,
  children,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef(
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  useEffect(() => {
    const element = dialog.current!;
    const previousFocus = opener.current;
    element.showModal();
    return () => {
      element.close();
      // StrictMode의 재설정에서는 이동하지 않고 실제로 닫힌 뒤 원래 조작으로 돌아갑니다.
      queueMicrotask(() => {
        if (!element.isConnected && previousFocus?.isConnected) previousFocus.focus();
      });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`dialog${className ? ` ${className}` : ''}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          onClose();
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button className="icon-button ghost" aria-label="닫기" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <CustomScrollArea className="dialog-scroll" label={`${title} 내용`}>
        {children}
      </CustomScrollArea>
    </dialog>
  );
}
