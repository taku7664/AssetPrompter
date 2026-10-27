import { expect, test } from 'vitest';
import { extractionPrompt, applyImport } from '../../src/core/references.ts';
import { previewImport } from '../../src/core/import.ts';
import { makeTag, newWork, workSchema } from '../../src/core/model.ts';

test('선택한 추출 그룹, 태그 표기 기준, 미분류와 미확정 규칙을 명시한다', () => {
  const prompt = extractionPrompt('의상.png', ['costume'], '망토와 장식', '모자');
  expect(prompt).toContain('Danbooru');
  expect(prompt).toContain('JroAIChat');
  expect(prompt).toContain('costume: 의상·소품');
  expect(prompt).not.toContain('hair:');
  expect(prompt).toContain('[unc]');
  expect(prompt).toContain('[unknowns]');
  expect(prompt).toContain('추출하지 않을 특징: 모자');
  expect(extractionPrompt('a', [], '', '')).toBe('');
  expect(extractionPrompt('a', ['hair', 'costume', 'hair'], '', '')).toBe(
    extractionPrompt('a', ['costume', 'hair'], '', ''),
  );
});

test('명시적인 미분류를 유지하고 교체 대상 밖 태그와 추출 원문을 보존한다', () => {
  const work = newWork();
  work.targets.push({ id: 'a', name: '인물 A', kind: 'person' });
  work.tags = [makeTag('forest', 'scene'), makeTag('hat', 'a')];
  const raw =
    '[costume]\ncloak\n[unc]\nblack_hair\n[notes]\n표기 확인 필요\n[unknowns]\n뒷면은 보이지 않음';
  const preview = previewImport(raw, 'a', 'costume', []);
  expect(preview.tags[1].group).toBe('unc');
  const result = applyImport(work, preview, 'a', '', true);
  expect(result.tags.map((tag) => tag.text)).toEqual(['forest', 'cloak', 'black_hair']);
  expect(result.imports[0].raw).toBe(raw);
  expect(result.imports[0].unknowns).toEqual(['뒷면은 보이지 않음']);
  expect(workSchema.safeParse(result).success).toBe(true);
  expect(work.tags.map((tag) => tag.text)).toEqual(['forest', 'hat']);
});
