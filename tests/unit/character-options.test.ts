import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CHARACTER_OPTION_LABELS } from '../../src/ui/character-options.ts';

it('화면의 여섯 옵션과 도움말을 문서의 기준 문구와 일치시킨다', () => {
  const source = readFileSync('docs/design/character-guide-and-output-options.md', 'utf8');
  expect(CHARACTER_OPTION_LABELS).toHaveLength(6);
  for (const option of CHARACTER_OPTION_LABELS) {
    expect(source).toContain(option.label);
    expect(source).toContain(`**툴팁:** “${option.tooltip}”`);
  }
});
