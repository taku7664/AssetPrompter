import { useState } from 'react';
import { guideTagApplication, guideTagPrompt, readGuideTagResponse } from '../core/guide-tags.ts';
import { supplementLabel, type WeightedGuide } from '../core/weighted-guide.ts';
import { CopyIconButton } from './shared/CopyIconButton.tsx';

/**
 * 레퍼런스에서 태그를 읽어 달라는 외부 판독 요청문을 주고, 받은 응답을 가이드의 두 칸에 나눠 넣습니다.
 * 앱은 이미지를 판독하지 않습니다. 응답은 사람이 레퍼런스와 대조했다고 확인한 뒤에만 넣습니다.
 */
export function GuideTagExtraction({
  guide,
  onApply,
}: {
  guide: WeightedGuide;
  onApply: (text: string, supplement: string) => void;
}) {
  const [open, setOpen] = useState(!guide.text.trim());
  const [chosen, setChosen] = useState(0);
  const [ignore, setIgnore] = useState('');
  const [raw, setRaw] = useState('');
  const [includeUncertain, setIncludeUncertain] = useState(true);
  const [reviewed, setReviewed] = useState(false);
  const index = Math.min(chosen, guide.references.length - 1);
  const reference = guide.references[index];
  const label = supplementLabel(guide.kind);
  const prompt = reference ? guideTagPrompt(guide, index, { ignore }) : '';
  const reading = raw.trim() ? readGuideTagResponse(raw, guide.kind) : null;
  const applied = reading ? guideTagApplication(reading, guide.kind, { includeUncertain }) : null;
  const leftOut = reading
    ? [
        ...(guide.kind === 'style' ? reading.notes : []),
        ...reading.unknowns,
        ...reading.unprocessed,
      ]
    : [];
  const apply = () => {
    if (!applied?.text) return;
    const replaces =
      (guide.text.trim() && guide.text.trim() !== applied.text) ||
      (applied.supplement &&
        guide.supplement.trim() &&
        guide.supplement.trim() !== applied.supplement);
    if (
      replaces &&
      !confirm(
        `이미 적은 태그나 ‘${label}’을 판독 응답으로 바꿀까요? 되돌리기로 돌아올 수 있습니다.`,
      )
    )
      return;
    onApply(applied.text, applied.supplement);
    setRaw('');
    setReviewed(false);
    setOpen(false);
  };
  return (
    <details
      className="guide-tag-extraction"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>레퍼런스에서 태그 판독 받기</summary>
      {!reference ? (
        <p>1단계에서 레퍼런스 이미지를 먼저 추가하세요.</p>
      ) : (
        <>
          <p>
            아래 요청문과 레퍼런스 이미지를 이미지를 읽을 수 있는 외부 서비스에 함께 넣으세요. 앱은
            이미지를 판독하지 않습니다.
          </p>
          <div className="guide-tag-extraction-source">
            <a href={`/api/images/${reference.fileId}`} target="_blank" rel="noreferrer">
              <img src={`/api/images/${reference.fileId}`} alt={`판독할 레퍼런스 ${index + 1}`} />
            </a>
            <div>
              {guide.references.length > 1 && (
                <label>
                  판독할 레퍼런스
                  <select value={index} onChange={(e) => setChosen(Number(e.target.value))}>
                    {guide.references.map((item, order) => (
                      <option key={item.id} value={order}>
                        이미지 {order + 1}
                        {item.region.trim() ? ` · ${item.region.trim()}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                읽지 않을 특징 <span className="guide-optional">선택</span>
                <input
                  value={ignore}
                  placeholder="예: 인물의 얼굴, 의상, 배경"
                  onChange={(e) => setIgnore(e.target.value)}
                />
              </label>
              <p className="guide-syntax-hint">
                가져올 특징에는 1단계에서 적은 ‘참고할 부분’이 들어갑니다. 이미지를 눌러 원본을 연
                뒤 저장해 요청문과 함께 넣으세요.
              </p>
            </div>
          </div>
          <div className="guide-prompt-box">
            <CopyIconButton text={prompt} label="태그 판독 요청문 복사" />
            <pre aria-label="태그 판독 요청문">{prompt}</pre>
          </div>
          <label>
            판독 응답 붙여넣기
            <textarea
              rows={5}
              spellCheck={false}
              value={raw}
              placeholder="외부 서비스가 돌려준 응답을 그대로 붙여넣으세요. [그룹] 제목 줄은 앱이 걸러 냅니다."
              onChange={(e) => {
                setRaw(e.target.value);
                setReviewed(false);
              }}
            />
          </label>
          {reading && applied && (
            <div className="guide-tag-extraction-review" aria-label="판독 응답 검토">
              <dl>
                <dt>가이드 원문에 넣을 태그</dt>
                <dd>{applied.text || '응답에서 이 가이드에 넣을 태그를 찾지 못했습니다.'}</dd>
                <dt>‘{label}’에 넣을 문장</dt>
                <dd>
                  {applied.supplement
                    ? applied.supplement.split('\n').map((line, order) => <p key={order}>{line}</p>)
                    : '응답에 넣을 문장이 없습니다. 이 칸은 바꾸지 않습니다.'}
                </dd>
                {leftOut.length > 0 && (
                  <>
                    <dt>넣지 않는 줄</dt>
                    <dd>
                      {leftOut.map((line, order) => (
                        <p key={order}>{line}</p>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
              {reading.uncertain.length > 0 && (
                <label className="guide-tag-extraction-check">
                  <input
                    type="checkbox"
                    checked={includeUncertain}
                    onChange={(e) => {
                      setIncludeUncertain(e.target.checked);
                      setReviewed(false);
                    }}
                  />
                  판독 쪽이 표기를 확신하지 못한 표현도 넣기: {reading.uncertain.join(', ')}
                </label>
              )}
              <label className="guide-tag-extraction-check">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />
                위 태그와 문장을 레퍼런스 이미지와 대조했습니다. 판독 모델이 읽은 값이며 앱이 확인한
                사실이 아닙니다.
              </label>
              <button type="button" disabled={!applied.text || !reviewed} onClick={apply}>
                가이드에 넣기
              </button>
            </div>
          )}
        </>
      )}
    </details>
  );
}
