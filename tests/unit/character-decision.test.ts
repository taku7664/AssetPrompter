import { expect, it } from 'vitest';
import { CharacterStore } from '../../server/characters.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import { CHARACTER_OUTPUT_DEFAULTS, CHARACTER_SECTIONS } from '../../src/core/character.ts';
import type { CharacterReviewInput } from '../../src/core/character-review.ts';
import { assemblyLayout } from '../../src/core/character-assembly.ts';
import { MEASUREMENT_GARMENT } from '../../src/core/character-garment.ts';

it('채택에는 최신 전체 검수가 필요하고 반려·판정 이력과 재시도 원본을 보존한다', () => {
  const store = new CharacterStore(':memory:');
  const source = `${'a'.repeat(64)}.png`,
    candidate = `${'b'.repeat(64)}.png`;
  const files = new Set([source, candidate]);
  const draft = newCharacterProduction({
    schemaVersion: 1,
    id: 'case',
    name: '캐릭터',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [{ id: 'source', fileId: source, role: '원본', ignore: '' }],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  draft.garment = '사용자가 정한 복장';
  try {
    store.save(draft, 0);
    const run = store.prepareRun('case', 1, files).run!;
    store.recordSubmission(
      run.id,
      { prompt: run.prompt, fileIds: [source], service: '검사', model: '', note: '' },
      files,
    );
    store.recordOutcome(run.id, { status: 'images', fileIds: [candidate], note: '' }, files);
    const review: CharacterReviewInput = {
      candidateFileId: candidate,
      referenceFileIds: [source],
      items: store.reviewTargets(run.id)!.map((t) => ({
        id: t.id,
        requirementId: t.id,
        label: t.label,
        target: t.target,
        region: '각 패널',
        observation: '검사용 관찰',
        verdict: 'match',
        inputConfirmed: true,
      })),
      note: '',
    };
    const incomplete = { ...review, items: review.items.slice(1) };
    store.saveReview(run.id, incomplete, 0);
    expect(
      store.saveDecision(run.id, { reviewRevision: 1, status: 'accepted', reason: '검사' }, 0)
        .error,
    ).toContain('미검수');
    store.saveReview(run.id, review, 1);
    expect(
      store.saveDecision(run.id, { reviewRevision: 1, status: 'accepted', reason: '검사' }, 0)
        .error,
    ).toContain('최신');
    expect(
      store.saveDecision(run.id, { reviewRevision: 2, status: 'accepted', reason: '검사' }, 0)
        .decision?.status,
    ).toBe('accepted');
    expect(
      store.saveDecision(run.id, { reviewRevision: 2, status: 'rejected', reason: '정정' }, 0)
        .error,
    ).toContain('다른 창');
    expect(
      store.saveDecision(
        run.id,
        { reviewRevision: 2, status: 'rejected', reason: '사용자 정정' },
        1,
      ).decision?.status,
    ).toBe('rejected');
    expect(store.decisions(run.id)).toHaveLength(2);
    const retry = store.retryDraft(run.id)!;
    expect(retry.character.id).not.toBe('case');
    expect(retry.retryOf).toBe(run.id);
    expect(retry.basedOn).toEqual({ characterId: 'case', revision: 1 });
    expect(retry.character.images.map((i) => i.fileId)).toEqual([source]);
    retry.character.images.push({ id: 'bad', fileId: candidate, role: '참조', ignore: '' });
    store.save(retry, 0);
    expect(store.prepareRun(retry.character.id, 1, files).error).toContain('반려');
    expect(store.load('case', 1)?.draft).toEqual(draft);
    const actualMistake = store.prepareRun('case', 1, files).run!;
    expect(
      store.recordSubmission(
        actualMistake.id,
        {
          prompt: actualMistake.prompt,
          fileIds: [candidate],
          service: '이미 외부에 잘못 제출한 기록',
          model: '',
          note: '반려 후보를 실제로 사용한 사실은 보존',
        },
        files,
      ).submission?.fileIds,
    ).toEqual([candidate]);
    draft.garmentProfile = MEASUREMENT_GARMENT.id;
    draft.garment = MEASUREMENT_GARMENT.text;
    store.save(draft, 1);
    const limited = store.prepareRun('case', 2, files).run!;
    store.recordSubmission(
      limited.id,
      { prompt: limited.prompt, fileIds: [source], service: '검사', model: '', note: '' },
      files,
    );
    store.recordOutcome(limited.id, { status: 'images', fileIds: [candidate], note: '' }, files);
    store.saveReview(
      limited.id,
      {
        ...review,
        items: store.reviewTargets(limited.id)!.map((t) => ({
          id: t.id,
          requirementId: t.id,
          label: t.label,
          target: t.target,
          region: '각 패널',
          observation: '검사용 관찰',
          verdict: 'match',
          inputConfirmed: true,
        })),
      },
      0,
    );
    expect(
      store.saveDecision(limited.id, { reviewRevision: 1, status: 'accepted', reason: '검사' }, 0)
        .error,
    ).toContain('미리보기용');
    expect(
      store.saveDecision(
        limited.id,
        { reviewRevision: 1, status: 'preview', reason: '가림 보류' },
        0,
      ).decision?.status,
    ).toBe('preview');
  } finally {
    store.close();
  }
});

it('조립은 원본 크기를 유지하고 과도한 캔버스를 자동 축소하지 않는다', () => {
  expect(assemblyLayout({ width: 1536, height: 1024 }, { width: 1360, height: 1060 })).toEqual({
    width: 2920,
    height: 1060,
    resultX: 0,
    guideX: 1560,
    y: 0,
  });
  expect(() => assemblyLayout({ width: 0, height: 10 }, { width: 10, height: 10 })).toThrow();
  expect(() =>
    assemblyLayout({ width: 15000, height: 15000 }, { width: 100, height: 100 }),
  ).toThrow('자동 축소');
});
