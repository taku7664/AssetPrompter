import { ArrowLeft, ArrowRight } from 'lucide-react';

/** 단계형 화면 맨 아래의 이동 버튼입니다. 이전은 왼쪽, 다음은 오른쪽에 같은 모양으로 둡니다. */
export function StepActions({
  onBack,
  next,
}: {
  onBack?: () => void;
  next?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  return (
    <div className="step-actions">
      {onBack && (
        <button type="button" className="step-back" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          이전
        </button>
      )}
      {next && (
        <button
          type="button"
          className="step-next primary"
          disabled={next.disabled}
          onClick={next.onClick}
        >
          {next.label}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
