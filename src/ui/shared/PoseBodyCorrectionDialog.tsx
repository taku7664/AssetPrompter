import { CopyIconButton } from './CopyIconButton.tsx';
import { Dialog } from './Dialog.tsx';

export const poseBodyCorrectionPrompt = '첨부한 포즈·구도 기준 이미지 한 장을 부분 편집하세요. 바꿀 곳은 어깨 아래부터 골반까지의 몸통 표면뿐입니다. 가슴의 독립된 돌출과 과장된 허리·골반 굴곡을 줄여 매끈하고 중립적인 하나의 몸통으로 만드세요. 기존 몸통의 회전과 표면에 그려진 얇은 방향·구획선은 그대로 읽혀야 합니다. 몸통을 정면 직사각형으로 바꾸지 마세요. 머리·팔·손목·손가락·두 다리·발·화면 구도는 원본 이미지 그대로 두세요. 소품이 남아 있다면 손과의 접촉·부품·축을 유지하고, 없다면 새로 추가하지 마세요. 다른 부위의 얇은 구획선도 지우거나 둥근 관절 부품으로 바꾸지 마세요. 배경과 그림체를 유지하고 결과 한 장만 출력하세요.';

/** 결과에 원본 체형이 남았을 때 쓰는 선택형 2차 편집 절차를 보여 줍니다. */
export function PoseBodyCorrectionDialog({
  candidateFileId,
  onClose,
}: {
  candidateFileId: string;
  onClose: () => void;
}) {
  const imageUrl = `/api/images/${candidateFileId}`;
  return (
    <Dialog title="체형만 보정" onClose={onClose} className="guide-body-correction-dialog">
      <p>결과에 원본 체형이 남았을 때만 사용하세요. 자세와 소품은 그대로 두고 몸통 부피만 다시 고칩니다.</p>
      <ol className="guide-body-correction-steps">
        <li>
          <a href={imageUrl} download={`pose-result-${candidateFileId}`}>
            선택한 결과 이미지 저장
          </a>
          <img src={imageUrl} alt="체형을 고칠 현재 결과" />
        </li>
        <li>이미지 도구에 저장한 결과 한 장을 첨부하고 아래 요청문을 복사해 넣으세요.</li>
      </ol>
      <div className="guide-prompt-box">
        <CopyIconButton text={poseBodyCorrectionPrompt} label="체형 보정 요청문 복사" />
        <pre>{poseBodyCorrectionPrompt}</pre>
      </div>
      <p>새 이미지가 나오면 이 창을 닫고 「결과 이미지 추가」로 등록해 원본과 다시 비교하세요.</p>
    </Dialog>
  );
}
