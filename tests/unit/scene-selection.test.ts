import { completeBodyFixture } from '../character-fixture.ts';
import { acceptedGuideFixture } from '../guide-fixture.ts';
import { expect, it } from 'vitest';
import { CharacterStore } from '../../server/characters.ts';
import { CostumeStore } from '../../server/costumes.ts';
import { WeightedGuideStore } from '../../server/weighted-guides.ts';
import { resolveSceneSelection } from '../../server/scene-selection.ts';
import { sceneSchema, type Scene } from '../../src/core/scene.ts';
import type { Costume } from '../../src/core/costume.ts';
import { compileScene } from '../../server/scene-compiler.ts';
import { newCharacterProduction } from '../../src/core/character-production.ts';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  type CharacterField,
} from '../../src/core/character.ts';
import { characterExport } from '../../src/core/character-export.ts';
import { sceneSources } from '../../server/scene-sources.ts';
import { SceneStore } from '../../server/scenes.ts';

it('원본 시험은 미채택 버전을 명시적으로 선택하고 결과 파일·누락·모드 혼합을 차단한다', () => {
  const s = setup();
  const scenes = new SceneStore(':memory:');
  const stores = { ...s.stores, scenes };
  try {
    const a = s.add('original-costume');
    const draft = structuredClone(a.draft);
    draft.panels[0].componentIds = [];
    s.stores.costumes.save(draft, 1);
    const character = newCharacterProduction({
      schemaVersion: 1,
      id: 'original-character',
      name: '원본 인물',
      sections: [...CHARACTER_SECTIONS],
      fields: [],
      images: [],
      options: { ...CHARACTER_OUTPUT_DEFAULTS },
    });
    character.character.images = [{ id: 'face', fileId: source, role: '왼쪽 볼', ignore: '의상' }];
    character.character.fields = [
      {
        id: 'scar',
        section: '고유 특징',
        label: '흉터',
        scope: '왼쪽 볼',
        unit: '',
        original: { state: 'value', value: '세로 흉터' },
        evidence: [{ imageId: 'face', region: '왼쪽 볼' }],
        candidates: [],
        acceptedId: null,
        included: true,
        required: true,
        critical: true,
        delivery: 'both',
        rangeMode: 'range',
        chosenValue: null,
        unresolvedAction: '',
        derived: null,
      },
    ];
    s.stores.characters.save(character, 0);
    s.scene.mode = 'original_trial';
    s.scene.originalAssets = [
      {
        id: 'original-coat',
        kind: 'costume',
        subjectId: 'A',
        assetId: draft.id,
        revision: 2,
        confirmedOriginals: true,
        references: [{ imageId: 'source', role: '외투 형태만', ignore: '얼굴·체형' }],
      },
      {
        id: 'original-face',
        kind: 'character',
        subjectId: 'A',
        assetId: character.character.id,
        revision: 1,
        confirmedOriginals: true,
        references: [{ imageId: 'face', role: '얼굴·체형', ignore: '의상' }],
      },
    ];
    const result = compileScene(s.scene, stores, files);
    expect(result.errors).toEqual([]);
    expect(result.prompt).toContain('원본 시험');
    expect(result.prompt).toContain('이미지 1 왼쪽 볼');
    expect(result.prompt).not.toContain('검수된');
    expect(result.prompt).not.toContain('3열×2행');
    expect(result.images).toHaveLength(1);
    expect(result.images[0].role).toContain('외투 형태만');
    expect(result.images[0].role).toContain('얼굴·체형');
    scenes.save(s.scene, 0);
    const run = scenes.prepare(s.scene.id, 1, s.stores, files);
    expect(run.snapshot.mode).toBe('original_trial');
    expect(scenes.retry(run.id).mode).toBe('original_trial');
    expect(run.images.map((i) => i.fileId)).toEqual([source]);
    expect(
      characterExport(
        run,
        'prepared',
        new Map([[source, 'data:image/png;base64,AAAA']]),
        '원본 시험 · ',
      ),
    ).toContain('<h1>원본 시험 · 준비한 제출 자료');
    expect(s.stores.costumes.decisions(a.run.id)).toHaveLength(1);
    expect(compileScene(s.scene, stores, new Set()).ok).toBe(false);
    s.scene.originalAssets[0].confirmedOriginals = false;
    expect(compileScene(s.scene, stores, files).ok).toBe(false);
    s.scene.originalAssets[0].confirmedOriginals = true;
    s.scene.mode = 'accepted';
    expect(compileScene(s.scene, stores, files).ok).toBe(false);
    s.scene.mode = 'original_trial';
    s.scene.assets = [a.pick];
    expect(compileScene(s.scene, stores, files).ok).toBe(false);
    s.scene.assets = [];
    s.scene.originalAssets[0].references[0].imageId = 'unknown';
    expect(compileScene(s.scene, stores, files).ok).toBe(false);
    s.scene.originalAssets[0].references[0].imageId = 'source';
    draft.references[0].fileId = candidate;
    s.stores.costumes.save(draft, 2);
    s.scene.originalAssets[0].revision = 3;
    expect(compileScene(s.scene, stores, files).errors.join()).toContain('생성 결과로 기록');
    s.scene.originalAssets[0].revision = 2;
    scenes.submit(
      run.id,
      { prompt: run.prompt, fileIds: [source], service: '기능 검사', model: '', note: '' },
      files,
    );
    expect(
      characterExport(
        scenes.run(run.id)!,
        'submitted',
        new Map([[source, 'data:image/png;base64,AAAA']]),
        '원본 시험 · ',
      ),
    ).toContain('<h1>원본 시험 · 기록한 실제 제출 자료');
    scenes.outcome(
      run.id,
      { status: 'images', fileIds: [source], note: '원본 파일 재등록을 차단하는 모의 검사' },
      files,
    );
    expect(compileScene(s.scene, stores, files).errors.join()).toContain('생성 결과로 기록');
  } finally {
    scenes.close();
    s.close();
  }
});

