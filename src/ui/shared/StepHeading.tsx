/**
 * 단계형 화면의 본문 제목입니다. 어느 화면의 어느 단계인지는 왼쪽 레일이 이미 보여 주므로
 * 여기서는 지금 할 일과 한 줄 설명, 필요하면 확인할 점만 둡니다.
 */
export function StepHeading({
  heading,
  description,
  tip,
}: {
  heading: string;
  description: string;
  tip?: string;
}) {
  return (
    <div className="step-heading">
      <h2>{heading}</h2>
      <p>{description}</p>
      {tip && <p className="step-tip">{tip}</p>}
    </div>
  );
}
