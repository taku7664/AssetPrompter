import { expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  compileWeightedGuide,
  inspectWeightedGuide,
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
    propHandling: 'none',
    references: [],
  };
}

it('포즈는 지정 인원수를 따르고 소품 처리를 고르기 전에는 제출하지 않는다', () => {
  const value = {
    ...draft(),
    references: [{ id: 'source', fileId: 'source.png', region: '왼쪽 두 사람' }],
  };
  const files = new Set(['source.png']);
  const output = compileWeightedGuide(value, files);
  expect(output.ok).toBe(true);
  expect(output.prompt).toContain('지정 인물이 여러 명이면 원본과 같은 인원수로');
  expect(output.prompt).not.toContain('지정 인물 한 명을');
  expect(output.prompt).toContain('소품을 새로 추가하지 마세요');
  expect(output.prompt).not.toContain('필요할 때만 남기세요');
  expect(output.prompt).toContain('의상·얼굴·표정·색 태그는 그리지 말고 무시하세요');
  expect(output.prompt).toContain('관절 쪽으로 조금씩 가늘어지는');
  expect(output.prompt).toContain('화면 기준은 첨부한 레퍼런스 이미지 전체');
  expect(output.prompt).toContain('적용 대상에 적힌 순서대로 화면 왼쪽 인물부터');
  expect(output.prompt).toContain('세로 중심선과 눈높이의 가로선');
  const keep = compileWeightedGuide({ ...value, propHandling: 'keep' }, files);
  expect(keep.prompt).toContain('손에 든 소품은 남기세요');
  const unchosen = { ...value } as Partial<WeightedGuide>;
  delete unchosen.propHandling;
  const blocked = compileWeightedGuide(unchosen, files);
  expect(blocked.ok).toBe(false);
  expect(blocked.errors.join()).toContain('소품');
  // 저장본과 장면 조합 검사는 소품 선택이 없어도 기존 가이드를 막지 않습니다.
  expect(inspectWeightedGuide(unchosen, files).ok).toBe(true);
});

it('표정은 얼굴 기준 시선과 특정 인물이 아닌 중립 얼굴을 지정한다', () => {
  const output = compileWeightedGuide(
    {
      ...draft(),
      kind: 'expression',
      target: '인물 A',
      text: 'half-closed eyes, closed smile',
      references: [{ id: 'source', fileId: 'source.png', region: '왼쪽 두 번째 얼굴' }],
    },
    new Set(['source.png']),
  );
  expect(output.ok).toBe(true);
  expect(output.prompt).toContain('시선은 카메라가 아니라 얼굴을 기준으로');
  expect(output.prompt).toContain('적용 대상(인물 A)은 이 표정을 나중에 적용할 인물의 이름');
  expect(output.prompt).toContain('특정 인물이 아닌 표정 재현용 중립 얼굴 하나');
  expect(output.prompt).toContain('같은 방향으로 함께 기울어 있으면 얼굴 전체의 기울기');
  expect(output.prompt).toContain('감정 이름 태그는 원본에서 보이는 형태를 확인하는 참고로만');
  expect(output.prompt).toContain('1을 보통으로 둔 상대 강도');
  expect(output.prompt).not.toContain('GPT');
  expect(output.prompt).toContain('눈동자와 입 안은 어두운 회색');
  expect(output.prompt).not.toContain('한 가지 톤');
});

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
  const value = {
    ...draft(),
    text: '0::lineart::, -1.5::monochrome::',
    references: [{ id: 'source', fileId: 'source.png', region: '선과 색' }],
  };
  const output = compileWeightedGuide(value, new Set(['source.png']));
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
  expect(output.prompt).toContain(`[관계·범위 보완]\n${value.supplement}`);
  // 스타일은 같은 칸을 그림체 설명으로 씁니다. 저장 형식은 그대로이고 제목만 다릅니다.
  const style = compileWeightedGuide(
    { ...value, kind: 'style', propHandling: undefined, supplement: '선은 거칠고 채색은 평면' },
    new Set(['image']),
  );
  expect(style.prompt).toContain('[그림체 설명]\n선은 거칠고 채색은 평면');
  expect(style.prompt).not.toContain('[관계·범위 보완]');
  expect(output.prompt).not.toContain('image');
  expect(compileWeightedGuide({ ...draft(), target: '' }, new Set()).ok).toBe(false);
  expect(weightedGuideSchema.safeParse({ ...draft(), kind: 'character' }).success).toBe(false);
});

it('태그가 없는 초안은 저장하되 제출 요청문 검사는 통과하지 않는다', () => {
  const value = {
    ...draft(),
    text: '   ',
    references: [{ id: 'ref', fileId: 'image', region: '동작과 카메라만' }],
  };
  expect(weightedGuideSchema.safeParse(value).success).toBe(true);
  expect(inspectWeightedGuide(value, new Set(['image'])).errors).toContain(
    '기준 이미지에서 확인한 태그를 적으세요.',
  );
  expect(compileWeightedGuide(value, new Set(['image'])).ok).toBe(false);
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
