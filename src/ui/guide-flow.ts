import type { WeightedGuide } from '../core/weighted-guide.ts';
import type { FlowStep } from './shared/FlowSidebar.tsx';

export type GuideKind = WeightedGuide['kind'];

export const guideFlows: Record<
  GuideKind,
  {
    path: string;
    title: string;
    shortTitle: string;
    sourceTitle: string;
    sourceHelp: string;
    sourceBoundary: string;
    editorTitle: string;
    editorHelp: string;
    targetPlaceholder: string;
    supplementHelp: string;
    steps: readonly FlowStep[];
  }
> = {
  pose_composition: {
    path: '/pose',
    title: '포즈·구도 기준 만들기',
    shortTitle: '포즈·구도',
    sourceTitle: '동작 근거',
    sourceHelp:
      '따라 만들 자세와 카메라가 보이는 레퍼런스 이미지를 추가하세요. 영역에는 대상 인물을 찾을 수 있게 위치와 옷 색을 적으세요(예: 화면 왼쪽, 빨간 코트).',
    sourceBoundary: '원본 인물의 얼굴·체형·의상은 포즈 조건에 넣지 마세요.',
    editorTitle: '동작과 화면 배치',
    editorHelp: '기준 이미지에서 확인한 동작·시점·화면 배치를 태그로 적으세요. 좌우·접지처럼 태그로 모호한 관계만 아래에 설명하세요.',
    targetPlaceholder: '인물 A / 인물 A와 B (여러 명이면 화면 왼쪽 인물부터 순서대로)',
    supplementHelp:
      '왼손·오른손, 바닥 접지, 두 인물의 상호작용처럼 태그만으로 모호한 관계를 적으세요.',
    steps: [
      {
        title: '동작 근거 준비',
        detail: '레퍼런스 이미지 필수',
        heading: '동작과 카메라의 근거를 준비하세요',
        description: '나중에 다시 사용할 포즈·구도 이미지를 이 레퍼런스에서 만듭니다.',
      },
      {
        title: '동작·구도 작성',
        detail: '대상, 동작, 시점, 배치',
        heading: '동작과 화면 배치를 적으세요',
        description: '누구의 동작인지 정하고 필요한 조건만 보완하세요.',
      },
      {
        title: '기준 이미지 준비',
        detail: '원본 영역 사용 또는 새로 제작',
        heading: '기준으로 쓸 이미지를 준비하세요',
        description: '원본의 필요한 영역을 가져오거나 외부 도구에서 새 후보를 만드세요.',
      },
      {
        title: '결과 비교·보관',
        detail: '이미지 등록과 채택',
        heading: '만든 이미지를 레퍼런스와 비교하세요',
        description: '맞는 결과를 보관해야 나중에 조합할 때 사용할 수 있습니다.',
      },
    ],
  },
  expression: {
    path: '/expression',
    title: '표정 기준 만들기',
    shortTitle: '표정',
    sourceTitle: '표정 근거',
    sourceHelp: '따라 만들 표정이 잘 보이는 레퍼런스 이미지를 추가하세요.',
    sourceBoundary: '원본 인물의 얼굴 정체성·머리 장식은 표정 조건에 넣지 마세요.',
    editorTitle: '표정 변화',
    editorHelp: '기준 이미지에서 확인한 표정 변화를 태그로 적으세요. 캐릭터의 얼굴 생김새와 장식은 다루지 않습니다.',
    targetPlaceholder: '인물 A / 인물 B',
    supplementHelp: '한쪽 눈썹처럼 좌우가 중요하거나 표정의 적용 범위가 모호할 때만 적으세요.',
    steps: [
      {
        title: '표정 근거 준비',
        detail: '레퍼런스 이미지 필수',
        heading: '표정의 근거를 준비하세요',
        description: '나중에 다시 사용할 표정 이미지를 이 레퍼런스에서 만듭니다.',
      },
      {
        title: '표정 작성',
        detail: '대상, 표정 변화',
        heading: '표정 변화를 적으세요',
        description: '인물의 정체성과 구분해 표정만 적으세요.',
      },
      {
        title: '기준 이미지 준비',
        detail: '원본 영역 사용 또는 새로 제작',
        heading: '기준으로 쓸 이미지를 준비하세요',
        description: '원본의 필요한 영역을 가져오거나 외부 도구에서 새 후보를 만드세요.',
      },
      {
        title: '결과 비교·보관',
        detail: '이미지 등록과 채택',
        heading: '만든 이미지를 레퍼런스와 비교하세요',
        description: '맞는 결과를 보관해야 나중에 조합할 때 사용할 수 있습니다.',
      },
    ],
  },
  style: {
    path: '/style',
    title: '스타일 기준 만들기',
    shortTitle: '스타일',
    sourceTitle: '화풍 근거',
    sourceHelp: '따라 만들 선·채색·질감·명암이 보이는 레퍼런스 이미지를 추가하세요.',
    sourceBoundary: '원본의 인물·사물·구도는 스타일 조건에 넣지 마세요.',
    editorTitle: '표현 방식',
    editorHelp:
      '기준 이미지에서 확인한 선·채색·질감·명암을 태그로 적고, 아래 그림체 설명에 문장으로도 적으세요. 태그와 기준 이미지만으로는 그림체가 결과에 잘 옮겨지지 않습니다.',
    targetPlaceholder: '장면 전체 / 인물 A',
    supplementHelp:
      '선의 굵기와 결, 채색 방식, 그림자의 경계와 색을 문장으로 적으세요. 예: 선은 연필로 그은 것처럼 결이 거칠고 굵기가 고르지 않음. 밝은 평면 채색 위에 경계가 또렷한 청회색 그림자 면만 얹음.',
    steps: [
      {
        title: '화풍 근거 준비',
        detail: '레퍼런스 이미지 필수',
        heading: '표현 방식의 근거를 준비하세요',
        description: '나중에 기준으로 첨부할 표현 방식의 원본 이미지를 등록하세요.',
      },
      {
        title: '스타일 작성',
        detail: '대상, 선, 채색, 질감',
        heading: '표현 방식을 적으세요',
        description: '원본의 인물이나 사물을 빼고 스타일의 특징만 적으세요.',
      },
      {
        title: '기준 이미지 준비',
        detail: '원본 전체 또는 영역 선택',
        heading: '기준으로 쓸 이미지를 고르세요',
        description: '화풍이 잘 드러나는 원본 전체나 필요한 영역을 고르세요.',
      },
      {
        title: '결과 비교·보관',
        detail: '비교하고 채택',
        heading: '고른 이미지를 비교하고 보관하세요',
        description: '원본에서 고른 영역이 표현 방식을 잘 보여 주는지 확인하세요.',
      },
    ],
  },
};
