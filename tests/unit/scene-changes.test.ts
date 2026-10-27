import { expect, it } from 'vitest';
import { applySceneChanges } from '../../server/scene-changes.ts';
import { compileCostume, type Costume } from '../../src/core/costume.ts';
import type { SelectedAsset } from '../../server/scene-selection.ts';
import type { SceneChange } from '../../src/core/scene.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../../src/core/character.ts';

function costume(): SelectedAsset {
  const draft: Costume = {
    schemaVersion: 1,
    id: 'costume',
    name: '의상',
    references: [{ id: 'source', fileId: 'source', useFor: '의상' }],
    components: [
      { id: 'hat', name: '모자' },
      { id: 'ribbon', name: '리본' },
    ],
    constraints: [
      {
        id: 'count',
        targetId: 'hat',
        value: { kind: 'count', count: 1 },
        source: 'observed',
        evidence: [{ referenceId: 'source', region: '머리' }],
        included: true,
        accepted: false,
        required: true,
      },
      {
        id: 'attach',
        targetId: 'ribbon',
        value: { kind: 'attachment', otherId: 'hat', relation: '테두리에 고정' },
        source: 'specified',
        evidence: [],
        included: true,
        accepted: false,
        required: true,
      },
    ],
    exclusions: [],
    unknowns: [],
    panels: Array.from({ length: 6 }, () => ({
      title: '상세',
      componentIds: ['hat'],
      unknownIds: [],
    })),
  };
  return {
    selectionId: 'pick',
    subjectId: 'A',
    assetId: draft.id,
    revision: 1,
    runId: 'run',
    decisionRevision: 1,
    fileId: 'accepted',
    kind: 'costume',
    draft,
  };
}
const removeHat: SceneChange = {
  id: 'remove',
  selectionId: 'pick',
  kind: 'exclude_component',
  componentId: 'hat',
  reason: '이번에는 착용하지 않음',
};

it('의상 값 변경은 같은 종류에만 적용하고 원래 필수 조건은 보존한다', () => {
  const asset = costume();
  const before = structuredClone(asset);
  const result = applySceneChanges(
    [asset],
    [
      {
        id: 'count',
        selectionId: 'pick',
        kind: 'costume_value',
        constraintId: 'count',
        value: { kind: 'count', count: 2 },
        reason: '이번 작업의 수량',
      },
    ],
  );
  expect(result.errors).toEqual([]);
  const changed = result.assets[0];
  if (changed.kind !== 'costume') throw new Error('의상 아님');
  expect(changed.draft.constraints[0].required).toBe(true);
  const output = compileCostume(changed.draft, new Set(['source']));
  expect(output.ok).toBe(true);
  expect(output.conditions[0].text).toContain('총 2개');
  expect(output.conditions[0].text).toContain('사용자 지정');
  expect(asset).toEqual(before);
  expect(
    applySceneChanges(
      [asset],
      [
        {
          id: 'bad',
          selectionId: 'pick',
          kind: 'costume_value',
          constraintId: 'count',
          value: { kind: 'color', value: '빨강' },
          reason: '잘못된 종류',
        },
      ],
    ).errors.join(),
  ).toContain('같은 종류');
});

it('구성품 제외는 명시적 지시와 제외 근거를 남기며 다른 부품의 고립된 관계를 막는다', () => {
  const asset = costume();
  expect(applySceneChanges([asset], [removeHat]).errors.join()).toContain('관계를 먼저 변경');
  const removeRibbon: SceneChange = { ...removeHat, id: 'remove-ribbon', componentId: 'ribbon' };
  for (const changes of [
    [removeHat, removeRibbon],
    [removeRibbon, removeHat],
  ]) {
    const result = applySceneChanges([asset], changes);
    expect(result.errors).toEqual([]);
    expect(result.instructions.some((i) => i.text.includes('‘모자’ 구성품은'))).toBe(true);
    expect(result.report.some((r) => r.conditionId === 'count' && r.status === 'excluded')).toBe(
      true,
    );
    const changed = result.assets[0];
    if (changed.kind !== 'costume') throw new Error('의상 아님');
    expect(compileCostume(changed.draft, new Set(['source'])).conditions).toEqual([]);
  }
  const countChange: SceneChange = {
    id: 'count',
    selectionId: 'pick',
    kind: 'costume_value',
    constraintId: 'count',
    value: { kind: 'count', count: 2 },
    reason: '충돌',
  };
  expect(applySceneChanges([asset], [removeHat, countChange]).errors.join()).toContain(
    '동시에 변경',
  );
});

it('변경할 항목·자산 누락과 중복 변경을 통과시키지 않는다', () => {
  expect(applySceneChanges([], [removeHat]).errors.join()).toContain('자산 선택');
  expect(
    applySceneChanges([costume()], [{ ...removeHat, componentId: 'missing' }]).errors.join(),
  ).toContain('구성품이 없습니다');
  expect(
    applySceneChanges([costume()], [removeHat, { ...removeHat, id: 'another' }]).errors.join(),
  ).toContain('여러 변경');
});

it('기초 수치 변경 후 관련 비율을 예전 값으로 남기지 않는다', () => {
  const base: CharacterField = {
    id: 'width',
    section: '체형',
    label: '너비',
    scope: '정면',
    unit: '',
    original: { state: 'value', value: 2 },
    evidence: [],
    candidates: [],
    acceptedId: null,
    included: true,
    required: true,
    critical: false,
    delivery: 'text',
    rangeMode: 'range',
    chosenValue: null,
    unresolvedAction: '',
    derived: null,
  };
  const character = newCharacterProduction({
    schemaVersion: 1,
    id: 'c',
    name: '인물',
    sections: [...CHARACTER_SECTIONS],
    fields: [
      base,
      { ...base, id: 'height', label: '높이' },
      {
        ...base,
        id: 'ratio',
        label: '비율',
        derived: { numeratorId: 'width', denominatorId: 'height' },
      },
    ],
    images: [],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
  const asset: SelectedAsset = {
    selectionId: 'char',
    subjectId: 'A',
    assetId: 'c',
    revision: 1,
    runId: 'r',
    decisionRevision: 1,
    fileId: 'f',
    kind: 'character',
    draft: character,
  };
  const change: SceneChange = {
    id: 'width',
    selectionId: 'char',
    kind: 'character_value',
    fieldId: 'width',
    value: { state: 'value', value: 3 },
    reason: '이번 작업',
  };
  expect(applySceneChanges([asset], [change]).errors.join()).toContain('비율도');
  expect(
    applySceneChanges(
      [asset],
      [change, { ...change, id: 'ratio', fieldId: 'ratio', value: { state: 'value', value: 1.5 } }],
    ).errors,
  ).toEqual([]);
});
