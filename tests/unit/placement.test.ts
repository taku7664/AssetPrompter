import { expect, it } from 'vitest';
import { completeBodyFixture } from '../character-fixture.ts';
import {
  placementByView,
  placementIssue,
  placementLabel,
  placementLine,
} from '../../src/core/placement.ts';
import { compileCostume, type Costume } from '../../src/core/costume.ts';
import { costumeReviewTargets } from '../../src/core/costume-runs.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  compileCharacter,
  type CharacterField,
} from '../../src/core/character.ts';
import {
  compileCharacterProduction,
  newCharacterProduction,
} from '../../src/core/character-production.ts';
import { characterReviewTargets } from '../../src/core/character-review-targets.ts';
import { compileTurnaround, newTurnaround } from '../../src/core/turnaround.ts';

it('인물의 오른쪽에만 있는 것은 정면에서 화면 왼쪽, 후면에서 화면 오른쪽에 놓인다', () => {
  const views = placementByView({ side: 'right', opposite: 'absent' });
  expect(views.front).toContain('화면 왼쪽(인물의 오른쪽)에만 있음');
  expect(views.front).toContain('화면 오른쪽(인물의 왼쪽)에는 없음');
  expect(views.back).toContain('화면 오른쪽(인물의 오른쪽)에만 있음');
  expect(views.back).toContain('화면 왼쪽(인물의 왼쪽)에는 없음');
  expect(views.right).toBe('카메라 쪽(인물의 오른쪽)에 있음');
  // 반대쪽 측면은 '안 보임'이 아니라 카메라 쪽에 없다고 적습니다. 한쪽 장갑은 몸 너머로 보일 수 있습니다.
  expect(views.left).toContain('카메라 쪽(인물의 왼쪽)에는 없음');
  expect(views.left).not.toContain('보이지 않');
  // 왼쪽은 화면 좌우와 측면이 모두 뒤집힙니다.
  const mirrored = placementByView({ side: 'left', opposite: 'absent' });
  expect(mirrored.front).toContain('화면 오른쪽(인물의 왼쪽)에만 있음');
  expect(mirrored.back).toContain('화면 왼쪽(인물의 왼쪽)에만 있음');
  expect(mirrored.left).toBe('카메라 쪽(인물의 왼쪽)에 있음');
  expect(mirrored.right).toContain('카메라 쪽(인물의 오른쪽)에는 없음');
});

it('원본에서 반대쪽을 볼 수 없었으면 없다고 단정하지 않는다', () => {
  const placement = { side: 'right', opposite: 'unknown' } as const;
  const line = placementLine(placement);
  expect(line).toContain('인물의 오른쪽에 있음');
  expect(line).toContain('없다고 확인한 것은 아님');
  expect(line).not.toContain('에만');
  expect(line).not.toContain('왼쪽에는 없음');
  const views = placementByView(placement);
  for (const view of ['front', 'left', 'back'] as const) {
    expect(views[view]).toContain('원본에서 확인하지 못한 쪽');
    expect(views[view]).not.toContain('에는 없음');
  }
  expect(placementLabel(placement)).toBe('인물의 오른쪽 · 반대쪽 미확정 (정면에서 화면 왼쪽)');
});

it('한쪽 위치에는 반대쪽 설정이 필요하고 양쪽·가운데에는 쓰지 않는다', () => {
  expect(placementIssue({ side: 'left' })).toContain('반대쪽');
  expect(placementIssue({ side: 'center', opposite: 'absent' })).toContain('쓰지 않습니다');
  expect(placementIssue({ side: 'center' })).toBeNull();
  expect(placementIssue({ side: 'bilateral' })).toBeNull();
  expect(placementLine({ side: 'center' })).toContain('정중선');
  expect(placementByView({ side: 'bilateral' }).left).toBe('카메라 쪽(인물의 왼쪽)에 있음');
  expect(placementLabel({ side: 'right', opposite: 'absent' })).toBe(
    '인물의 오른쪽에만 (정면에서 화면 왼쪽)',
  );
});

function costume(value: Costume['constraints'][number]['value']): Costume {
  return {
    schemaVersion: 2,
    id: 'set',
    name: '검사 의상',
    references: [{ id: 'ref', fileId: 'source.png', useFor: '귀걸이' }],
    components: [{ id: 'earring', name: '귀걸이' }],
    constraints: [
      {
        id: 'side',
        targetId: 'earring',
        value,
        source: 'specified',
        evidence: [],
        accepted: false,
        included: true,
        required: true,
      },
    ],
    exclusions: [],
    unknowns: [],
    panels: [
      { title: '앞면', componentIds: ['earring'], unknownIds: [] },
      { title: '뒷면', componentIds: ['earring'], unknownIds: [] },
    ],
  };
}
const costumeFiles = new Set(['source.png']);