it('저장 버전별로 선택 가능 여부를 반환하고 검수 변경과 파일 누락을 반영한다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.stores.costumes.save({ ...a.draft, name: '새 초안' }, 1);
    const list = sceneSources(s.stores, (id) => files.has(id));
    expect(list.assets).toHaveLength(2);
    const accepted = list.assets.find((row) => row.revision === 1)!;
    expect(accepted.selection).toEqual({
      kind: 'costume',
      assetId: 'coat',
      revision: 1,
      runId: a.run.id,
      decisionRevision: 1,
    });
    expect(accepted.fileId).toBe(candidate);
    expect(accepted.draft).toEqual(a.draft);
    expect(list.assets.find((row) => row.revision === 2)?.reasons.join()).toContain(
      '생성 기록이 없습니다',
    );
    expect(
      sceneSources(s.stores, () => false).assets.find((row) => row.revision === 1)?.selection,
    ).toBeNull();
    s.stores.costumes.review(a.run.id, a.review, 1);
    const stale = sceneSources(s.stores, (id) => files.has(id)).assets.find(
      (row) => row.revision === 1,
    )!;
    expect(stale.selection).toBeNull();
    expect(stale.reasons.join()).toContain('검수가 바뀌었습니다');
    s.stores.costumes.decide(
      a.run.id,
      { status: 'rejected', reviewRevision: 2, reason: '재검수' },
      1,
    );
    expect(
      sceneSources(s.stores, (id) => files.has(id))
        .assets.find((row) => row.revision === 1)
        ?.reasons.join(),
    ).toContain('채택이 아닙니다');
  } finally {
    s.close();
  }
});

it('가이드 목록은 과거 원문과 오류·누락 근거를 버전별로 반환한다', () => {
  const s = setup();
  try {
    const draft = {
      schemaVersion: 1,
      id: 'guide',
      name: '원래 가이드',
      kind: 'style',
      text: ' {{watercolor}}\n',
      target: '장면 전체',
      supplement: '',
      references: [{ id: 'r', fileId: source, region: '채색' }],
    };
    s.stores.guides.save(draft, 0);
    s.stores.guides.save({ ...draft, text: '{unfinished' }, 1);
    const list = sceneSources(s.stores, (id) => files.has(id));
    expect(list.guides.map((row) => row.revision)).toEqual([2, 1]);
    expect(list.guides[1].draft.text).toBe(draft.text);
    expect(list.guides[1].reasons).toEqual(['채택한 기준 이미지가 없습니다.']);
    expect(list.guides[0].reasons.join()).toContain('닫히지');
    expect(sceneSources(s.stores, () => false).guides[1].reasons.join()).toContain('근거 파일');
    expect(s.stores.guides.load('guide', 1)?.draft.text).toBe(draft.text);
  } finally {
    s.close();
  }
});

