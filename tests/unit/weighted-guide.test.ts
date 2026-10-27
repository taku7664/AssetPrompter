import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  compileWeightedGuide,
  inspectWeights,
  weightedGuideSchema,
  type WeightedGuide,
} from '../../src/core/weighted-guide.ts';
import { WeightedGuideStore } from '../../server/weighted-guides.ts';

function draft(): WeightedGuide {
  return {
    schemaVersion: 1,
    id: 'guide',
    name: '동작과 카메라',
    kind: 'pose_composition',
    text: '  {{standing}}, [from above]\n1.3::holding hands::  ',
    target: '인물 A와 인물 B',
    supplement: 'A의 왼손으로 B의 오른손을 잡음. 두 사람 모두 바닥에 섬.',
    references: [],
  };
}

it('괄호·수치 구간의 원문 범위와 공백을 보존한다', () => {
  const text = draft().text;
  const result = inspectWeights(text);
  expect(result.errors).toEqual([]);
  expect(result.text).toBe(text);
  expect(result.scopes.map((s) => text.slice(s.contentStart, s.contentEnd))).toEqual([
    '{standing}',
    'standing',
    'from above',
    'holding hands',
  ]);
  expect(result.scopes.at(-1)?.value).toBe(1.3);
});

it('::는 열린 괄호도 모두 닫으며 혼합 구간을 임의로 재배열하지 않는다', () => {
  expect(inspectWeights('{{{{rain ::').errors).toEqual([]);
  expect(inspectWeights('{a [b} c]').errors).toEqual([]);
  expect(inspectWeights('1.5::{rain}::, 0.5::coat::').errors).toEqual([]);
});

it('닫지 않은 구간·빈 구간·잘못된 수치·수치 구간 중첩을 알린다', () => {
  for (const text of [
    '{{rain}',
    'coat]',
    '{}',
    '1.3::::',
    'NaN::rain::',
    '1e3::rain::',
    '1.2::a 2::b::',
  ])
    expect(inspectWeights(text).errors.length, text).toBeGreaterThan(0);
  expect(inspectWeights(`${'9'.repeat(400)}::rain::`).errors.length).toBeGreaterThan(0);
});

it('0과 음수를 잘라내거나 제외 명령으로 바꾸지 않는다', () => {
  const value = { ...draft(), text: '0::lineart::, -1.5::monochrome::' };
  const output = compileWeightedGuide(value, new Set());
  expect(output.ok).toBe(true);
  expect(output.analysis?.warnings).toHaveLength(2);
  expect(output.prompt).toContain(value.text);
  expect(output.prompt).toContain('약화는 제외가 아니며');
});

it('근거 파일과 대상·분량을 검사하되 긴 원문을 자르지 않는다', () => {
  const value = {
    ...draft(),
    references: [{ id: 'ref', fileId: 'image', region: '동작과 카메라만' }],
  };
  const missing = compileWeightedGuide(value, new Set());
  expect(missing.ok).toBe(false);
  const output = compileWeightedGuide(value, new Set(['image']), 5);
  expect(output.ok).toBe(false);
  expect(output.prompt).toContain(value.text);
  expect(output.prompt).toContain(value.supplement);
  expect(output.prompt).not.toContain('image');
  expect(compileWeightedGuide({ ...draft(), target: '' }, new Set()).ok).toBe(false);
  expect(weightedGuideSchema.safeParse({ ...draft(), kind: 'character' }).success).toBe(false);
});

it('실제 저장소를 다시 열어도 원문·근거·과거 버전을 보존하고 충돌 저장은 막는다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'weighted-guide-'));
  const path = join(dir, 'guides.sqlite');
  let store = new WeightedGuideStore(path);
  try {
    const first = {
      ...draft(),
      text: '  {미완성\r\n🙂  ',
      references: [{ id: 'r', fileId: 'f', region: '손 위치' }],
    };
    expect(store.save(first, 0)?.revision).toBe(1);
    expect(store.save(draft(), 0)).toBeNull();
    expect(store.save(draft(), 1)?.revision).toBe(2);
    store.close();
    store = new WeightedGuideStore(path);
    expect(store.load(first.id, 1)?.draft).toEqual(first);
    expect(store.load(first.id)?.draft).toEqual(draft());
    expect(store.versions(first.id)).toHaveLength(2);
    expect(store.list()).toHaveLength(1);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
