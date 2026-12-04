import { useEffect, useState } from 'react';
import type { CharacterRun } from '../core/character-runs.ts';
import { CHARACTER_VIEWS, SHORT_VIEW_LABELS } from '../core/character-production.ts';
import type { CharacterViewCrop } from '../core/character-view-crops.ts';
import { request } from './api.ts';
import { ImageRegionPicker } from './shared/ImageRegionPicker.tsx';

type View = (typeof CHARACTER_VIEWS)[number];
type CropState = { views: string[]; fileIds: string[]; crops: CharacterViewCrop[] };

/** 4면도 결과를 시점별 파일로 나눕니다. 결과 이미지의 픽셀을 그대로 자르며 검수·채택과는 별개입니다. */
export function CharacterViewCrops({
  run,
  onBusy,
}: {
  run: CharacterRun;
  onBusy: (busy: boolean) => void;
}) {
  const [state, setState] = useState<CropState | null>(null);
  const [source, setSource] = useState('');
  const [picking, setPicking] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    request<CropState>(`/character-runs/${run.id}/view-crops`)
      .then((value) => {
        if (!alive) return;
        setState(value);
        setSource(value.fileIds[0] ?? '');
      })
      .catch((e) => {
        if (alive) setError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [run.id]);
  const send = async (body: object) => {
    setBusy(true);
    onBusy(true);
    setError('');
    try {
      setState(
        await request<CropState>(`/character-runs/${run.id}/view-crops`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      );
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  const views = (state?.views ?? []).filter((v): v is View =>
    (CHARACTER_VIEWS as readonly string[]).includes(v),
  );
  const legacy = !!state && views.length !== state.views.length;
  return (
    <details className="view-crops">
      <summary>시점별로 잘라 저장 (3D 도구용)</summary>
      <p>
        4면도 결과를 정면·좌측면·후면·우측면 파일로 나눕니다. 결과 이미지의 픽셀을 그대로 자르며
        다시 그리거나 보정하지 않습니다.
      </p>
      {error && <p role="alert">{error}</p>}
      {legacy && (
        <p role="status">
          이 제출은 이전 구성(측면 1개 + 사선)으로 만들어 시점별로 자를 수 없습니다.
        </p>
      )}
      {state && !legacy && (
        <fieldset disabled={busy || !source}>
          {state.fileIds.length > 1 && (
            <label>
              자를 결과 이미지
              <select
                aria-label="자를 결과 이미지"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                {state.fileIds.map((id, index) => (
                  <option key={id} value={id}>
                    결과 {index + 1}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" onClick={() => send({ sourceFileId: source })}>
            인물별로 같은 크기로 자르기
          </button>
          <p className="muted">
            인물 사이의 빈 구간을 찾아 자르고, 네 조각을 같은 크기의 정사각형으로 맞춥니다. 모자란
            부분은 배경색 여백으로 채웁니다. 인물끼리 붙어 있으면 아래에서 영역을 직접 고르세요.
          </p>
          <ul className="view-crop-list">
            {views.map((view) => {
              const crop = state.crops.find((c) => c.view === view);
              return (
                <li key={view}>
                  <strong>{SHORT_VIEW_LABELS[view]}</strong>
                  {crop ? (
                    <a href={`/api/images/${crop.fileId}`} target="_blank" rel="noreferrer">
                      <img
                        src={`/api/images/${crop.fileId}`}
                        alt={`${SHORT_VIEW_LABELS[view]} 조각`}
                      />
                    </a>
                  ) : (
                    <span className="view-crop-empty">아직 자르지 않음</span>
                  )}
                  {crop && (
                    <small>
                      {crop.area.width} × {crop.area.height}px
                    </small>
                  )}
                  <button type="button" onClick={() => setPicking(view)}>
                    {crop ? '영역 다시 고르기' : '영역 직접 고르기'}
                  </button>
                  {crop && (
                    <a
                      href={`/api/images/${crop.fileId}`}
                      download={`${SHORT_VIEW_LABELS[view]}.png`}
                    >
                      파일 저장
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
      {picking && source && (
        <ImageRegionPicker
          src={`/api/images/${source}`}
          busy={busy}
          error={error}
          title={`${SHORT_VIEW_LABELS[picking]} 영역 선택`}
          useLabel="선택 영역으로 자르기"
          onClose={() => setPicking(null)}
          onUse={async (area) => {
            if (await send({ sourceFileId: source, view: picking, area })) setPicking(null);
          }}
        />
      )}
    </details>
  );
}