it('의상의 한쪽 조건은 요청문·검수 목표·장면 조건에 같은 한 줄로 실린다', () => {
  const draft = costume({ kind: 'side', side: 'right', opposite: 'absent' });
  const line = '귀걸이: 인물의 오른쪽에만 있음. 인물의 왼쪽에는 없음';
  const production = compileCostume(draft, costumeFiles);
  expect(production.ok).toBe(true);
  expect(production.prompt).toContain(`${line} (사용자 지정, 필수)`);
  const scene = compileCostume(draft, costumeFiles, undefined, 'scene');
  expect(scene.conditions).toEqual([{ id: 'side', text: `${line} (사용자 지정, 필수)` }]);
  // 한 장면에는 시점별 줄을 싣지 않습니다.
  expect(scene.prompt).not.toContain('좌측면');
  expect(costumeReviewTargets(draft).find((t) => t.id === 'constraint:side')?.target).toBe(
    `${line} · 사용자 지정`,
  );
});

it('반대쪽을 적지 않은 이전 좌우 조건은 문장과 검수 목표가 그대로다', () => {
  const draft = costume({ kind: 'side', side: 'right' });
  expect(compileCostume(draft, costumeFiles).prompt).toContain(
    '귀걸이: 인물의 오른쪽 (사용자 지정, 필수)',
  );
  expect(costumeReviewTargets(draft).find((t) => t.id === 'constraint:side')?.target).toBe(
    '귀걸이: 오른쪽 · 사용자 지정',
  );
});

it('의상에서도 반대쪽 미확정을 남길 수 있고 한쪽이 아닌 위치에는 막는다', () => {
  const unknown = compileCostume(
    costume({ kind: 'side', side: 'right', opposite: 'unknown' }),
    costumeFiles,
  );
  expect(unknown.ok).toBe(true);
  expect(unknown.prompt).toContain('인물의 왼쪽은 원본에서 확인하지 못한 쪽');
  expect(unknown.prompt).not.toContain('왼쪽에는 없음');
  const wrong = compileCostume(
    costume({ kind: 'side', side: 'center', opposite: 'absent' }),
    costumeFiles,
  );
  expect(wrong.errors.join()).toContain('반대쪽 설정은 왼쪽·오른쪽 위치에만');
});

function character(placement?: CharacterField['placement']) {
  const draft = completeBodyFixture(
    newCharacterProduction({
      schemaVersion: 1,
      id: 'test',
      name: '검사',
      sections: [...CHARACTER_SECTIONS],
      fields: [],
      images: [{ id: 'body', fileId: 'a'.repeat(64) + '.png', role: '체형', ignore: '의상' }],
      options: { ...CHARACTER_OUTPUT_DEFAULTS },
    }),
  );
  draft.character.fields.push({
    id: 'mole',
    section: '고유 특징',
    label: '눈밑점',
    scope: '공통',
    unit: '',
    original: { state: 'value', value: '눈 바로 아래 작은 점 하나' },
    evidence: [{ imageId: 'body', region: '얼굴' }],
    candidates: [],
    acceptedId: null,
    included: true,
    required: false,
    critical: false,
    delivery: 'text',
    rangeMode: 'range',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
    ...(placement ? { placement } : {}),
  });
  return draft;
}
const characterFiles = new Set(['a'.repeat(64) + '.png']);

it('고유 특징의 위치는 4면도 요청문에 시점마다 풀어 적는다', () => {
  const draft = character({ side: 'right', opposite: 'absent' });
  const output = compileCharacterProduction(draft, characterFiles);
  expect(output.errors).toEqual([]);
  expect(output.prompt).toContain(
    [
      '눈밑점 [공통]: 눈 바로 아래 작은 점 하나',
      '  위치: 인물의 오른쪽에만 있음. 인물의 왼쪽에는 없음',
      '  정면: 화면 왼쪽(인물의 오른쪽)에만 있음.',
    ].join('\n'),
  );
  expect(output.prompt).toContain('  좌측면: 카메라 쪽(인물의 왼쪽)에는 없음');
  expect(output.prompt).toContain('  후면: 화면 오른쪽(인물의 오른쪽)에만 있음');
  expect(output.prompt).toContain('  우측면: 카메라 쪽(인물의 오른쪽)에 있음');
  expect(output.prompt).toContain('좌우는 인물 자신의 몸 기준');
  // 위치를 정하지 않은 항목에는 좌우 문장이 나가지 않습니다.
  const plain = compileCharacterProduction(character(), characterFiles).prompt;
  expect(plain).toContain('눈밑점 [공통]: 눈 바로 아래 작은 점 하나');
  expect(plain).not.toContain('위치:');
  expect(plain).not.toContain('좌우는 인물 자신의 몸 기준');
});