it('캐릭터 채택부터 최종 장면까지 연결하고 제작 지시를 제외하며 이미지 번호를 다시 매긴다', () => {
  const s = setup();
  const characterFile = `${'c'.repeat(64)}.png`;
  const allFiles = new Set([...files, characterFile]);
  try {
    const costume = s.add('coat');
    s.scene.assets.push(costume.pick);
    const field: CharacterField = {
      id: 'scar',
      section: '고유 특징',
      label: '흉터',
      scope: '왼쪽 볼',
      unit: '',
      original: { state: 'value', value: '세로 흉터' },
      evidence: [{ imageId: 'source', region: '왼쪽 볼' }],
      candidates: [],
      acceptedId: null,
      included: true,
      required: true,
      critical: true,
      delivery: 'both',
      rangeMode: 'range',
      chosenValue: null,
      unresolvedAction: '',
      derived: null,
    };
    const draft = newCharacterProduction({
      schemaVersion: 1,
      id: 'character',
      name: '인물',
      sections: [...CHARACTER_SECTIONS],
      fields: [
        field,
        {
          ...field,
          id: 'production',
          label: '제작 지시',
          scope: '제작',
          section: '출력',
          original: { state: 'value', value: '제작 전용 4면도 문구' },
          delivery: 'text',
        },
      ],
      images: [{ id: 'source', fileId: source, role: '원본', ignore: '' }],
      options: { ...CHARACTER_OUTPUT_DEFAULTS },
    });
    completeBodyFixture(draft);
    s.stores.characters.save(draft, 0);
    const prepared = s.stores.characters.prepareRun('character', 1, allFiles);
    expect(prepared.error).toBeUndefined();
    const run = prepared.run!;
    s.stores.characters.recordSubmission(
      run.id,
      { prompt: run.prompt, fileIds: [source], service: '모의 검사', model: '', note: '' },
      allFiles,
    );
    s.stores.characters.recordOutcome(
      run.id,
      { status: 'images', fileIds: [characterFile], note: '' },
      allFiles,
    );
    expect(
      s.stores.characters.saveReview(
        run.id,
        {
          candidateFileId: characterFile,
          referenceFileIds: [source],
          items: s.stores.characters.reviewTargets(run.id)!.map((t) => ({
            id: t.id,
            requirementId: t.id,
            label: t.label,
            target: t.target,
            region: '기능 검사',
            observation: '이미지 품질 근거가 아닌 모의 일치',
            verdict: 'match',
            inputConfirmed: true,
          })),
          note: '모의 검수',
        },
        0,
      ).error,
    ).toBeUndefined();
    expect(
      s.stores.characters.saveDecision(
        run.id,
        { status: 'accepted', reviewRevision: 1, reason: '모의 채택' },
        0,
      ).error,
    ).toBeUndefined();
    s.scene.assets.push({
      id: 'char',
      kind: 'character',
      subjectId: 'A',
      assetId: 'character',
      revision: 1,
      runId: run.id,
      decisionRevision: 1,
    });
    const catalogCharacter = sceneSources(s.stores, (id) => allFiles.has(id)).assets.find(
      (row) => row.kind === 'character',
    );
    expect(catalogCharacter?.selection?.assetId).toBe('character');
    expect(catalogCharacter?.draft).toEqual(draft);
    expect(catalogCharacter?.fileId).toBe(characterFile);
    s.scene.imageOrder = [costume.pick.id, 'char'];
    const result = compileScene(s.scene, s.stores, allFiles);
    expect(result.errors).toEqual([]);
    expect(result.sourceMap.map((entry) => entry.text).join('\n')).toBe(result.prompt);
    expect(result.sourceMap.some((entry) => entry.source.includes('캐릭터 character v1'))).toBe(
      true,
    );
    expect(result.sourceMap.some((entry) => entry.source.includes(candidate))).toBe(true);
    expect(result.images.map((i) => i.fileId)).toEqual([candidate, characterFile]);
    expect(result.prompt).toContain('이미지 2의 검수된 흉터');
    expect(result.prompt).not.toContain('제작 전용');
    expect(result.reviewTargets.some((t) => t.target.includes('제작 전용'))).toBe(false);
    expect(
      result.reviewTargets.find((t) => t.id === JSON.stringify(['character', 'char', 'scar']))
        ?.target,
    ).toContain('이미지 2의 검수된 흉터');
    expect(new Set(result.reviewTargets.map((t) => t.id)).size).toBe(result.reviewTargets.length);
    expect(
      result.report.some((r) => r.conditionId === 'production' && r.status === 'excluded'),
    ).toBe(true);
    expect(s.stores.characters.load('character', 1)?.draft).toEqual(draft);
    expect(compileScene(s.scene, s.stores, allFiles)).toEqual(result);
    const data = 'data:image/png;base64,AAAA';
    const exported = {
      id: 'scene-run',
      revision: 1,
      prompt: result.prompt,
      images: result.images,
      submission: null,
    };
    const html = characterExport(
      exported,
      'prepared',
      new Map([
        [candidate, data],
        [characterFile, data],
      ]),
    );
    expect(html.indexOf(`01-${candidate}`)).toBeLessThan(html.indexOf(`02-${characterFile}`));
    expect(() => characterExport(exported, 'prepared', new Map())).toThrow('내보내기를 취소');
    s.scene.changes = [
      {
        id: 'change-scar',
        selectionId: 'char',
        kind: 'character_value',
        fieldId: 'scar',
        value: { state: 'value', value: '가로 흉터' },
        reason: '이번 장면의 변경',
      },
    ];
    const changed = compileScene(s.scene, s.stores, allFiles);
    expect(changed.ok).toBe(true);
    expect(changed.prompt).toContain('가로 흉터');
    expect(changed.prompt).not.toContain('세로 흉터');
    expect(changed.prompt).not.toContain('이미지 2의 검수된 흉터');
    expect(
      changed.reviewTargets.find((t) => t.id === JSON.stringify(['character', 'char', 'scar']))
        ?.target,
    ).toContain('가로 흉터');
    expect(s.stores.characters.load('character', 1)?.draft).toEqual(draft);
    s.scene.changes.push({ ...s.scene.changes[0], id: 'duplicate-change' });
    expect(compileScene(s.scene, s.stores, allFiles).prompt).toBe('');
  } finally {
    s.close();
  }
});

