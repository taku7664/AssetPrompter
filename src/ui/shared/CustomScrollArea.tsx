import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './scroll-area.css';

/** 기본 스크롤 동작은 유지하면서 화면에 직접 조작할 수 있는 트랙을 표시합니다. */
export function CustomScrollArea({
  children,
  className = '',
  resetKey,
  label = '작업 내용',
}: {
  children: ReactNode;
  className?: string;
  resetKey?: number | string;
  label?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerY: number; scrollTop: number } | null>(null);
  const [metrics, setMetrics] = useState({ height: 0, scrollHeight: 0, scrollTop: 0 });

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const measure = () =>
      setMetrics({
        height: viewport.clientHeight,
        scrollHeight: viewport.scrollHeight,
        scrollTop: viewport.scrollTop,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    if (viewport.firstElementChild) observer.observe(viewport.firstElementChild);
    viewport.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', measure);
    };
  }, [children]);

  useLayoutEffect(() => {
    if (viewportRef.current) viewportRef.current.scrollTop = 0;
  }, [resetKey]);

  const overflow = Math.max(0, metrics.scrollHeight - metrics.height);
  const trackHeight = metrics.height;
  const thumbHeight = overflow
    ? Math.max(38, (trackHeight * metrics.height) / metrics.scrollHeight)
    : trackHeight;
  const travel = Math.max(0, trackHeight - thumbHeight);
  const thumbTop = overflow ? (metrics.scrollTop / overflow) * travel : 0;

  return (
    <div className={`custom-scroll-area ${className}`}>
      <div
        className="custom-scroll-viewport"
        ref={viewportRef}
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        <div className="custom-scroll-content">{children}</div>
      </div>
      {overflow > 1 && (
        <div
          className="custom-scroll-track"
          aria-hidden="true"
          onPointerDown={(event) => {
            if (event.target !== event.currentTarget || !viewportRef.current || !travel) return;
            const rect = event.currentTarget.getBoundingClientRect();
            viewportRef.current.scrollTop =
              ((event.clientY - rect.top - thumbHeight / 2) / travel) * overflow;
          }}
        >
          <div
            className="custom-scroll-thumb"
            style={{ height: thumbHeight, transform: `translateY(${thumbTop}px)` }}
            onPointerDown={(event) => {
              if (!viewportRef.current) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              dragRef.current = {
                pointerY: event.clientY,
                scrollTop: viewportRef.current.scrollTop,
              };
            }}
            onPointerMove={(event) => {
              if (!dragRef.current || !viewportRef.current || !travel) return;
              viewportRef.current.scrollTop =
                dragRef.current.scrollTop +
                ((event.clientY - dragRef.current.pointerY) / travel) * overflow;
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
          />
        </div>
      )}
    </div>
  );
}
