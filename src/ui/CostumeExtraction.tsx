import { useState } from 'react';
import type { Costume } from '../core/costume.ts';
import {
  applyCostumeExtraction,
  costumeExtractionPrompt,
  hiddenReason,
  parseCostumeExtraction,
  type CostumeReading,
} from '../core/costume-extraction.ts';
import { CopyIconButton } from './shared/CopyIconButton.tsx';

/**
 * 원본에서 구성품·좌우·보이지 않는 부분을 읽어 달라는 외부 판독 요청문을 주고, 받은 응답을 의상에 더합니다.
 * 앱은 이미지를 판독하지 않습니다. 응답은 사람이 원본과 대조했다고 확인한 뒤에만 넣습니다.
 */
export function CostumeExtraction({
  draft,
  onApply,
}: {
  draft: Costume;
  onApply: (next: Costume, message: string) => void;
}) {
  const [open, setOpen] = useState(!draft.components.length);
  const [raw, setRaw] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [skippedHidden, setSkippedHidden] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const prompt = costumeExtractionPrompt(draft);
  let readings: CostumeReading[] = [];
  let error = '';
  if (raw.trim())
    try {
      readings = parseCostumeExtraction(raw, draft);
    } catch (problem) {
      error = (problem as Error).message;
    }
  const applied = readings.length
    ? applyCostumeExtraction(draft, readings, { skip: skipped, skipHidden: skippedHidden })
    : null;
  const review = applied?.review;
  // 넣지 않기로 한 구성품의 줄은 보이지 않습니다. 이미 같은 미확정이 있는 줄도 고를 수 있게 응답에서 직접 뽑습니다.
  const hiddenLines = readings
    .filter((reading) => !skipped.includes(reading.name))
    .flatMap((reading) => reading.hidden.map((line) => `${reading.name}: ${hiddenReason(line)}`));
  return (
    <details
      className="costume-extraction"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>원본에서 구성품 판독 받기</summary>
      {!draft.references.length ? (
        <p>앞 단계에서 원본 이미지를 먼저 등록하세요.</p>
      ) : (
        <>
          <p>
            아래 요청문과 원본 이미지를 이미지를 읽을 수 있는 외부 서비스에 함께 넣으세요. 구성품
            목록, 한쪽에만 있는 것의 좌우, 원본에서 보이지 않는 부분을 받아 옵니다. 앱은 이미지를
            판독하지 않습니다.
          </p>
          <div className="costume-extraction-sources">
            {draft.references.map((reference, index) => (
              <a
                key={reference.id}
                href={`/api/images/${reference.fileId}`}
                target="_blank"
                rel="noreferrer"
              >
                <img src={`/api/images/${reference.fileId}`} alt={`판독할 원본 ${index + 1}`} />
                <span>이미지 {index + 1}</span>
              </a>
            ))}
          </div>
          <div className="guide-prompt-box">
            <CopyIconButton text={prompt} label="의상 판독 요청문 복사" />
            <pre aria-label="의상 판독 요청문">{prompt}</pre>
          </div>
          <label>
            판독 응답 붙여넣기
            <textarea
              rows={5}
              spellCheck={false}
              value={raw}
              placeholder="외부 서비스가 돌려준 JSON 응답을 그대로 붙여넣으세요."
              onChange={(event) => {
                setRaw(event.target.value);
                setSkipped([]);
                setSkippedHidden([]);
                setReviewed(false);
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          {readings.length > 0 && review && (
            <div className="costume-extraction-review" aria-label="판독 응답 검토">
              <h3>넣을 구성품</h3>
              {readings.map((reading) => {
                const off = skipped.includes(reading.name);
                const known = review.components.find((item) => item.name === reading.name);
                return (
                  <label className="check-label" key={reading.name}>
                    <input
                      type="checkbox"
                      checked={!off}
                      onChange={(event) => {
                        setSkipped((old) =>
                          event.target.checked
                            ? old.filter((name) => name !== reading.name)
                            : [...old, reading.name],
                        );
                        setReviewed(false);
                      }}
                    />
                    {reading.name}
                    <small>
                      {off ? '넣지 않음' : known?.added ? '새로 추가' : '이미 있는 구성품'} ·{' '}
                      {reading.region}
                    </small>
                  </label>
                );
              })}
              <dl>
                <dt>한쪽에만 있는 것</dt>
                <dd>
                  {review.sides.length
                    ? review.sides.map((item) => (
                        <p key={item.name}>
                          {item.name}: {item.label} · 근거 {item.region}
                        </p>
                      ))
                    : '없습니다.'}
                </dd>
                <dt>뒷면이 보이지 않는 구성품</dt>
                <dd>
                  {review.backs.length
                    ? `${review.backs.join(', ')} · 뒷면은 그리지 않고 미확정 부위로 남깁니다.`
                    : '없습니다.'}
                </dd>
                <dt>앞에서도 보이지 않는 부분</dt>
                <dd>
                  {hiddenLines.length
                    ? hiddenLines.map((line) => (
                        <label className="check-label" key={line}>
                          <input
                            type="checkbox"
                            checked={!skippedHidden.includes(line)}
                            onChange={(event) => {
                              setSkippedHidden((old) =>
                                event.target.checked
                                  ? old.filter((item) => item !== line)
                                  : [...old, line],
                              );
                              setReviewed(false);
                            }}
                          />
                          {line}
                        </label>
                      ))
                    : '없습니다.'}
                  {hiddenLines.length > 0 && (
                    <p>
                      고른 줄은 이미지 생성 요청문에 그대로 실리고, 생성기가 보이지 않는 범위만
                      자연스럽게 보완합니다. 보완한 모습은 원본에서 확인한 사실이 아닙니다. 쓰지
                      않을 물건의 이름이 든 줄이나 사소한 가림은 빼세요.
                    </p>
                  )}
                </dd>
                {review.kept.length > 0 && (
                  <>
                    <dt>바꾸지 않는 것</dt>
                    <dd>
                      {review.kept.map((line, index) => (
                        <p key={index}>{line}</p>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(event) => setReviewed(event.target.checked)}
                />
                위 내용을 원본 이미지와 대조했습니다. 판독 모델이 읽은 값이며 앱이 확인한 사실이
                아닙니다.
              </label>
              <button
                type="button"
                disabled={!reviewed || !review.components.length}
                onClick={() => {
                  if (!applied) return;
                  onApply(
                    applied.draft,
                    `판독 응답에서 구성품 ${review.components.length}개, 좌우 조건 ${review.sides.length}개, 미확정 부위 ${review.backs.length + review.hidden.length}개를 넣었습니다. 아래 목록과 보완 조건 단계에서 고칠 수 있습니다.`,
                  );
                  setRaw('');
                  setSkipped([]);
                  setSkippedHidden([]);
                  setReviewed(false);
                  setOpen(false);
                }}
              >
                의상에 넣기
              </button>
            </div>
          )}
        </>
      )}
    </details>
  );
}
