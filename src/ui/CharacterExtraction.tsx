import { useState } from 'react';
import { Dialog } from './shared/Dialog.tsx';
import type { CharacterDocument, CharacterField } from '../core/character.ts';
import {
  characterExtractionPrompt,
  missingBodyExtractionAspects,
  parseCharacterExtraction,
} from '../core/character-extraction.ts';

export function CharacterExtraction({
  document,
  onApply,
  onClose,
}: {
  document: CharacterDocument;
  onApply: (fields: CharacterField[], request: string, raw: string) => void;
  onClose: () => void;
}) {
  const request = characterExtractionPrompt(document);
  const storageKey = `assetprompter:extraction:${document.id}`;
  const [storageError, setStorageError] = useState('');
  const [raw, setRaw] = useState(() => {
    try {
      return localStorage.getItem(storageKey) ?? '';
    } catch {
      return '';
    }
  });
  const [fields, setFields] = useState<CharacterField[]>([]);
  const [checked, setChecked] = useState(false);
  const [message, setMessage] = useState('');
  const missingAspects = missingBodyExtractionAspects(fields);
  return (
    <Dialog title="캐릭터 기준 정보 추출·검토" onClose={onClose}>
      <div className="flow-extraction">
        <div className="flow-extraction-intro">
          <p>요청문과 이미지를 판독 서비스에 직접 넣고, 받은 JSON을 이곳에 붙여넣으세요. 기존 조건은 그대로 둡니다.</p>
          <p className="flow-extraction-tip">등신, 보이는 외곽 비율, 측면 굴곡 세 묶음만 확인합니다. 고유 표식은 필요할 때 한 항목에 묶고, 안 보이는 부위는 미확정으로 남깁니다.</p>
          <div className="flow-extraction-steps" aria-label="추출 진행 순서">
            <span><b>1</b> 요청문 복사</span>
            <span><b>2</b> 원본 첨부</span>
            <span><b>3</b> 응답 검토</span>
          </div>
        </div>
      <h3>1. 요청문을 복사하세요</h3>
      <button
        onClick={() => {
          void navigator.clipboard
            .writeText(request)
            .then(() => setMessage('추출 요청문을 복사했습니다.'))
            .catch(() => setMessage('복사하지 못했습니다. 요청문을 직접 복사하세요.'));
        }}
      >
        추출 요청문 복사
      </button>
      <details className="flow-extraction-prompt">
        <summary>요청문 내용 보기</summary>
        <textarea aria-label="기준 정보 추출 요청문" value={request} readOnly rows={10} />
      </details>
      <h3>2. 원본을 직접 첨부하세요</h3>
      <p className="flow-extraction-tip">예시로 <a href="https://chatgpt.com/" target="_blank" rel="noreferrer">ChatGPT 열기 ↗</a>를 사용할 수 있습니다. 다른 이미지 판독 서비스도 괜찮습니다. 요청문 복사와 아래 이미지 저장은 외부 서비스에 자동으로 전송하지 않습니다.</p>
      <ol className="flow-extraction-images">
        {document.images.map((image, index) => (
          <li key={image.id}>
            <span>이미지 {index + 1}{image.role ? ` · ${image.role}` : ''}</span>
            <div>
              <a href={`/api/images/${image.fileId}`} download={`원본-${index + 1}.${image.fileId.split('.').pop() ?? 'png'}`}>이미지 저장</a>
              <a href={`/api/images/${image.fileId}`} target="_blank" rel="noreferrer">원본 보기 ↗</a>
            </div>
          </li>
        ))}
      </ol>
      <h3>3. 받은 JSON을 검토하세요</h3>
      <label>
        추출 응답 원문
        <textarea
          aria-label="캐릭터 추출 응답 원문"
          rows={12}
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            try {
              localStorage.setItem(storageKey, e.target.value);
              setStorageError('');
            } catch {
              setStorageError(
                '브라우저에 응답을 보관하지 못했습니다. 창을 닫기 전에 원문을 복사하세요.',
              );
            }
            setMessage('');
            setFields([]);
            setChecked(false);
          }}
        />
      </label>
      <p role="status">
        {storageError ||
          '응답 원문은 이 브라우저에 자동 보관됩니다. 같은 작업에서 다시 열면 복원합니다.'}
      </p>
      <button
        onClick={() => {
          try {
            setFields(parseCharacterExtraction(raw, document));
            setMessage('응답을 읽었습니다. 아래 조건을 원본과 대조하세요.');
          } catch (error) {
            setFields([]);
            setMessage((error as Error).message);
          }
        }}
      >
        응답 검토
      </button>
      {fields.map((field) => (
        <article key={field.id}>
          <strong>
            {field.section} · {field.label}
          </strong>
          <p>
            {field.scope} · {JSON.stringify(field.original)}
          </p>
          <p>근거: {field.evidence.map((e) => e.region).join(', ')}</p>
          {field.measurementRule && (
            <p>
              수치 검수: 허용 오차 {field.measurementRule.tolerance}, 패널 간 편차{' '}
              {field.measurementRule.maxPanelSpread}. 판독 응답에 없는 값은 앱이 채운 것입니다. 추가한 뒤
              항목의 ‘수치 측정·허용 오차’에서 고칠 수 있습니다.
            </p>
          )}
        </article>
      ))}
      {fields.length > 0 && missingAspects.length > 0 && (
        <p role="alert">체형 항목이 빠졌습니다: {missingAspects.join(', ')}. 판독 응답에 각 항목을 추가하고 다시 검토하세요. 보이지 않으면 unknown과 이유를 적으세요.</p>
      )}
      <label className="check-label extraction-confirm">
        <input
          type="checkbox"
          checked={checked}
          disabled={!fields.length || missingAspects.length > 0}
          onChange={(e) => setChecked(e.target.checked)}
        />
        <span>등신·외곽 비율·측면 굴곡을 원본과 대조했고, 보이지 않는 부위를 관찰 사실로 적지 않았습니다</span>
      </label>
      <button disabled={!checked || !fields.length || missingAspects.length > 0} onClick={() => onApply(fields, request, raw)}>
        검토한 조건 추가
      </button>
      <p role="status">{message}</p>
      </div>
    </Dialog>
  );
}
