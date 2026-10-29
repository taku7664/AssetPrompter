import { expect, test } from 'vitest';
import { SceneStore } from '../../server/scenes.ts';
import { CharacterStore } from '../../server/characters.ts';
import { CostumeStore } from '../../server/costumes.ts';
import { WeightedGuideStore } from '../../server/weighted-guides.ts';
import { compileScene } from '../../server/scene-compiler.ts';
import { sceneSchema } from '../../src/core/scene.ts';

test('선택 결과 분기는 출발점·원래 목표를 유지하고 새 후보를 자동 사용하지 않는다', () => {
  const stores = {
    scenes: new SceneStore(':memory:'),
    characters: new CharacterStore(':memory:'),
    costumes: new CostumeStore(':memory:'),
    guides: new WeightedGuideStore(':memory:'),
  };
  const selected = 'a'.repeat(64) + '.png';
  const auxiliary = 'b'.repeat(64) + '.png';
  const next = 'c'.repeat(64) + '.png';
  const files = new Set([selected, auxiliary, next]);
  try {
    const scene = sceneSchema.parse({
      schemaVersion: 1,
      id: 'original',
      name: '원본 작업',
      goal: '원래 목표',
      subjects: [],
      assets: [],
      guides: [],
      relations: [],
    });
    stores.scenes.save(scene, 0);
    const parent = stores.scenes.prepare(scene.id, 1, stores, files);
    stores.scenes.submit(
      parent.id,
      { prompt: parent.prompt, fileIds: [], service: '검사', model: '', note: '' },
      files,
    );
    stores.scenes.outcome(parent.id, { status: 'images', fileIds: [selected], note: '' }, files);
    expect(() => stores.scenes.branch(parent.id, auxiliary)).toThrow();
    const branch = stores.scenes.branch(parent.id, selected);
    expect(compileScene(branch, stores, files).ok).toBe(false);
    branch.goal = '팔만 벌림';
    branch.editBranch!.preserve = '체형·의상·얼굴 유지';
    branch.editBranch!.confirmed = true;
    branch.editBranch!.references.push({ fileId: auxiliary, role: '자세', ignore: '색' });
    const output = compileScene(branch, stores, files);
    expect(output.ok).toBe(true);
    expect(output.images.map((i) => i.fileId)).toEqual([selected, auxiliary]);
    expect(output.reviewTargets.some((t) => t.target === '원래 목표')).toBe(true);
    expect(output.prompt).not.toContain('원래 목표');
    expect(output.prompt).toContain('체형·의상·얼굴 유지');
    branch.editBranch!.preserve = '체형 유지\n\n얼굴 유지\n의상 유지';
    const separated = compileScene(branch, stores, files);
    expect(
      separated.reviewTargets.filter((t) => t.id.startsWith('edit-preserve-')).map((t) => t.target),
    ).toEqual(['체형 유지', '얼굴 유지', '의상 유지']);
    expect(separated.prompt).toContain(branch.editBranch!.preserve);
    branch.editBranch!.preserve = '체형·의상·얼굴 유지';
    expect(compileScene(branch, stores, new Set([selected])).ok).toBe(false);
    const excessive = compileScene(branch, stores, files, 1);
    expect(excessive.ok).toBe(false);
    expect(excessive.prompt).toBe(output.prompt);
    stores.scenes.save(branch, 0);
    const child = stores.scenes.prepare(branch.id, 1, stores, files);
    expect(child.compilerVersion).toBe('scene-edit-2');
    stores.scenes.submit(
      child.id,
      {
        prompt: child.prompt,
        fileIds: child.images.map((i) => i.fileId),
        service: '검사',
        model: '',
        note: '',
      },
      files,
    );
    stores.scenes.outcome(child.id, { status: 'images', fileIds: [next], note: '' }, files);
    const review = {
      candidateFileId: next,
      referenceFileIds: [selected],
      items: [],
      note: '',
      comparisonFrames: [{ fileId: selected, top: 5, bottom: 95 }],
    };
    expect(stores.scenes.review(child.id, review, 0, files).comparisonFrames).toEqual(
      review.comparisonFrames,
    );
    expect(stores.scenes.reviews(child.id)[0].comparisonFrames).toEqual(review.comparisonFrames);
    expect(() =>
      stores.scenes.review(
        child.id,
        { ...review, comparisonFrames: [{ fileId: auxiliary, top: 0, bottom: 100 }] },
        1,
        files,
      ),
    ).toThrow('표시 높이');
    expect(() =>
      stores.scenes.review(
        child.id,
        { ...review, comparisonFrames: [{ fileId: selected, top: 99, bottom: 100 }] },
        1,
        files,
      ),
    ).toThrow();
    const retry = stores.scenes.retry(child.id);
    expect(retry.editBranch!.candidateFileId).toBe(selected);
    expect(compileScene(retry, stores, files).images.map((i) => i.fileId)).not.toContain(next);
    expect(stores.scenes.load(scene.id)!.draft).toEqual(scene);
    expect(stores.scenes.branch(child.id, next).editBranch!.candidateFileId).toBe(next);
    branch.editBranch!.references.push({ fileId: auxiliary, role: '중복', ignore: '' });
    expect(compileScene(branch, stores, files).ok).toBe(false);
  } finally {
    Object.values(stores).forEach((s) => s.close());
  }
});
