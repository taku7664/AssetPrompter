import { completeBodyFixture } from '../character-fixture.ts';
import { expect, it } from 'vitest';
import { CharacterStore } from '../../server/characters.ts';
import type { CharacterReviewInput } from '../../src/core/character-review.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';

it('제출 준비·실제 제출을 분리하고 이후 편집·재기록으로 덮어쓰지 않는다', () => {
  const store = new CharacterStore(':memory:');
  const fileId = 'a'.repeat(64) + '.png';
  const files = new Set([fileId]);
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: 'character',
    name: '기록 검사',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [{ id: 'ref', fileId, role: '얼굴', ignore: '옷' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  completeBodyFixture(draft);
  try {
    store.save(draft, 0);
    expect(store.prepareRun('character', 1, new Set()).error).toContain('파일 없음');
    expect(store.prepareRun('character', 1, files, 1).error).toContain('분량 초과');
    const { run } = store.prepareRun('character', 1, files);
    expect(run?.submission).toBeNull();
    expect(run?.promptSha256).toHaveLength(64);
    const firstGarment = draft.garment;
    draft.conditions.neutralExpression = { enabled: false, alternative: '무표정 유지' };
    store.save(draft, 1);
    const prepared = store.runs('character')[0];
    expect(
      store.recordOutcome(prepared.id, { status: 'no_image', reason: '출력 없음' }, files).error,
    ).toContain('먼저');
    expect(prepared.prompt).toContain(firstGarment);
    expect(prepared.revision).toBe(1);
    const actual = {
      prompt: prepared.prompt + '\n실제로 추가한 조건',
      fileIds: [fileId],
      service: '수동 사용',
      model: '',
      note: '사용자가 직접 제출 확인',
    };
    expect(store.recordSubmission(prepared.id, actual, new Set()).error).toContain('파일');
    expect(store.recordSubmission(prepared.id, actual, files).submission?.prompt).toBe(
      actual.prompt,
    );
    expect(
      store.recordSubmission(prepared.id, { ...actual, prompt: '덮어쓰기' }, files).error,
    ).toContain('덮어쓰지');
    const saved = store.runs('character')[0];
    expect(saved.prompt).toBe(prepared.prompt);
    expect(saved.submission?.prompt).toBe(actual.prompt);
    expect(saved.submission?.promptSha256).not.toBe(saved.promptSha256);
    expect(
      store.recordOutcome(prepared.id, { status: 'images', fileIds: [fileId], note: '' }, new Set())
        .error,
    ).toContain('파일');
    expect(
      store.recordOutcome(
        prepared.id,
        { status: 'no_image', reason: '서비스에서 이미지를 반환하지 않음' },
        files,
      ).outcome?.status,
    ).toBe('no_image');
    expect(store.runs('character')[0].outcome).toMatchObject({
      status: 'no_image',
      reason: '서비스에서 이미지를 반환하지 않음',
    });
    expect(
      store.recordOutcome(prepared.id, { status: 'images', fileIds: [fileId], note: '' }, files)
        .error,
    ).toContain('덮어쓰지');
    const second = store.prepareRun('character', 2, files).run!;
    store.recordSubmission(second.id, actual, files);
    store.recordOutcome(
      second.id,
      { status: 'images', fileIds: [fileId], note: '검수 전 후보' },
      files,
    );
    expect(store.runs('character')[0].outcome).toMatchObject({
      status: 'images',
      fileIds: [fileId],
    });
    const review: CharacterReviewInput = {
      candidateFileId: fileId,
      referenceFileIds: [fileId],
      items: [
        {
          id: 'shape',
          label: '체형',
          target: '원래 목표 유지',
          region: '정면 상체',
          verdict: 'mismatch',
          observation: '허리와 어깨 비율이 다름',
        },
      ],
      note: '',
    };
    expect(store.saveReview(prepared.id, review, 0).error).toContain('결과 이미지');
    expect(
      store.saveReview(second.id, { ...review, candidateFileId: 'b'.repeat(64) + '.png' }, 0).error,
    ).toContain('결과 이미지');
    expect(
      store.saveReview(second.id, { ...review, referenceFileIds: ['b'.repeat(64) + '.png'] }, 0)
        .error,
    ).toContain('실제 제출');
    expect(store.saveReview(second.id, review, 0).review?.revision).toBe(1);
    expect(store.saveReview(second.id, review, 0).error).toContain('다른 창');
    review.items[0].verdict = 'unverifiable';
    review.items[0].observation = '가림으로 측정할 수 없어 판정을 정정';
    expect(store.saveReview(second.id, review, 1).review?.revision).toBe(2);
    expect(store.reviews(second.id).map((r) => r.items[0].verdict)).toEqual([
      'unverifiable',
      'mismatch',
    ]);
    expect(store.load('character', 2)?.draft).toEqual(draft);
    const originalTargets = store.reviewTargets(prepared.id)!;
    const latestTargets = store.reviewTargets(second.id)!;
    expect(originalTargets.find((t) => t.id === 'production:garment')?.target).toBe(firstGarment);
    expect(latestTargets.find((t) => t.id === 'production:garment')?.target).toBe(firstGarment);
    review.items[0].requirementId = 'production:garment';
    expect(store.saveReview(second.id, review, 2).error).toContain('원래 목표');
  } finally {
    store.close();
  }
});
