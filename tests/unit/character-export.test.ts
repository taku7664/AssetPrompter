import { expect, it } from 'vitest';
import { characterExport } from '../../src/core/character-export.ts';
import type { CharacterRun } from '../../src/core/character-runs.ts';

it('준비와 실제 제출의 문구·첨부 순서를 구분하고 누락을 거부한다', () => {
  const a = `${'a'.repeat(64)}.png`,
    b = `${'b'.repeat(64)}.png`;
  const images = new Map([
    [a, 'data:image/png;base64,YQ=='],
    [b, 'data:image/png;base64,Yg=='],
  ]);
  const run: CharacterRun = {
    id: 'run',
    characterId: 'character',
    revision: 2,
    preparedAt: '',
    compilerVersion: '1',
    prompt: '준비 </textarea><script>alert(1)</script>',
    promptSha256: '',
    maxCharacters: null,
    images: [
      { number: 1, fileId: a, role: '원본', ignore: '' },
      { number: 2, fileId: b, role: '보조', ignore: '' },
    ],
    submission: {
      prompt: '실제 입력',
      fileIds: [b, a],
      service: '수동',
      model: '',
      note: '',
      recordedAt: '',
      promptSha256: '',
    },
    outcome: null,
  };
  const before = JSON.stringify(run);
  const prepared = characterExport(run, 'prepared', images);
  expect(prepared).not.toContain('<script>');
  expect(prepared).toContain('&lt;/textarea&gt;');
  expect(prepared.indexOf(`01-${a}`)).toBeLessThan(prepared.indexOf(`02-${b}`));
  const submitted = characterExport(run, 'submitted', images);
  expect(submitted).toContain('실제 입력');
  expect(submitted).not.toContain('alert(1)');
  expect(submitted).toContain(`01-${b}`);
  expect(submitted).toContain(`02-${a}`);
  const mapped = {
    ...run,
    sourceMap: [{ text: run.prompt, source: '장면 <script>원본</script>' }],
  };
  expect(characterExport(mapped, 'prepared', images)).toContain(
    '장면 &lt;script&gt;원본&lt;/script&gt;',
  );
  expect(characterExport(mapped, 'submitted', images)).not.toContain('요청문 문구의 출처');
  const sameSubmission = {
    ...mapped,
    submission: { ...run.submission!, prompt: run.prompt, fileIds: [a, b] },
  };
  expect(characterExport(sameSubmission, 'submitted', images)).toContain('요청문 문구의 출처');
  expect(JSON.stringify(run)).toBe(before);
  expect(() => characterExport(run, 'prepared', new Map([[a, images.get(a)!]]))).toThrow(
    '이미지 2',
  );
  expect(() => characterExport({ ...run, submission: null }, 'submitted', images)).toThrow(
    '실제 제출',
  );
});
