import { useEffect, useState } from 'react';
import type { CharacterRun } from '../core/character-runs.ts';
import type { CharacterProduction } from '../core/character-production.ts';
import { assemblyLayout } from '../core/character-assembly.ts';
import { request } from './api.ts';

export function CharacterAssembly({
  run,
  onBusy,
}: {
  run: CharacterRun;
  onBusy: (busy: boolean) => void;
}) {
  const [draft, setDraft] = useState<CharacterProduction | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const files = run.outcome?.status === 'images' ? run.outcome.fileIds : [];
  const [selected, setSelected] = useState(files[0] ?? '');
  const [preview, setPreview] = useState('');
  useEffect(() => {
    let alive = true;
    request<{ draft: CharacterProduction }>(
      `/characters/${run.characterId}?revision=${run.revision}`,
    )
      .then((saved) => {
        if (alive) setDraft(saved.draft);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [run.characterId, run.revision]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const guide = draft?.character.images.find((i) => i.id === draft.guide.imageId);
  return (
    <details>
      <summary>가이드와 결과 조립</summary>
      <p>
        제출 당시 선택한 가이드를 결과 오른쪽에 원본 크기로 놓습니다. 시점별 재작도·자동 정렬·신체
        보정은 하지 않습니다. 원본 파일과 검수 판정은 유지합니다.
      </p>
      {!draft?.guide.assembleWithResult && (
        <p>
          이 제출 버전에는 결과 조립을 선택하지 않았습니다. 작업 설정에서 가이드와 결과 조립을
          선택하고 저장하세요.
        </p>
      )}
      <fieldset disabled={busy || !guide || !draft?.guide.assembleWithResult}>
        <label>
          조립할 결과
          <select
            aria-label="조립할 결과"
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setPreview('');
            }}
          >
            {files.map((f, i) => (
              <option key={`${f}-${i}`} value={f}>
                후보 {i + 1}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={async () => {
            if (!guide || !selected) return;
            setBusy(true);
            onBusy(true);
            setError('');
            setPreview('');
            try {
              const load = async (fileId: string) => {
                const image = new Image();
                image.src = `/api/images/${fileId}`;
                await image.decode();
                return image;
              };
              const [result, guideImage] = await Promise.all([load(selected), load(guide.fileId)]);
              const layout = assemblyLayout(
                { width: result.naturalWidth, height: result.naturalHeight },
                { width: guideImage.naturalWidth, height: guideImage.naturalHeight },
              );
              const canvas = document.createElement('canvas');
              canvas.width = layout.width;
              canvas.height = layout.height;
              const context = canvas.getContext('2d');
              if (!context) throw new Error('조립 이미지를 만들지 못했습니다.');
              context.fillStyle = '#fff';
              context.fillRect(0, 0, layout.width, layout.height);
              context.drawImage(result, 0, 0);
              context.drawImage(guideImage, layout.guideX, 0);
              const blob = await new Promise<Blob>((resolve, reject) =>
                canvas.toBlob(
                  (b) => (b ? resolve(b) : reject(new Error('PNG 저장에 실패했습니다.'))),
                  'image/png',
                ),
              );
              setPreview(URL.createObjectURL(blob));
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              onBusy(false);
            }
          }}
        >
          조립 미리보기 만들기
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {preview && (
        <>
          <img style={{ maxWidth: '100%' }} src={preview} alt="결과와 가이드 조립 미리보기" />
          <a href={preview} download={`character-${run.id}-assembled.png`}>
            조립 PNG 내려받기
          </a>
          <p>
            생성 결과와 가이드를 배치한 내보내기 파일입니다. 기준 채택이나 검수 통과를 뜻하지
            않습니다.
          </p>
        </>
      )}
    </details>
  );
}