it('같은 파일의 역할을 합치고 가중치 원문·관계를 보존하며 분량 초과를 숨기지 않는다', () => {
  const s = setup();
  try {
    const a = s.add('coat-a'),
      b = s.add('coat-b');
    s.scene.assets.push(a.pick, { ...b.pick, subjectId: 'B' });
    const text = '  {{standing}}, [from above]\n1.3::holding hands::  ';
    s.stores.guides.save(
      acceptedGuideFixture(
        {
          schemaVersion: 1,
          id: 'g',
          name: '동작',
          kind: 'pose_composition',
          text,
          target: '인물 A와 인물 B',
          supplement: '바닥에 접지',
          references: [{ id: 'evidence', fileId: source, region: '동작만' }],
        },
        candidate,
      ),
      0,
    );
    s.scene.guides.push({
      id: 'guide',
      guideId: 'g',
      revision: 1,
      subjectIds: ['A', 'B'],
      sceneWide: false,
      reviewed: true,
    });
    s.scene.relations.push({
      id: 'hands',
      subjectId: 'A',
      targetId: 'B',
      action: '잡는다',
      subjectPart: '왼손',
      targetPart: '오른손',
    });
    const result = compileScene(s.scene, s.stores, files, 10);
    expect(result.ok).toBe(false);
    expect(result.errors.join()).toContain('분량 기준');
    expect(result.prompt).toContain(text);
    expect(
      result.reviewTargets.find((t) => t.id === JSON.stringify(['guide', 'guide']))?.target,
    ).toBe(`이미지 1의 포즈·구도 기준과 비교\n${text}\n바닥에 접지`);
    expect(
      result.reviewTargets.find((t) => t.id === JSON.stringify(['relation', 'hands']))?.target,
    ).toContain('오른손');
    expect(result.prompt.match(/가중치 문법:/g)).toHaveLength(1);
    expect(result.prompt).toContain('[관계·범위 보완]\n바닥에 접지');
    // 대상은 이름으로만 부릅니다. 내부 식별자는 요청문·역할·검수 목표 어디에도 싣지 않습니다.
    expect(result.prompt).toContain('인물 A의 왼손 → 인물 B의 오른손: 잡는다');
    expect(result.prompt).not.toMatch(/인물 [AB] \(/);
    for (const row of result.reviewTargets)
      expect(`${row.label} ${row.target}`).not.toMatch(/\([AB]\)/);
    // 이름으로만 구분하므로 같은 이름의 대상이 둘이면 제출을 막고 고칠 방법을 알려 줍니다.
    const sameName = structuredClone(s.scene);
    sameName.subjects[1].name = ' 인물 A ';
    const blocked = compileScene(sameName, s.stores, files);
    expect(blocked.ok).toBe(false);
    expect(blocked.prompt).toBe('');
    expect(blocked.errors.join()).toContain('대상 이름이 겹칩니다: 인물 A');
    expect(result.images).toHaveLength(1);
    expect(result.images[0].role).toContain('인물 A');
    expect(result.images[0].role).toContain('인물 B');
    expect(result.images[0].role).toContain('자세·카메라 시점·화면 배치');
    expect(result.prompt).toContain('채택한 기준 이미지: 이미지 1');
    expect(result.images.some((i) => i.fileId === source)).toBe(false);
    s.scene.imageOrder = [a.pick.id];
    expect(compileScene(s.scene, s.stores, files).prompt).toBe('');
  } finally {
    s.close();
  }
});

it('스타일 가이드의 설명 문장은 장면 요청문에 그림체 설명으로 싣는다', () => {
  const s = setup();
  try {
    const a = s.add('coat-a');
    s.scene.assets.push(a.pick);
    const description =
      '선은 연필로 그은 것처럼 결이 거칠다. 평면 채색 위에 청회색 그림자만 얹는다.';
    s.stores.guides.save(
      acceptedGuideFixture(
        {
          schemaVersion: 1,
          id: 'look',
          name: '그림체',
          kind: 'style',
          text: 'flat_color',
          target: '장면 전체',
          supplement: description,
          references: [{ id: 'evidence', fileId: source, region: '선과 채색' }],
        },
        candidate,
      ),
      0,
    );
    s.scene.guides.push({
      id: 'style',
      guideId: 'look',
      revision: 1,
      subjectIds: [],
      sceneWide: true,
      reviewed: true,
    });
    const result = compileScene(s.scene, s.stores, files);
    expect(result.errors).toEqual([]);
    expect(result.prompt).toContain(`flat_color\n[그림체 설명]\n${description}`);
    expect(result.prompt).not.toContain('[관계·범위 보완]');
    // 검수 목표에도 같은 문장이 남아, 결과를 이 설명과 대조하게 됩니다.
    expect(
      result.reviewTargets.find((t) => t.id === JSON.stringify(['guide', 'style']))?.target,
    ).toContain(description);
  } finally {
    s.close();
  }
});

const source = `${'a'.repeat(64)}.png`;
const candidate = `${'b'.repeat(64)}.png`;
const files = new Set([source, candidate]);
it('포즈 가이드를 자산보다 먼저 첨부해도 역할과 가이드 번호를 함께 갱신한다', () => {
  const s = setup();
  const poseFile = `${'c'.repeat(64)}.png`;
  const available = new Set([...files, poseFile]);
  try {
    const costume = s.add('pose-order-costume');
    s.scene.assets.push(costume.pick);
    s.stores.guides.save(
      acceptedGuideFixture(
        {
          schemaVersion: 1,
          id: 'pose-order-guide',
          name: '포즈 사진',
          kind: 'pose_composition',
          text: '왼팔 들기',
          target: '인물 A',
          supplement: '',
          references: [{ id: 'source', fileId: source, region: '관절' }],
        },
        poseFile,
      ),
      0,
    );
    s.scene.guides.push({
      id: 'pose-pick',
      guideId: 'pose-order-guide',
      revision: 1,
      subjectIds: [],
      sceneWide: true,
      reviewed: true,
    });
    s.scene.referenceOrder = ['pose-pick', costume.pick.id];
    const result = compileScene(s.scene, s.stores, available);
    expect(result.errors).toEqual([]);
    expect(result.images.map((image) => image.fileId)).toEqual([poseFile, candidate]);
    expect(result.images[0].ignore).toContain('얼굴 정체성·머리카락 형태·체형·의상');
    expect(result.prompt).toContain(
      '이미지 1: 장면 전체의 자세·카메라 시점·화면 배치 기준. 적용하지 않을 내용: 장면 전체의 이 참조 역할에서 참조 인물의 얼굴 정체성·머리카락 형태·체형·의상.',
    );
    expect(
      result.reviewTargets.find((target) => target.id === '["guide","pose-pick"]')?.target,
    ).toContain('이미지 1의 포즈·구도 기준');
    expect(result.prompt).toContain('채택한 기준 이미지: 이미지 1');
    expect(result.prompt).not.toContain('가중치 문법:');
    expect(result.prompt).toContain('이미지 2: 인물 A의 의상');
    expect(result.sourceMap.map((entry) => entry.text).join('\n')).toBe(result.prompt);
    s.scene.referenceOrder = [costume.pick.id];
    expect(compileScene(s.scene, s.stores, available).errors.join()).toContain('참조 첨부 순서');
  } finally {
    s.close();
  }
});
function setup() {
  const stores = {
    characters: new CharacterStore(':memory:'),
    costumes: new CostumeStore(':memory:'),
    guides: new WeightedGuideStore(':memory:'),
  };
  const close = () => {
    stores.characters.close();
    stores.costumes.close();
    stores.guides.close();
  };
  const scene: Scene = {
    schemaVersion: 1,
    id: 'scene',
    name: '장면',
    goal: '두 인물의 인사',
    subjects: [
      { id: 'A', name: '인물 A' },
      { id: 'B', name: '인물 B' },
    ],
    assets: [],
    guides: [],
    relations: [],
  };
  const add = (id: string, exclusions: Costume['exclusions'] = []) => {
    const draft: Costume = {
      schemaVersion: 1,
      id,
      name: id,
      references: [{ id: 'source', fileId: source, useFor: '의상' }],
      components: [{ id: 'coat', name: '외투' }],
      constraints: [],
      exclusions,
      unknowns: [],
      panels: ['앞', '뒤', '허리', '팔', '다리', '상세'].map((title) => ({
        title,
        componentIds: ['coat'],
        unknownIds: [],
      })),
    };
    stores.costumes.save(draft, 0);
    const run = stores.costumes.prepare(id, 1, files);
    stores.costumes.submit(
      run.id,
      { prompt: run.prompt, fileIds: [source], service: '기능 검사', model: '', note: '' },
      files,
    );
    stores.costumes.outcome(run.id, { status: 'images', fileIds: [candidate], note: '' }, files);
    const review = {
      candidateFileId: candidate,
      note: '모의 기록이며 실제 품질 검수 아님',
      items: stores.costumes.targets(run.id)!.map((t) => ({
        ...t,
        input: 'present' as const,
        verdict: 'match' as const,
        region: '기능 검사',
        observation: '모의 일치',
      })),
    };
    stores.costumes.review(run.id, review, 0);
    stores.costumes.decide(
      run.id,
      { status: 'accepted', reviewRevision: 1, reason: '모의 채택' },
      0,
    );
    const pick: Scene['assets'][number] = {
      id: `pick-${id}`,
      kind: 'costume',
      subjectId: 'A',
      assetId: id,
      revision: 1,
      runId: run.id,
      decisionRevision: 1,
    };
    return { draft, run, review, pick };
  };
  return { stores, close, scene, add };
}

it('정확한 채택 버전과 후보를 읽고 최신 자산으로 자동 교체하지 않는다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.scene.assets.push(a.pick);
    s.stores.costumes.save({ ...a.draft, name: '나중 수정' }, 1);
    const before = JSON.stringify(s.scene);
    const result = resolveSceneSelection(s.scene, s.stores, files);
    expect(result.ok).toBe(true);
    expect(result.assets[0].draft).toEqual(a.draft);
    expect(result.assets[0].fileId).toBe(candidate);
    expect(JSON.stringify(s.scene)).toBe(before);
    expect(
      resolveSceneSelection(
        { ...s.scene, assets: [a.pick, { ...a.pick, id: 'duplicate' }] },
        s.stores,
        files,
      ).errors.join(),
    ).toContain('중복 선택');
    expect(
      sceneSchema.safeParse({
        ...s.scene,
        assets: [{ ...a.pick, fileId: candidate, status: 'accepted' }],
      }).success,
    ).toBe(false);
  } finally {
    s.close();
  }
});

