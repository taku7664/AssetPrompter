import { FlowSidebar } from './shared/FlowSidebar.tsx';

export const costumeSteps = [
  {
    title: '원본 등록',
    detail: '의상 이미지와 참고 영역',
    heading: '의상 원본을 넣으세요',
    description: '의상 형태와 색을 가져올 이미지를 등록하고, 이미지마다 참고할 부분을 적습니다.',
  },
  {
    title: '구성품 정리',
    detail: '한 세트에 들어갈 것',
    heading: '함께 쓰는 구성품을 적으세요',
    description: '이번 의상 세트에 실제로 들어가는 옷·장비·소품만 나열합니다.',
  },
  {
    title: '보완 조건',
    detail: '수량·좌우·관계·미확정',
    heading: '이미지로 헷갈리는 부분을 정하세요',
    description: '원본 이미지만으로 잘못 읽을 수 있는 조건과 확인할 수 없는 부위를 정리합니다.',
  },
  {
    title: '디테일 시트',
    detail: '구성품마다 앞뒤 한 쌍',
    heading: '구성품마다 앞뒤를 정하세요',
    description: '등록한 구성품을 각각 나눠 앞면과 뒷면을 정합니다. 많으면 다음 시트로 이어집니다.',
  },
  {
    title: '요청문 복사',
    detail: '원본과 함께 이미지 도구로',
    heading: '요청문과 원본을 이미지 도구에 넣으세요',
    description: '시트별 요청문을 하나씩 복사하고 같은 원본 이미지를 첨부해 생성합니다.',
  },
  {
    title: '결과 저장',
    detail: '받은 이미지 등록·검수',
    heading: '받은 결과 이미지를 저장하세요',
    description:
      '생성된 시트를 모두 넣어 원본과 비교합니다. 검수와 판정은 저장한 뒤 이어서 할 수 있습니다.',
  },
] as const;

/** 의상 제작의 실제 진행 순서를 한 줄로 보여 줍니다. */
export function CostumeFlow({
  active,
  onSelect,
}: {
  active: number;
  onSelect: (step: number) => void;
}) {
  return (
    <FlowSidebar
      title="의상 기준 만들기"
      description="왼쪽 순서대로 준비하고 결과를 저장하세요."
      steps={costumeSteps}
      active={active}
      onSelect={onSelect}
      className="costume-flow-rail"
    />
  );
}
