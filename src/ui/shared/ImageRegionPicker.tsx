import { useRef, useState, type PointerEvent } from 'react';
import { Dialog } from './Dialog.tsx';
import './image-region-picker.css';

export type ImageRegion = { left: number; top: number; width: number; height: number };

/** 원본 표시 크기와 실제 픽셀 좌표를 연결해 선택한 영역을 반환합니다. */
export function ImageRegionPicker({
  src,
  busy,
  error,
  title = '기준으로 사용할 영역 선택',
  useLabel = '선택 영역으로 후보 만들기',
  onClose,
  onUse,
}: {
  src: string;
  busy: boolean;
  error?: string;
  title?: string;
  useLabel?: string;
  onClose: () => void;
  onUse: (area: ImageRegion) => void;
}) {
  const image = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [area, setArea] = useState<ImageRegion | null>(null);
  const point = (event: PointerEvent) => {
    const rect = image.current!.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(size.width, Math.round(((event.clientX - rect.left) / rect.width) * size.width)),
      ),
      y: Math.max(
        0,
        Math.min(size.height, Math.round(((event.clientY - rect.top) / rect.height) * size.height)),
      ),
    };
  };
  const move = (event: PointerEvent) => {
    if (!start.current) return;
    const end = point(event);
    setArea({
      left: Math.min(start.current.x, end.x),
      top: Math.min(start.current.y, end.y),
      width: Math.abs(end.x - start.current.x),
      height: Math.abs(end.y - start.current.y),
    });
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <p>이미지에서 필요한 부분을 드래그하세요. 원본 픽셀을 그대로 가져옵니다.</p>
      {error && <p role="alert">{error}</p>}
      <div
        className="image-region-stage"
        onPointerDown={(event) => {
          if (busy || !size.width) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = point(event);
          setArea(null);
        }}
        onPointerMove={move}
        onPointerUp={(event) => {
          move(event);
          start.current = null;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
      >
        <img
          ref={image}
          src={src}
          alt="영역을 선택할 원본"
          draggable={false}
          onLoad={(event) =>
            setSize({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
        />
        {area && (
          <div
            className="image-region-selection"
            style={{
              left: `${(area.left / size.width) * 100}%`,
              top: `${(area.top / size.height) * 100}%`,
              width: `${(area.width / size.width) * 100}%`,
              height: `${(area.height / size.height) * 100}%`,
            }}
          />
        )}
      </div>
      <div className="image-region-actions">
        <span>{area ? `${area.width} × ${area.height}px` : '영역을 선택하세요'}</span>
        <button
          type="button"
          disabled={busy || !size.width}
          onClick={() => setArea({ left: 0, top: 0, ...size })}
        >
          전체 선택
        </button>
        <button
          type="button"
          disabled={busy || !area?.width || !area.height}
          onClick={() => area && onUse(area)}
        >
          {useLabel}
        </button>
      </div>
    </Dialog>
  );
}
