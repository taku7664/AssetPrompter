import { useState } from 'react';
import { drawCharacterGuide, type GuideDrawing } from '../core/character-guide.ts';
import type { CharacterProduction } from '../core/character-production.ts';
import { api } from './api.ts';

export function CharacterGuide({
  draft,
  change,
  onBusy,
}: {
  draft: CharacterProduction;
  change: (edit: (next: CharacterProduction) => void) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const spec = draft.guide.drawing ?? { scaleFieldId: null, rows: [] };
  const result = drawCharacterGuide(draft.character, spec);
  const fields = draft.character.fields.filter(
    (f) => f.included && draft.character.sections.includes(f.section),
  );
  function edit(fn: (next: GuideDrawing) => void) {
    change((n) => {
      n.guide.drawing ??= { scaleFieldId: null, rows: [] };
      fn(n.guide.drawing);
    });
    setMessage('');
  }
  function choices() {
    return (
      <>
        <option value="">선택 안 함</option>
        {fields.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label} · {f.scope}
            {f.unit ? ` · ${f.unit}` : ''}
          </option>
        ))}
      </>
    );
  }
  async function register() {
    if (!result.ok) return;
    setBusy(true);
    onBusy(true);
    setMessage('');
    const url = URL.createObjectURL(new Blob([result.svg], { type: 'image/svg+xml' }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('가이드 이미지를 그리지 못했습니다.');
      context.drawImage(image, 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('가이드 파일을 만들지 못했습니다.'))),
          'image/png',
        ),
      );
      const uploaded = await api.upload(
        new File([blob], 'character-guide.png', { type: 'image/png' }),
      );
      change((n) => {
        const previous = n.character.images.find(
          (i) => i.id === n.guide.imageId && i.fileId === n.guide.generated?.fileId,
        );
        if (previous?.fileId === uploaded.fileId) {
          n.guide.generated = { fileId: uploaded.fileId, signature: result.signature };
          return;
        }
        if (previous) n.character.images = n.character.images.filter((i) => i.id !== previous.id);
        n.character.images.push({
          id: uploaded.id,
          fileId: uploaded.fileId,
          role: '선택한 수치로 작도한 체형 좌표 가이드',
          ignore: '얼굴·헤어·복장·신체 외곽선은 이 자료가 지정하지 않음',
        });
        n.guide.imageId = uploaded.id;
        n.guide.generated = { fileId: uploaded.fileId, signature: result.signature };
      });
      setMessage('가이드를 등록했습니다. 첨부·결과 조립 여부를 각각 선택하고 작업을 저장하세요.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <div className="character-guide-editor">
      <p>
        수치 항목을 선택해 좌표선을 그립니다. 신체 외곽선은 만들지 않습니다. 세로 위치는 두개골 윗점
        0~발바닥 1, 너비·깊이는 두개골 너비 1 기준입니다.
      </p>
      <label>
        두개골 너비 ÷ 전신 높이 항목
        <select
          aria-label="가이드 축 비율 항목"
          value={spec.scaleFieldId ?? ''}
          onChange={(e) =>
            edit((n) => {
              n.scaleFieldId = e.target.value || null;
            })
          }
        >
          {choices()}
        </select>
      </label>
      <p>
        가로·세로 축을 같은 배율로 그리기 위한 값입니다. 확인한 값이 없으면 임의의 표준 비율을 넣지
        마세요.
      </p>
      {spec.rows.map((row, i) => (
        <fieldset key={row.id}>
          <legend>가이드 기준점 {i + 1}</legend>
          <label>
            표시 이름
            <input
              aria-label={`가이드 ${i + 1} 이름`}
              value={row.label}
              onChange={(e) =>
                edit((n) => {
                  n.rows[i].label = e.target.value;
                })
              }
            />
          </label>
          <label>
            적용 시점
            <select
              aria-label={`가이드 ${i + 1} 시점`}
              value={row.view}
              onChange={(e) =>
                edit((n) => {
                  n.rows[i].view = e.target.value as 'front' | 'side';
                })
              }
            >
              <option value="front">정면</option>
              <option value="side">측면</option>
            </select>
          </label>
          <label>
            세로 위치 항목
            <select
              aria-label={`가이드 ${i + 1} 세로 위치`}
              value={row.heightFieldId}
              onChange={(e) =>
                edit((n) => {
                  n.rows[i].heightFieldId = e.target.value;
                })
              }
            >
              {choices()}
            </select>
          </label>
          <label>
            전체 너비·깊이 항목 · 선택 사항
            <select
              aria-label={`가이드 ${i + 1} 너비`}
              value={row.widthFieldId ?? ''}
              onChange={(e) =>
                edit((n) => {
                  n.rows[i].widthFieldId = e.target.value || null;
                })
              }
            >
              {choices()}
            </select>
          </label>
          <button
            onClick={() =>
              edit((n) => {
                n.rows.splice(i, 1);
              })
            }
          >
            기준점 {i + 1} 삭제
          </button>
        </fieldset>
      ))}
      <button
        disabled={spec.rows.length >= 40}
        onClick={() =>
          edit((n) => {
            n.rows.push({
              id: crypto.randomUUID(),
              label: '새 기준점',
              view: 'front',
              heightFieldId: '',
              widthFieldId: null,
            });
          })
        }
      >
        가이드 기준점 추가
      </button>
      {result.errors.length > 0 && (
        <ul>
          {result.errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
      {result.ok && (
        <img
          className="guide-preview"
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`}
          alt="선택한 수치로 작도한 가이드 미리보기"
        />
      )}
      <button disabled={busy || !result.ok} onClick={() => void register()}>
        가이드 이미지로 등록
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