it('버전 바꿔치기·채택 결과 파일 누락·반려·오래된 판정을 막는다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.scene.assets.push(a.pick);
    expect(
      resolveSceneSelection({ ...s.scene, assets: [{ ...a.pick, revision: 2 }] }, s.stores, files)
        .ok,
    ).toBe(false);
    expect(resolveSceneSelection(s.scene, s.stores, new Set([source])).ok).toBe(false);
    s.stores.costumes.decide(
      a.run.id,
      { status: 'rejected', reviewRevision: 1, reason: '다시 검토' },
      1,
    );
    const result = resolveSceneSelection(s.scene, s.stores, files);
    expect(result.ok).toBe(false);
    expect(result.assets).toEqual([]);
  } finally {
    s.close();
  }
});

it('채택 후 새 검수가 생기면 기존 채택을 그대로 재사용하지 않는다', () => {
  const s = setup();
  try {
    const a = s.add('coat');
    s.scene.assets.push(a.pick);
    s.stores.costumes.review(a.run.id, a.review, 1);
    expect(resolveSceneSelection(s.scene, s.stores, files).errors.join()).toContain(
      '검수가 바뀌었습니다',
    );
  } finally {
    s.close();
  }
});

it('배타 의상은 같은 인물에서만 충돌하고 관계의 두 대상을 유지한다', () => {
  const s = setup();
  try {
    const b = s.add('coat-b');
    const a = s.add('coat-a', [
      { componentId: 'coat', incompatibleAssetId: 'coat-b', reason: '교체형 외투' },
    ]);
    s.scene.assets.push(a.pick, b.pick);
    expect(resolveSceneSelection(s.scene, s.stores, files).errors.join()).toContain('교체형 외투');
    s.scene.assets[1].subjectId = 'B';
    s.scene.relations.push({
      id: 'hands',
      subjectId: 'A',
      targetId: 'B',
      subjectPart: '자신의 왼손',
      targetPart: '자신의 오른손',
      action: '잡는다',
    });
    const result = resolveSceneSelection(s.scene, s.stores, files);
    expect(result.ok).toBe(true);
    expect(result.scene.relations[0].targetPart).toBe('자신의 오른손');
    s.scene.relations[0].targetId = 'missing';
    expect(resolveSceneSelection(s.scene, s.stores, files).ok).toBe(false);
  } finally {
    s.close();
  }
});

