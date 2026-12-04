import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Dialog } from './Dialog.tsx';
import { CopyIconButton } from './CopyIconButton.tsx';
import { removePropPrompt } from './pose-prop-prompt.ts';
import './prop-axis-editor.css';

type Point = { x: number; y: number };
type Tool = 'axis' | 'handBox' | 'hand';
type BaseImage = HTMLImageElement | HTMLCanvasElement;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('이미지를 열지 못했습니다.'));
    image.src = src;
  });
}

/** 사용자가 고른 축과 손 앞 가림을 소품 없는 바탕에 합성합니다. */
export function PropAxisEditor({
  candidateFileId,
  otherCandidates,
  busy,
  onClose,
  onUse,
}: {
  candidateFileId: string;
  otherCandidates: Array<{ fileId: string; label: string }>;
  busy: boolean;
  onClose: () => void;
  onUse: (file: File) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const prepDetails = useRef<HTMLDetailsElement>(null);
  const mask = useRef<HTMLCanvasElement | null>(null);
  const source = useRef<HTMLImageElement | null>(null);
  const base = useRef<BaseImage | null>(null);
  const drawing = useRef(false);
  const lastPaint = useRef<Point | null>(null);
  const selectionStart = useRef<Point | null>(null);
  const [blankUrl, setBlankUrl] = useState('');
  const [selectedBaseFileId, setSelectedBaseFileId] = useState('');
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [axis, setAxis] = useState<Point[]>([]);
  const [tool, setTool] = useState<Tool>('axis');
  const [zoomed, setZoomed] = useState(false);
  const [kind, setKind] = useState<'blade' | 'shaft'>('blade');
  const [widthPercent, setWidthPercent] = useState(2.5);
  const [handleLength, setHandleLength] = useState(6.5);
  const [brushPercent, setBrushPercent] = useState(.8);
  const [error, setError] = useState('');
  const [alignmentNote, setAlignmentNote] = useState('');
  const [sourceReady, setSourceReady] = useState(false);
  const [baseReady, setBaseReady] = useState(false);
  const [selection, setSelection] = useState<{ start: Point; end: Point } | null>(null);
  const axisStart = axis[0];

  const initializeBaseImage = useCallback((image: BaseImage, preserveAxis = false) => {
    base.current = image;
    setDimensions({ width: image.width, height: image.height });
    if (!preserveAxis) setAxis([]);
    setSelection(null);
    setTool('axis');
    const layer = document.createElement('canvas');
    layer.width = image.width;
    layer.height = image.height;
    mask.current = layer;
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    loadImage(`/api/images/${candidateFileId}`)
      .then((image) => {
        if (!active) return;
        source.current = image;
        setSourceReady(true);
        initializeBaseImage(image);
        setAlignmentNote('');
      })
      .catch((reason: Error) => active && setError(reason.message));
    return () => { active = false; };
  }, [candidateFileId, initializeBaseImage]);

  useEffect(() => {
    if (!blankUrl) return;
    let active = true;
    loadImage(blankUrl)
      .then((image) => {
        if (!active) return;
        const original = source.current;
        if (original && (image.width !== original.width || image.height !== original.height)) {
          if (Math.abs(image.width - original.width) > 1 || Math.abs(image.height - original.height) > 1) {
            setError('소품을 지운 이미지는 원래 결과와 가로·세로 크기가 같아야 합니다.');
            return;
          }
          const aligned = document.createElement('canvas');
          aligned.width = original.width;
          aligned.height = original.height;
          const context = aligned.getContext('2d');
          if (!context) {
            setError('이미지를 맞추지 못했습니다.');
            return;
          }
          context.drawImage(image, 0, 0, aligned.width, aligned.height);
          initializeBaseImage(aligned, true);
          setAlignmentNote('가로·세로 1픽셀 차이는 원래 결과 크기에 맞췄습니다.');
          setBaseReady(true);
          return;
        }
        initializeBaseImage(image, true);
        setAlignmentNote('');
        setBaseReady(true);
      })
      .catch((reason: Error) => active && setError(reason.message));
    return () => { active = false; };
  }, [blankUrl, initializeBaseImage]);

  useEffect(() => () => { if (blankUrl.startsWith('blob:')) URL.revokeObjectURL(blankUrl); }, [blankUrl]);

  useEffect(() => {
    if ((!zoomed && tool === 'axis') || !axisStart || !stage.current || !canvas.current) return;
    const frame = requestAnimationFrame(() => {
      if (!stage.current || !canvas.current) return;
      const viewport = stage.current.closest<HTMLElement>('.custom-scroll-viewport');
      if (!viewport) return;
      const canvasTop = canvas.current.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop;
      viewport.scrollTop = canvasTop + axisStart.y / dimensions.height * canvas.current.clientHeight - viewport.clientHeight / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, [tool, zoomed, dimensions.height, axisStart]);

  useEffect(() => {
    const target = canvas.current;
    const background = base.current;
    if (!target || !background) return;
    target.width = background.width;
    target.height = background.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    const displayImage = axis.length < 2 && source.current ? source.current : background;
    ctx.drawImage(displayImage, 0, 0, background.width, background.height);
    if (axis.length === 2 && !baseReady) {
      const [start, end] = axis;
      ctx.strokeStyle = '#1c805c';
      ctx.lineWidth = Math.max(3, background.width * .004);
      ctx.setLineDash([Math.max(8, background.width * .012), Math.max(5, background.width * .008)]);
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const p of axis) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(5, background.width * .007), 0, Math.PI * 2);
        ctx.fillStyle = '#1c805c';
        ctx.fill();
      }
    }
    if (axis.length === 2 && baseReady) {
      const [guard, tip] = axis;
      const dx = tip.x - guard.x;
      const dy = tip.y - guard.y;
      const length = Math.hypot(dx, dy);
      if (length > 10) {
        const u = { x: dx / length, y: dy / length };
        const v = { x: u.y, y: -u.x };
        const half = Math.max(2, background.width * widthPercent / 100);
        const point = (along: number, across = 0) => ({
          x: guard.x + u.x * along + v.x * across,
          y: guard.y + u.y * along + v.y * across,
        });
        const polygon = (points: Point[], fill: string | CanvasGradient, outline: string) => {
          ctx.beginPath();
          ctx.moveTo(points[0].x, points[0].y);
          points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = outline;
          ctx.lineWidth = Math.max(1, half / 13);
          ctx.stroke();
        };
        if (kind === 'blade') {
          const taper = Math.min(length * .22, half * 2);
          const near = point(0, -half);
          const far = point(0, half);
          const bladeShade = ctx.createLinearGradient(near.x, near.y, far.x, far.y);
          bladeShade.addColorStop(0, '#8c9398');
          bladeShade.addColorStop(.46, '#e2e5e6');
          bladeShade.addColorStop(1, '#a7acb0');
          polygon([point(0, -half), point(0, half), point(length - taper, half * .65), point(length), point(length - taper, -half * .65)], bladeShade, '#555b60');
          ctx.strokeStyle = '#e8e9ea';
          ctx.lineWidth = Math.max(1, half * .32);
          ctx.beginPath();
          const a = point(half * .3);
          const b = point(length - taper);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#545a5c';
          ctx.lineWidth = half * 2 + 2;
          ctx.beginPath();
          const a = point(-half * 5);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(tip.x, tip.y);
          ctx.stroke();
          ctx.strokeStyle = '#bfc1c3';
          ctx.lineWidth = half * 2;
          ctx.stroke();
        }
        if (kind === 'blade') {
          const handleA = point(-half * (handleLength - .8), -half * .6);
          const handleB = point(-half * (handleLength - .8), half * .6);
          const handleShade = ctx.createLinearGradient(handleA.x, handleA.y, handleB.x, handleB.y);
          handleShade.addColorStop(0, '#4d5459');
          handleShade.addColorStop(.5, '#858b8f');
          handleShade.addColorStop(1, '#555c61');
          ctx.strokeStyle = handleShade;
          ctx.lineCap = 'round';
          ctx.lineWidth = half * 1.2;
          ctx.beginPath();
          const a = point(-half * (handleLength - .8));
          const b = point(-half * .4);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          const guardA = point(0, -half * 3.7);
          const guardB = point(0, half * 3.7);
          const guardShade = ctx.createLinearGradient(guardA.x, guardA.y, guardB.x, guardB.y);
          guardShade.addColorStop(0, '#92999d');
          guardShade.addColorStop(.5, '#d8dddf');
          guardShade.addColorStop(1, '#92999d');
          polygon([point(-half * .35, -half * 3.7), point(half * .35, -half * 3.7), point(half * .35, half * 3.7), point(-half * .35, half * 3.7)], guardShade, '#50565a');
          const pommel = point(-half * handleLength);
          ctx.beginPath();
          ctx.arc(pommel.x, pommel.y, half * .8, 0, Math.PI * 2);
          const pommelShade = ctx.createRadialGradient(pommel.x - half * .3, pommel.y - half * .3, half * .1, pommel.x, pommel.y, half * .8);
          pommelShade.addColorStop(0, '#e1e4e5');
          pommelShade.addColorStop(1, '#8b9296');
          ctx.fillStyle = pommelShade;
          ctx.fill();
          ctx.strokeStyle = '#50565a';
          ctx.stroke();
        }
      }
    }
    if (mask.current && baseReady) {
      const overlay = document.createElement('canvas');
      overlay.width = background.width;
      overlay.height = background.height;
      const overlayContext = overlay.getContext('2d')!;
      overlayContext.drawImage(background, 0, 0);
      overlayContext.globalCompositeOperation = 'destination-in';
      overlayContext.drawImage(mask.current, 0, 0);
      ctx.drawImage(overlay, 0, 0);
    }
    if (axis.length === 1) {
      ctx.beginPath();
      ctx.arc(axis[0].x, axis[0].y, Math.max(4, background.width * .006), 0, Math.PI * 2);
      ctx.fillStyle = '#1c805c';
      ctx.fill();
    }
    if (selection) {
      ctx.strokeStyle = '#1c805c';
      ctx.lineWidth = Math.max(2, background.width * .003);
      ctx.strokeRect(selection.start.x, selection.start.y, selection.end.x - selection.start.x, selection.end.y - selection.start.y);
    }
  }, [axis, dimensions, kind, widthPercent, handleLength, sourceReady, selection, baseReady]);

  const point = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * dimensions.width / rect.width,
      y: (event.clientY - rect.top) * dimensions.height / rect.height,
    };
  };
  const paint = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !mask.current) return;
    const p = point(event);
    const ctx = mask.current.getContext('2d')!;
    ctx.strokeStyle = 'white';
    ctx.lineWidth = Math.max(2, dimensions.width * brushPercent / 100 * 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPaint.current?.x ?? p.x, lastPaint.current?.y ?? p.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastPaint.current = p;
    setAxis((current) => [...current]);
  };

  const selectHand = (start: Point, end: Point) => {
    const image = base.current;
    const layer = mask.current;
    if (!image || !layer) return;
    const left = Math.max(0, Math.floor(Math.min(start.x, end.x)));
    const top = Math.max(0, Math.floor(Math.min(start.y, end.y)));
    const right = Math.min(image.width, Math.ceil(Math.max(start.x, end.x)));
    const bottom = Math.min(image.height, Math.ceil(Math.max(start.y, end.y)));
    if (right - left < 5 || bottom - top < 5) return;
    const sample = document.createElement('canvas');
    sample.width = image.width;
    sample.height = image.height;
    const sampleContext = sample.getContext('2d')!;
    sampleContext.drawImage(image, 0, 0);
    const area = sampleContext.getImageData(left, top, right - left, bottom - top);
    const brightness: number[] = [];
    for (let i = 0; i < area.data.length; i += 4) brightness.push((area.data[i] + area.data[i + 1] + area.data[i + 2]) / 3);
    brightness.sort((a, b) => a - b);
    const background = brightness[Math.floor(brightness.length * .95)];
    for (let i = 0; i < area.data.length; i += 4) {
      const value = (area.data[i] + area.data[i + 1] + area.data[i + 2]) / 3;
      area.data[i] = area.data[i + 1] = area.data[i + 2] = 255;
      area.data[i + 3] = Math.max(0, Math.min(255, Math.round((background - value) * 15)));
    }
    const layerContext = layer.getContext('2d')!;
    layerContext.clearRect(0, 0, image.width, image.height);
    layerContext.putImageData(area, left, top);
    setAxis((current) => [...current]);
  };

  return (
    <Dialog title="소품 축 보정" onClose={onClose} className="prop-axis-dialog">
      <p>결과 이미지에서 소품의 가드 위치와 끝을 찍으세요. 소품이 이미 그려져 있다면, 지운 바탕을 넣은 뒤 새 결과를 등록할 수 있습니다.</p>
      <div className="prop-axis-source-choice">
        <button type="button" disabled={!sourceReady} onClick={() => {
          if (!source.current) return;
          if (blankUrl) setBlankUrl('');
          initializeBaseImage(source.current, true);
          setAlignmentNote('');
          setBaseReady(true);
        }}>현재 결과에 소품 없음</button>
        <span>이 경우 지금 보이는 결과를 바탕으로 씁니다.</span>
      </div>
      <details ref={prepDetails} className="prop-axis-prep">
        <summary>소품이 남아 있다면 지운 바탕 넣기</summary>
        <p>소품만 지운 이미지를 만들어 넣으세요. 원래 결과 크기에 맞추고, 1픽셀 차이는 앱에서 맞춥니다.</p>
        {otherCandidates.length > 0 && <div className="prop-axis-existing-base">
          <label>저장된 결과에서 바탕 선택
            <select value={selectedBaseFileId} onChange={(event) => setSelectedBaseFileId(event.target.value)}>
              <option value="">결과를 선택하세요</option>
              {otherCandidates.map((candidate, index) => <option key={`${candidate.fileId}-${index}`} value={candidate.fileId}>{candidate.label}</option>)}
            </select>
          </label>
          <p>소품이 없는 결과를 고르세요.</p>
          {selectedBaseFileId && <img src={`/api/images/${selectedBaseFileId}`} alt="선택한 바탕 결과 미리보기" />}
          <button type="button" disabled={!selectedBaseFileId} onClick={() => {
            setBaseReady(false);
            setTool('axis');
            setBlankUrl(`/api/images/${selectedBaseFileId}`);
            if (prepDetails.current) prepDetails.current.open = false;
          }}>선택한 결과를 바탕으로 사용</button>
        </div>}
        <a href={`/api/images/${candidateFileId}`} download>현재 결과 이미지 저장</a>
        <div className="prop-axis-prompt"><span>{removePropPrompt}</span><CopyIconButton text={removePropPrompt} label="소품 제거 요청문 복사" /></div>
        <label className="prop-axis-file">소품을 지운 이미지
          <input type="file" accept="image/*" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (blankUrl.startsWith('blob:')) URL.revokeObjectURL(blankUrl);
            setBaseReady(false);
            setTool('axis');
            setBlankUrl(URL.createObjectURL(file));
            if (prepDetails.current) prepDetails.current.open = false;
          }} />
        </label>
      </details>
      {error && <p role="alert" className="guide-flow-error">{error}</p>}
      {alignmentNote && <p className="prop-axis-hint">{alignmentNote}</p>}
      {baseReady && blankUrl && <div className="prop-axis-active-base">
        <img src={blankUrl} alt="적용된 소품 없는 바탕" />
        <span>소품 없는 바탕을 적용했습니다. 아래 그림은 축을 찍기 위한 원래 결과입니다. 두 점을 찍으면 바탕에 보정한 모습이 나옵니다.</span>
      </div>}
      {!!dimensions.width && <>
        <div className="prop-axis-quick-tools"><button type="button" aria-pressed={zoomed} onClick={() => setZoomed((current) => !current)}>{zoomed ? '전체 보기' : '확대해서 찍기'}</button></div>
        <p className="prop-axis-hint">{tool === 'axis' ? axis.length === 0 ? '원래 결과에서 가드 위치를 먼저 찍으세요. 작게 보이면 확대해서 찍기를 누르세요.' : axis.length === 1 ? '원래 결과에서 소품 끝을 찍으세요.' : baseReady ? '축을 다시 잡으려면 이미지에서 새 시작점을 찍으세요.' : '축을 표시했습니다. 소품이 없는 바탕을 선택하면 보정 결과를 볼 수 있습니다.' : tool === 'handBox' ? '밝은 배경에서 손 전체를 둘러싸도록 드래그하세요. 경계가 틀리면 붓으로 다듬으세요.' : '소품보다 앞에 보여야 하는 손가락 경계만 칠하세요.'}</p>
        <div ref={stage} className={`prop-axis-stage ${zoomed || tool !== 'axis' ? 'prop-axis-stage-zoom' : ''}`}><canvas
          ref={canvas}
          className="prop-axis-canvas"
          onPointerDown={(event) => {
            if (tool === 'axis') {
              const p = point(event);
              setAxis((current) => current.length === 1 ? [current[0], p] : [p]);
            } else if (tool === 'handBox') {
              event.currentTarget.setPointerCapture(event.pointerId);
              selectionStart.current = point(event);
              setSelection({ start: selectionStart.current, end: selectionStart.current });
            } else {
              drawing.current = true;
              lastPaint.current = null;
              event.currentTarget.setPointerCapture(event.pointerId);
              paint(event);
            }
          }}
          onPointerMove={(event) => {
            if (tool === 'handBox' && selectionStart.current) setSelection({ start: selectionStart.current, end: point(event) });
            else paint(event);
          }}
          onPointerUp={(event) => {
            if (tool === 'handBox' && selectionStart.current) {
              selectHand(selectionStart.current, point(event));
              selectionStart.current = null;
              setSelection(null);
            }
            drawing.current = false;
            lastPaint.current = null;
          }}
          onPointerCancel={() => { drawing.current = false; lastPaint.current = null; selectionStart.current = null; setSelection(null); }}
        /></div>
        <div className="prop-axis-tools">
          <button type="button" aria-pressed={tool === 'axis'} onClick={() => setTool('axis')}>축 지정</button>
          <button type="button" disabled={!baseReady} aria-pressed={tool === 'handBox'} onClick={() => setTool('handBox')}>손 영역 드래그</button>
          <button type="button" disabled={!baseReady} aria-pressed={tool === 'hand'} onClick={() => setTool('hand')}>손 경계 칠하기</button>
          <button type="button" onClick={() => setAxis([])}>축 다시 지정</button>
          {tool === 'hand' && <button type="button" onClick={() => { mask.current?.getContext('2d')?.clearRect(0, 0, dimensions.width, dimensions.height); setAxis((current) => [...current]); }}>손 표시 지우기</button>}
          <label>형태 <select value={kind} onChange={(event) => setKind(event.target.value as 'blade' | 'shaft')}><option value="blade">날·가드</option><option value="shaft">곧은 막대</option></select></label>
          <label>굵기 <input type="range" min=".5" max="6" step=".25" value={widthPercent} onChange={(event) => setWidthPercent(Number(event.target.value))} /></label>
          {kind === 'blade' && <label>손잡이 길이 <input type="range" min="3" max="12" step=".5" value={handleLength} onChange={(event) => setHandleLength(Number(event.target.value))} /><output>{handleLength.toFixed(1)}</output></label>}
          {tool === 'hand' && <label>붓 크기 <input type="range" min=".25" max="2" step=".25" value={brushPercent} onChange={(event) => setBrushPercent(Number(event.target.value))} /></label>}
        </div>
        <div className="prop-axis-actions"><button type="button" disabled={busy || axis.length !== 2 || !baseReady || !!error} onClick={() => canvas.current?.toBlob((blob) => blob && onUse(new File([blob], 'pose-axis-corrected.png', { type: 'image/png' })), 'image/png')}>보정 이미지를 새 결과로 등록</button></div>
      </>}
    </Dialog>
  );
}