it('위치를 정한 특징은 시점마다 검수 항목이 생기고 다른 목표는 그대로다', () => {
  const before = characterReviewTargets(character());
  const targets = characterReviewTargets(character({ side: 'right', opposite: 'absent' }));
  const added = targets.filter((t) => t.id.startsWith('field:mole:placement:'));
  expect(added.map((t) => t.id)).toEqual(
    ['front', 'left', 'back', 'right'].map((view) => `field:mole:placement:${view}`),
  );
  expect(added[1]).toMatchObject({
    label: '좌측면 · 눈밑점 위치',
    target: '카메라 쪽(인물의 왼쪽)에는 없음. 반대편에 있는 것을 이쪽으로 옮겨 그리지 않음',
    source: '위치 지정',
  });
  // 이미 채택한 기준의 검수 목표 문구가 바뀌면 장면에서 선택할 수 없게 되므로 그대로여야 합니다.
  expect(targets.filter((t) => !t.id.includes(':placement:'))).toEqual(before);
  const unknown = characterReviewTargets(character({ side: 'right', opposite: 'unknown' }));
  expect(unknown.find((t) => t.id === 'field:mole:placement:left')).toMatchObject({
    source: '위치 지정 · 반대쪽 미확정',
  });
});

it('장면에 넘기는 캐릭터 조건에는 위치를 한 줄로만 싣는다', () => {
  const draft = character({ side: 'right', opposite: 'absent' });
  const scene = compileCharacter(draft.character, characterFiles, undefined, { number: 1 });
  const line = scene.conditions.find((c) => c.id === 'mole')?.text;
  expect(line).toBe(
    '눈밑점 [공통]: 눈 바로 아래 작은 점 하나; 위치: 인물의 오른쪽에만 있음. 인물의 왼쪽에는 없음',
  );
  expect(scene.prompt).not.toContain('좌측면:');
});

it('없음으로 적은 항목이나 반대쪽을 정하지 않은 한쪽 위치는 제출을 막는다', () => {
  const absent = character({ side: 'right', opposite: 'absent' });
  absent.character.fields.at(-1)!.original = { state: 'absent' };
  expect(compileCharacterProduction(absent, characterFiles).errors.join()).toContain(
    '없음·미입력 항목에는 위치를 지정할 수 없습니다',
  );
  const half = character({ side: 'right' });
  expect(compileCharacterProduction(half, characterFiles).errors.join()).toContain('반대쪽');
  expect(characterReviewTargets(half).some((t) => t.id.includes(':placement:'))).toBe(false);
});

it('기본 4면도는 적은 위치만 배치한 시점 순서대로 풀어 적는다', () => {
  const draft = newTurnaround();
  draft.references.push({ id: 'ref', fileId: 'knight.png', note: '' });
  const files = new Set(['knight.png']);
  expect(compileTurnaround(draft, files).prompt).not.toContain('[좌우 위치]');
  draft.views = ['back', 'right', 'front', 'left'];
  draft.placements = [
    { id: 'earring', name: '귀걸이', placement: { side: 'right', opposite: 'unknown' } },
  ];
  const output = compileTurnaround(draft, files);
  expect(output.ok).toBe(true);
  const block = output.prompt.slice(output.prompt.indexOf('[좌우 위치]'));
  expect(block).toContain('귀걸이: 인물의 오른쪽에 있음. 인물의 왼쪽은 원본에서 확인하지 못한 쪽');
  expect(block.indexOf('  후면:')).toBeLessThan(block.indexOf('  우측면:'));
  expect(block.indexOf('  우측면:')).toBeLessThan(block.indexOf('  정면:'));
  expect(block).toContain('  우측면: 카메라 쪽(인물의 오른쪽)에 있음');
  draft.placements[0].placement = { side: 'right' };
  expect(compileTurnaround(draft, files).errors.join()).toContain('귀걸이: 한쪽 위치에는');
});