it('가이드 버전·확인 상태·적용 대상·근거 파일을 검사하고 원문은 보존한다', () => {
  const s = setup();
  try {
    const draft = {
      schemaVersion: 1,
      id: 'guide',
      name: '가이드',
      kind: 'pose_composition',
      text: ' {{standing}}\n[blush] ',
      target: 'A',
      supplement: '왼손',
      references: [{ id: 'r', fileId: source, region: '동작' }],
    };
    s.stores.guides.save(acceptedGuideFixture(draft, candidate), 0);
    s.scene.guides.push({
      id: 'g',
      guideId: 'guide',
      revision: 1,
      sceneWide: false,
      subjectIds: ['A'],
      reviewed: false,
    });
    expect(resolveSceneSelection(s.scene, s.stores, files).errors.join()).toContain('내용을 확인');
    s.scene.guides[0].reviewed = true;
    s.stores.guides.save({ ...draft, text: 'new' }, 1);
    expect(resolveSceneSelection(s.scene, s.stores, files).guides[0].draft.text).toBe(draft.text);
    expect(resolveSceneSelection(s.scene, s.stores, new Set()).ok).toBe(false);
    s.scene.guides[0].subjectIds = ['missing'];
    expect(resolveSceneSelection(s.scene, s.stores, files).ok).toBe(false);
  } finally {
    s.close();
  }
});
