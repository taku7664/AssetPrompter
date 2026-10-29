import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GripVertical, MoreHorizontal } from 'lucide-react';

type Action = { label: string; run: () => void; disabled?: boolean };

/** 손잡이에서만 끌기를 시작해 입력 내용의 선택·복사를 방해하지 않습니다. */
export function ItemActions({
  id,
  group,
  label,
  caption,
  disabled,
  move,
  drop,
  actions = [],
  children,
}: {
  id: string;
  group: string;
  label: string;
  caption?: string;
  disabled?: boolean;
  move: (direction: number) => void;
  drop: (id: string) => void;
  actions?: Action[];
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  const [after, setAfter] = useState(false);
  const [dragging, setDragging] = useState(false);
  const item = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const close = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node))
        setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div
      ref={item}
      className={`item-actions ${over ? 'drop-over' : ''} ${after ? 'drop-after' : ''} ${dragging ? 'is-dragging' : ''}`}
      onDragOver={(e) => {
        if (!disabled && e.dataTransfer.types.includes(`application/x-ap-${group}`)) {
          e.preventDefault();
          if (!dragging) {
            const source = document.querySelector('.item-actions.is-dragging');
            setAfter(
              !!source &&
                !!(
                  source.compareDocumentPosition(e.currentTarget) & Node.DOCUMENT_POSITION_FOLLOWING
                ),
            );
            setOver(true);
          }
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        const source = e.dataTransfer.getData(`application/x-ap-${group}`);
        if (!disabled && source) {
          e.preventDefault();
          e.stopPropagation();
          drop(source);
        }
      }}
      onContextMenu={(e) => {
        if (
          !disabled &&
          !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable]') &&
          !window.getSelection()?.toString()
        ) {
          e.preventDefault();
          setOpen(true);
        }
      }}
    >
      <div className="item-action-bar">
        <button
          className="icon-button item-grip"
          draggable={!disabled}
          disabled={disabled}
          aria-label={`${label} 순서 이동`}
          title="끌어서 이동 · Alt+↑/↓"
          onDragStart={(e) => {
            e.dataTransfer.setData(`application/x-ap-${group}`, id);
            e.dataTransfer.effectAllowed = 'move';
            const rect = item.current!.getBoundingClientRect();
            e.dataTransfer.setDragImage(item.current!, e.clientX - rect.left, e.clientY - rect.top);
            setDragging(true);
          }}
          onDragEnd={() => {
            setDragging(false);
            setOver(false);
          }}
          onKeyDown={(e) => {
            if (e.altKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
              e.preventDefault();
              move(['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1);
            }
          }}
        >
          <GripVertical size={18} />
        </button>
        <span className="item-action-label">{caption ?? label}</span>
        <button
          ref={trigger}
          className="icon-button item-more"
          disabled={disabled}
          aria-label={`${label} 메뉴`}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <MoreHorizontal size={16} />
        </button>
      </div>
      {open && (
        <div
          ref={menu}
          className="item-menu"
          role="menu"
          aria-label={`${label} 작업`}
          onKeyDown={(e) => {
            if (e.key === 'Tab') setOpen(false);
            if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
              trigger.current?.focus();
            }
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
              e.preventDefault();
              const buttons = Array.from(
                menu.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
              );
              const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
              buttons[
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? buttons.length - 1
                    : (i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
              ]?.focus();
            }
          }}
        >
          {actions.map((action) => (
            <button
              key={action.label}
              role="menuitem"
              disabled={action.disabled}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                action.run();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
