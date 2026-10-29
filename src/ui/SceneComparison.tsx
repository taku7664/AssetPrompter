import type { SceneReview } from '../core/scene-review.ts';
import './scene-comparison.css';

/** 사용자가 정한 위아래 기준점을 같은 높이에 표시하며 원본 파일은 바꾸지 않습니다. */
export function SceneComparison({
  images,
  frames = [],
  onChange,
}: {
  images: { id: string; label: string }[];
  frames: SceneReview['comparisonFrames'];
  onChange: (frames: NonNullable<SceneReview['comparisonFrames']>) => void;
}) {
  return (
    <section aria-label="표시 높이 맞춰 비교">
      <h4>표시 높이 맞춰 비교</h4>
      <p>
        각 이미지에서 같은 기준점(예: 모자 위와 신발 아래)의 위치를 위에서부터 %로 지정하세요. 두
        기준점 사이를 같은 높이로 표시합니다. 자세·원근이 다르면 실제 치수 비교가 아닙니다. 설정은
        검수와 함께 저장하며 제출 이미지에는 적용하지 않습니다.
      </p>
      <div className="scene-comparison-grid">
        {images.map(({ id, label }) => {
          const frame = frames.find((f) => f.fileId === id) ?? { fileId: id, top: 0, bottom: 100 };
          const update = (key: 'top' | 'bottom', value: number) => {
            if (!Number.isFinite(value)) return;
            const next = { ...frame, [key]: value };
            if (next.top < 0 || next.bottom > 100 || next.bottom - next.top < 10) return;
            onChange([...frames.filter((f) => f.fileId !== id), next]);
          };
          return (
            <figure key={`${label}-${id}`}>
              <figcaption>{label}</figcaption>
              <div className="scene-comparison-frame">
                <img
                  src={`/api/images/${id}`}
                  alt={label}
                  style={{
                    height: `${10000 / (frame.bottom - frame.top)}%`,
                    top: `${(-100 * frame.top) / (frame.bottom - frame.top)}%`,
                  }}
                />
              </div>
              <label>
                위 기준점 (%)
                <input
                  aria-label={`${label} 위 기준점`}
                  type="number"
                  min={0}
                  max={frame.bottom - 10}
                  value={frame.top}
                  onChange={(e) => update('top', e.target.valueAsNumber)}
                />
              </label>
              <label>
                아래 기준점 (%)
                <input
                  aria-label={`${label} 아래 기준점`}
                  type="number"
                  min={frame.top + 10}
                  max={100}
                  value={frame.bottom}
                  onChange={(e) => update('bottom', e.target.valueAsNumber)}
                />
              </label>
              <a href={`/api/images/${id}`} target="_blank" rel="noreferrer">
                {label} 원본 크기로 열기
              </a>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
