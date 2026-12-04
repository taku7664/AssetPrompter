import { useState } from 'react';
import {
  measure,
  measurementModes,
  measurementSchema,
  type CharacterMeasurement as Measurement,
  type MeasurementMode,
} from '../core/character-measurements.ts';
import { CURRENT_VIEWS, VIEW_LABELS } from '../core/character.ts';

export function MeasurementEvidence({ measurement: m }: { measurement: Measurement }) {
  return (
    <details>
      <summary>
        {m.label} · {measurementModes[m.mode].label}: {measure(m)?.toFixed(4)}
        {m.mode === 'shoulderSlope' ? '도' : ''} · 근거 보기
      </summary>
      <div className="measurement-surface">
        <img src={`/api/images/${m.fileId}`} alt={`${m.label} 저장된 측정 근거`} />
        {m.points.map((p, i) => (
          <span
            className="measurement-point"
            key={i}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <ol>
        {m.points.map((p, i) => (
          <li key={i}>
            {measurementModes[m.mode].points[i]}: x {p.x.toFixed(5)}, y {p.y.toFixed(5)}
          </li>
        ))}
      </ol>
      <p>
        사용자가 직접 선택한 기준점 · 이미지 {m.width} × {m.height}px
      </p>
    </details>
  );
}

export function CharacterMeasurement({
  files,
  onSave,
  onCancel,
}: {
  files: { fileId: string; label: string }[];
  onSave: (measurement: Measurement) => void;
  onCancel: () => void;
}) {
  const [fileId, setFileId] = useState(files[0].fileId);
  const [mode, setMode] = useState<MeasurementMode>('headCount');
  const [view, setView] = useState<NonNullable<Measurement['view']>>('front');
  const [points, setPoints] = useState<{ x: number | null; y: number | null }[]>([]);
  const [active, setActive] = useState(0);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [label, setLabel] = useState('');
  const [visible, setVisible] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [error, setError] = useState('');
  const names = measurementModes[mode].points;
  const complete = names.every((_, i) => points[i]?.x != null && points[i]?.y != null);
  const readyPoints = complete ? points.map((p) => ({ x: p.x!, y: p.y! })) : [];
  const value = measure({ mode, ...dimensions, points: readyPoints });
  function reset() {
    setPoints([]);
    setActive(0);
    setVisible(false);
    setError('');
  }
  function updatePoint(index: number, point: { x: number | null; y: number | null }) {
    setPoints((previous) =>
      Array.from({ length: names.length }, (_, i) =>
        i === index ? point : (previous[i] ?? { x: null, y: null }),
      ),
    );
    setVisible(false);
  }
  return (
    <section className="measurement-editor">
      <h4>이미지에서 기준점 측정</h4>
      <label>
        측정 시점
        <select
          aria-label="측정 시점"
          value={view}
          onChange={(e) => {
            setView(e.target.value as NonNullable<Measurement['view']>);
            reset();
          }}
        >
          {(mode === 'profileOffset' ? (['left', 'right'] as const) : CURRENT_VIEWS).map((v) => (
            <option key={v} value={v}>
              {VIEW_LABELS[v]}
            </option>
          ))}
        </select>
      </label>
      <p>
        보이는 신체 기준점을 직접 찍으세요. 머리카락·옷·갑옷의 외곽을 신체선으로 대신하지 마세요.
        가려져 구분할 수 없으면 측정을 취소하고 확인 불가로 기록하세요.
      </p>
      <label>
        측정할 이미지
        <select
          aria-label="측정할 이미지"
          value={fileId}
          onChange={(e) => {
            setFileId(e.target.value);
            setDimensions({ width: 0, height: 0 });
            reset();
          }}
        >
          {files.map((f, i) => (
            <option value={f.fileId} key={`${f.fileId}-${i}`}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        측정 방식
        <select
          aria-label="측정 방식"
          value={mode}
          onChange={(e) => {
            const nextMode = e.target.value as MeasurementMode;
            setMode(nextMode);
            if (nextMode === 'profileOffset' && view !== 'left' && view !== 'right')
              setView('left');
            reset();
          }}
        >
          {Object.entries(measurementModes).map(([key, entry]) => (
            <option key={key} value={key}>
              {entry.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        측정 이름
        <input
          aria-label="측정 이름"
          value={label}
          placeholder="예: 정면 어깨 너비 / 두개골 너비"
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <p>
        {mode === 'widthRatio'
          ? '앞의 두 점 사이 수평 너비를 뒤의 두 점 사이 수평 너비로 나눕니다. 두개골 너비를 기준으로 잴 때는 머리카락과 귀를 제외하세요.'
          : mode === 'profileOffset'
            ? '측면에서 보이는 외곽 두 점의 수평 거리 ÷ 두개골 윗점부터 턱까지의 픽셀 높이입니다. 가슴·골반·둔부의 비교 기준을 측정 이름에 적으세요. 실제 신체 깊이는 아닙니다.'
          : mode === 'headCount'
            ? '전신 세로 높이 ÷ 두개골 윗점부터 턱까지의 세로 길이입니다.'
            : mode === 'widthToHeight'
              ? '두개골의 수평 너비를 전신 세로 높이로 나눕니다. 같은 시점에서 측정하며 가이드의 가로·세로 배율을 맞출 때 사용합니다.'
              : mode === 'verticalPosition'
                ? '두개골 윗점 0, 맨발 발바닥 1 사이에서 기준점의 세로 위치를 계산합니다.'
                : '목 밑점에서 어깨뼈 끝으로 향하는 선과 수평선 사이 각도입니다. 아래쪽 기울기는 양수입니다.'}
      </p>
      <label>
        다음에 찍을 점
        <select
          aria-label="다음에 찍을 점"
          value={active}
          onChange={(e) => setActive(Number(e.target.value))}
        >
          {names.map((name, i) => (
            <option value={i} key={name}>
              {i + 1}. {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        측정 이미지 확대
        <input
          aria-label="측정 이미지 확대"
          type="range"
          min="100"
          max="300"
          step="25"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
        />
      </label>
      <div className="measurement-viewport">
        <div className="measurement-surface" style={{ width: `${zoom}%` }}>
          <img
            src={`/api/images/${fileId}`}
            alt="기준점을 찍을 측정 이미지"
            draggable={false}
            onLoad={(e) =>
              setDimensions({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              updatePoint(active, {
                x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
                y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
              });
              setActive((i) => Math.min(i + 1, names.length - 1));
            }}
            onError={() => setError('측정 이미지를 불러오지 못했습니다.')}
          />
          {points.map((p, i) =>
            p.x != null && p.y != null ? (
              <span
                className="measurement-point"
                key={i}
                style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              >
                {i + 1}
              </span>
            ) : null,
          )}
        </div>
      </div>
      <details>
        <summary>좌표 직접 입력 · 이미지 왼쪽 위 0, 오른쪽 아래 1</summary>
        {names.map((name, i) => (
          <div className="character-two" key={name}>
            {(['x', 'y'] as const).map((axis) => (
              <label key={axis}>
                {i + 1}. {name} {axis}
                <input
                  aria-label={`측정점 ${i + 1} ${axis}`}
                  type="number"
                  min="0"
                  max="1"
                  step="0.001"
                  value={points[i]?.[axis] ?? ''}
                  onChange={(e) =>
                    updatePoint(i, {
                      ...(points[i] ?? { x: null, y: null }),
                      [axis]: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </label>
            ))}
          </div>
        ))}
      </details>
      <p aria-live="polite">
        측정값:{' '}
        {value === null
          ? '기준점 개수·순서·거리를 확인하세요'
          : `${value.toFixed(4)}${mode === 'shoulderSlope' ? '도' : ''}`}
      </p>
      <p>
        반올림 전 좌표를 보관합니다. 표시 소수점은 측정 정확도를 보장하지 않습니다. 같은 시점·배율과
        원근을 확인한 뒤 해석하세요.
      </p>
      <label className="check-label">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        기준점이 실제로 보이고 같은 시점의 신체를 측정했음을 확인했습니다
      </label>
      {error && <p role="alert">{error}</p>}
      <button
        disabled={!visible || value === null || !label.trim() || !dimensions.width}
        onClick={() => {
          const parsed = measurementSchema.safeParse({
            id: crypto.randomUUID(),
            fileId,
            mode,
            label,
            ...dimensions,
            points: readyPoints,
            landmarksVisible: visible,
            view,
          });
          if (parsed.success) onSave(parsed.data);
          else setError('좌표 범위와 기준점을 확인하세요.');
        }}
      >
        측정값을 검수에 추가
      </button>
      <button onClick={onCancel}>측정 취소</button>
    </section>
  );
}
