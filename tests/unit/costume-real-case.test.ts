import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CostumeStore } from '../../server/costumes.ts';
import { costumeSchema } from '../../src/core/costume.ts';
import { costumeReviewSchema } from '../../src/core/costume-runs.ts';

it('실제 의상 재시험의 부분 검수를 보존하고 상세 수량·문양 실패 후보의 채택을 막는다', () => {
  const directory = 'docs/validation/costume-case-a/';
  const load = (name: string) => readFileSync(directory + name, 'utf8');
  const draft = costumeSchema.parse(JSON.parse(load('draft.json')));
  const review = costumeReviewSchema.parse(JSON.parse(load('retry-detail-review.json')));
  const manifest = JSON.parse(load('retry-detail-run.json')) as {
    references: { path: string; sha256: string }[];
    result: { path: string; sha256: string };
    prompt: { path: string; sha256: string };
  };
  for (const artifact of [...manifest.references, manifest.result, manifest.prompt]) {
    expect(createHash('sha256').update(readFileSync(artifact.path)).digest('hex')).toBe(
      artifact.sha256,
    );
  }
  expect(review.candidateFileId).toBe(`${manifest.result.sha256}.png`);
  const source = `${manifest.references[0].sha256}.png`;
  expect(draft.references.map((reference) => reference.fileId)).toEqual(['reference-01.png']);
  expect(manifest.references[0].path.endsWith('/source/reference-01.png')).toBe(true);
  // 오프라인 초안의 파일명을 앱 업로드 시의 해시 ID로 연결합니다. 원본 초안 파일은 바꾸지 않습니다.
  draft.references[0].fileId = source;
  const files = new Set([source, review.candidateFileId]);
  // 실제 판정은 사람이 기록한 관찰입니다. 이 검사는 이미지 자동 판독이나 재현 품질 시험이 아닙니다.
  const store = new CostumeStore(':memory:');
  try {
    store.save(draft, 0);
    const run = store.prepare(draft.id, 1, files);
    expect(run.prompt).toContain('검 한 자루');
    expect(run.prompt).toContain('허리의 검: 총 2개');
    const prompt = load('retry-detail-prompt.txt');
    expect(prompt.startsWith(run.prompt)).toBe(true);
    store.submit(
      run.id,
      { prompt, fileIds: [source], service: '내장 이미지 생성 도구', model: '', note: '' },
      files,
    );
    store.outcome(run.id, { status: 'images', fileIds: [review.candidateFileId], note: '' }, files);
    store.review(run.id, review, 0);
    expect(store.reviews(run.id)[0].items).toEqual(review.items);
    expect(store.reviews(run.id)[0].items).toHaveLength(2);
    expect(() =>
      store.decide(
        run.id,
        { reviewRevision: 1, status: 'accepted', reason: '검증용 채택 시도' },
        0,
      ),
    ).toThrow('채택할 수 없습니다');
    store.decide(
      run.id,
      { reviewRevision: 1, status: 'rejected', reason: '원본 무늬와 상세 표시 수량 불일치' },
      0,
    );
    const retry = store.retry(run.id);
    expect(retry.references).toEqual(draft.references);
    expect(retry.panels).toEqual(draft.panels);
    expect(retry.constraints).toEqual(draft.constraints);
  } finally {
    store.close();
  }
});
