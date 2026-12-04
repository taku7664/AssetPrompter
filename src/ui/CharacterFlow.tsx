import { FlowSidebar } from './shared/FlowSidebar.tsx';

export const characterFlowSteps = [
  {
    title: '원본 등록',
    detail: '기준 이미지와 사용 범위',
    heading: '먼저, 원본을 등록하세요',
    description: '어떤 이미지를 기준으로 삼을지 정하고, 가져올 특징과 제외할 특징을 나눕니다.',
    help: '인물의 형태가 잘 보이는 이미지를 원본으로 두세요. 보조 이미지는 필요한 특징의 근거로 구분합니다.',
  },
  {
    title: '기준 정보 추출·검토',
    detail: '요청문, 응답, 원본 대조',
    heading: '원본에서 기준 정보를 정리하세요',
    description: '추출 요청문과 원본을 외부 판독 서비스에 보내고, 받은 응답을 원본과 대조합니다.',
    help: '추출 결과를 원본과 대조하고 관찰 사실, 추정, 미확정을 구분하세요.',
  },
  {
    title: '제작 조건 정리',
    detail: '4면도, 기준복, 체형 조건',
    heading: '네 시점의 제작 조건을 정하세요',
    description: '시점과 촬영 조건을 맞추고 체형을 조절합니다. 필요한 표식은 기타에서 정리합니다.',
    help: '정면·좌측면·후면·우측면은 같은 인물의 회전이어야 합니다. 기준복을 적용하되 체형은 유지하세요.',
  },
  {
    title: '제출 자료 준비',
    detail: '요청문 복사, 원본 첨부',
    heading: '요청문을 복사해 이미지 도구에 붙여넣으세요',
    description:
      '아래 요청문을 복사하고 원본 이미지를 함께 첨부하세요. 결과가 나오면 5단계로 갑니다.',
    help: '이미지 도구는 앱 밖에서 사용합니다. 요청문을 붙여넣고 원본 이미지를 첨부해 생성하세요.',
  },
  {
    title: '결과 검수·판정',
    detail: '후보 대조, 채택 또는 재시도',
    heading: '받은 결과를 원본과 대조하세요',
    description: '후보를 등록하고 각 시점의 얼굴·체형·표식·기준복을 검수한 뒤 판정합니다.',
    help: '채택과 반려의 근거를 기록하세요. 재시도할 때는 원래 목표를 낮추지 않고 제출 설정을 고칩니다.',
  },
] as const;

/** 원형 번호의 중심을 따라 한 줄로 이어지는 캐릭터 작업 단계입니다. */
export function CharacterFlowSidebar({
  active,
  onSelect,
}: {
  active: number;
  onSelect: (step: number) => void;
}) {
  return (
    <FlowSidebar
      title="캐릭터 기준 만들기"
      description="왼쪽 순서를 따라 자료를 준비하고 결과를 검토하세요."
      steps={characterFlowSteps}
      active={active}
      onSelect={onSelect}
    />
  );
}
