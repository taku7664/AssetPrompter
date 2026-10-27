import { expect, it } from 'vitest';
import { CostumeStore } from '../../server/costumes.ts';
import { type Costume } from '../../src/core/costume.ts';
import { type CostumeReviewInput } from '../../src/core/costume-runs.ts';
import { characterExport } from '../../src/core/character-export.ts';

it('의상 제출·검수·판정 이력은 목표를 고정하고 실패 후보를 재시도에 섞지 않는다', () => {
  const store = new CostumeStore(':memory:');
  const source = `${'a'.repeat(64)}.png`,
    candidate = `${'b'.repeat(64)}.png`;
  const files = new Set([source, candidate]);
  const draft: Costume = {
    schemaVersion: 1,
    id: 'costume',
    name: '의상 시험',
    references: [{ id: 'ref', fileId: source, useFor: '원본 의상' }],
    components: [{ id: 'coat', name: '외투' }],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: ['앞', '뒤', '허리', '팔', '밑단', '분리'].map((title) => ({
      title,
      componentIds: ['coat'],
      unknownIds: [],
    })),
  };
  try {
    store.save(draft, 0);
    const run = store.prepare(draft.id, 1, files);
    draft.name = '나중 이름';
    store.save(draft, 1);
    expect(store.run(run.id)?.revision).toBe(1);
    expect(store.targets(run.id)).toHaveLength(19);
    expect(() =>
      store.outcome(run.id, { status: 'images', fileIds: [candidate], note: '' }, files),
    ).toThrow('실제 제출');
    store.submit(
      run.id,
      { prompt: run.prompt, fileIds: [source], service: '기능 검사', model: '', note: '' },
      files,
    );
    expect(() =>
      store.submit(
        run.id,
        { prompt: '덮어쓰기', fileIds: [source], service: '검사', model: '', note: '' },
        files,
      ),
    ).toThrow('이미 기록');
    store.outcome(run.id, { status: 'images', fileIds: [candidate], note: '' }, files);
    const review: CostumeReviewInput = {
      candidateFileId: candidate,
      note: '모의 검수이며 이미지 품질의 증거가 아님',
      items: store.targets(run.id)!.map((target) => ({
        ...target,
        input: 'present',
        verdict: 'match',
        region: '패널',
        observation: '기능 검사 모의 일치',
      })),
    };
    store.review(run.id, { ...review, items: review.items.slice(1) }, 0);
    expect(() =>
      store.decide(run.id, { reviewRevision: 1, status: 'accepted', reason: '미검수 차단' }, 0),
    ).toThrow('채택할 수 없습니다');
    expect(() => store.review(run.id, review, 0)).toThrow('다른 창');
    expect(() =>
      store.review(
        run.id,
        { ...review, items: [{ ...review.items[0], target: '목표 바꿔치기' }] },
        1,
      ),
    ).toThrow('목표');
    store.review(run.id, review, 1);
    expect(() =>
      store.decide(run.id, { reviewRevision: 1, status: 'accepted', reason: '오래된 검수' }, 0),
    ).toThrow('최신');
    store.decide(run.id, { reviewRevision: 2, status: 'accepted', reason: '기능 검사' }, 0);
    const failed = structuredClone(review);
    failed.items[1].verdict = 'mismatch';
    store.review(run.id, failed, 2);
    expect(() =>
      store.decide(run.id, { reviewRevision: 3, status: 'accepted', reason: '실패 차단' }, 1),
    ).toThrow('채택할 수 없습니다');
    store.decide(run.id, { reviewRevision: 3, status: 'rejected', reason: '구조 불일치' }, 1);
    expect(store.decisions(run.id)).toHaveLength(2);
    const retry = store.retry(run.id);
    expect(retry.name).toBe('의상 시험 · 재시도');
    expect(retry.retryOf).toBe(run.id);
    expect(retry.basedOn).toEqual({ costumeId: draft.id, revision: 1 });
    expect(retry.references.map((r) => r.fileId)).toEqual([source]);
    store.save(retry, 0);
    retry.references.push({ id: 'bad', fileId: candidate, useFor: '반려 후보' });
    store.save(retry, 1);
    expect(() => store.prepare(retry.id, 2, files)).toThrow('반려');
    const second = store.prepare(draft.id, 1, files);
    // 이미 외부에 잘못 첨부한 사실은 감사 기록으로 보존합니다.
    store.submit(
      second.id,
      { prompt: '실제 요청', fileIds: [candidate], service: '기록', model: '', note: '' },
      files,
    );
    store.outcome(second.id, { status: 'no_image', reason: '이미지를 받지 못함' }, files);
    expect(store.run(second.id)?.outcome?.status).toBe('no_image');
    expect(() =>
      store.outcome(second.id, { status: 'no_image', reason: '덮어쓰기' }, files),
    ).toThrow('이미 기록');
    expect(
      characterExport(
        store.run(run.id)!,
        'submitted',
        new Map([[source, 'data:image/png;base64,YQ==']]),
      ),
    ).toContain('기록한 실제 제출 자료');
    expect(() => characterExport(run, 'prepared', new Map())).toThrow('내보내기를 취소');
  } finally {
    store.close();
  }
});
