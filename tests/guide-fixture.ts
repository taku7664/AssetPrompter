import { guideDefinitionKey, weightedGuideSchema } from '../src/core/weighted-guide.ts';

/** 조합 테스트에서 검토를 마친 이미지 기준을 명시적으로 구성합니다. */
export function acceptedGuideFixture(input: unknown, fileId: string) {
  const draft = weightedGuideSchema.parse(input);
  draft.candidates = [
    {
      id: 'accepted',
      fileId,
      note: '테스트의 지정 원본과 대조한 기준',
      definitionKey: guideDefinitionKey(draft),
    },
  ];
  draft.acceptedCandidateId = 'accepted';
  return draft;
}
