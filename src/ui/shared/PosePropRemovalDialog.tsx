import { CopyIconButton } from './CopyIconButton.tsx';
import { Dialog } from './Dialog.tsx';
import { removePropPrompt } from './pose-prop-prompt.ts';

/** 현재 결과에서 소품만 지우는 선택형 편집 절차를 보여 줍니다. */
export function PosePropRemovalDialog({
  candidateFileId,
  onClose,
}: {
  candidateFileId: string;
  onClose: () => void;
}) {
  const imageUrl = `/api/images/${candidateFileId}`;
  return (
    <Dialog title="소품만 지우기" onClose={onClose} className="guide-body-correction-dialog">
      <p>손목과 쥔 손의 자세는 유지하고 소품만 지울 때 사용하세요.</p>
      <ol className="guide-body-correction-steps">
        <li>
          <a href={imageUrl} download={`pose-result-${candidateFileId}`}>
            선택한 결과 이미지 저장
          </a>
          <img src={imageUrl} alt="소품을 지울 현재 결과" />
        </li>
        <li>이미지 도구에 저장한 결과 한 장을 첨부하고 아래 요청문을 복사해 넣으세요.</li>
      </ol>
      <div className="guide-prompt-box">
        <CopyIconButton text={removePropPrompt} label="소품 제거 요청문 복사" />
        <pre>{removePropPrompt}</pre>
      </div>
      <p>새 이미지가 나오면 이 창을 닫고 「결과 이미지」에 추가해 원본의 손목·구획선과 비교하세요.</p>
    </Dialog>
  );
}
