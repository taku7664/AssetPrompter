import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  ORIGINAL_DIRECTIONS,
  type OriginalDirection,
} from '../src/core/character.ts';
import { NATURAL_COMPLETION_LABEL } from '../src/core/character-baseline.ts';
import {
  characterProductionSchema,
  newCharacterProduction,
  type CharacterProduction,
} from '../src/core/character-production.ts';
import {
  characterExtractionPrompt,
  extractionDirections,
  missingBodyExtractionAspects,
  parseCharacterExtraction,
} from '../src/core/character-extraction.ts';
import { costumeSchema, syncCostumePanels, type Costume } from '../src/core/costume.ts';
import {
  applyCostumeExtraction,
  costumeExtractionPrompt,
  parseCostumeExtraction,
} from '../src/core/costume-extraction.ts';
import {
  guideDefinitionKey,
  supplementLabel,
  weightedGuideSchema,
  type WeightedGuide,
} from '../src/core/weighted-guide.ts';
import {
  guideTagApplication,
  guideTagPrompt,
  readGuideTagResponse,
} from '../src/core/guide-tags.ts';
import { sceneSchema, type Scene } from '../src/core/scene.ts';
import { turnaroundSchema, type Turnaround } from '../src/core/turnaround.ts';
import { PLACEMENT_SIDES, placementIssue, type Placement } from '../src/core/placement.ts';
import type { SceneSources } from '../src/core/scene-sources.ts';
import type { CharacterRun } from '../src/core/character-runs.ts';
import { HELP } from './help.ts';

/**
 * 화면 없이 같은 작업을 하도록 로컬 서버 API를 호출합니다.
 * 검증·저장·요청문 조립은 서버가 맡고, 화면에만 있던 편집 동작만 여기서 다시 구현합니다.
 */
export type CliIo = { url: string };
export class CliError extends Error {}

const KINDS = {
  character: {
    path: 'characters',
    preview: 'characters/preview',
    run: 'character-runs',
    schema: characterProductionSchema,
    label: '캐릭터',
  },
  costume: {
    path: 'costumes',
    preview: 'costume-preview',
    run: 'costume-runs',
    schema: costumeSchema,
    label: '의상',
  },
  guide: {
    path: 'guides',
    preview: 'guide-preview',
    run: null,
    schema: weightedGuideSchema,
    label: '가이드',
  },
  scene: {
    path: 'scenes',
    preview: 'scene-preview',
    run: 'scene-runs',
    schema: sceneSchema,
    label: '장면',
  },
  turnaround: {
    path: 'turnarounds',
    preview: 'turnaround-preview',
    run: null,
    schema: turnaroundSchema,
    label: '기본 4면도',
  },
} as const;
type Kind = keyof typeof KINDS;
type RunKind = 'character' | 'costume' | 'scene';
type Draft = Record<string, unknown>;
type Saved<T = Draft> = { draft: T; revision: number };
type Run = Omit<CharacterRun, 'characterId'> & {
  characterId?: string;
  costumeId?: string;
  sceneId?: string;
  reviewTargets?: { id: string; label: string; target: string }[];
};
type Review = { revision: number; candidateFileId: string };
type Decision = { revision: number; status: string };

type Args = { positional: string[]; flags: Map<string, string[]> };
function parseArgs(argv: string[]): Args {
  const positional: string[] = [];
  const flags = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const next = argv[i + 1];
    const value = next === undefined || next.startsWith('--') ? 'true' : argv[++i];
    flags.set(arg.slice(2), [...(flags.get(arg.slice(2)) ?? []), value]);
  }
  return { positional, flags };
}
const many = (args: Args, name: string) => args.flags.get(name) ?? [];
const one = (args: Args, name: string) => many(args, name).at(-1);
const has = (args: Args, name: string) => args.flags.has(name);
function need(args: Args, name: string) {
  const value = one(args, name);
  if (value === undefined || value === 'true') throw new CliError(`--${name} 값을 지정하세요.`);
  return value;
}
/** 긴 문구는 --name 대신 --name-file로 파일에서 읽을 수 있습니다. 파일 내용은 고치지 않습니다. */
async function text(args: Args, name: string) {
  const file = one(args, `${name}-file`);
  if (file) return readFile(resolve(file), 'utf8');
  return one(args, name);
}
/**
 * --side와 --opposite를 인물 기준 위치로 읽습니다. 화면의 위치 선택 칸과 같은 값입니다.
 * 한쪽 위치에서 --opposite를 생략하면 '반대쪽에는 없음'으로 봅니다. 원본에서 반대쪽을 볼 수 없었으면 unknown을 적습니다.
 */
function placementArg(args: Args): Placement {
  const side = need(args, 'side');
  if (!(PLACEMENT_SIDES as readonly string[]).includes(side))
    throw new CliError(
      `--side는 ${PLACEMENT_SIDES.join(', ')} 중 하나로 적으세요. 인물 자신의 몸 기준입니다: ${side}`,
    );
  const opposite = one(args, 'opposite');
  if (opposite !== undefined && opposite !== 'absent' && opposite !== 'unknown')
    throw new CliError(`--opposite는 absent 또는 unknown으로 적으세요: ${opposite}`);
  const oneSided = side === 'left' || side === 'right';
  const placement: Placement = {
    side: side as Placement['side'],
    ...(oneSided ? { opposite: opposite ?? 'absent' } : opposite ? { opposite } : {}),
  };
  const issue = placementIssue(placement);
  if (issue) throw new CliError(issue);
  return placement;
}
const PLACEMENT_NOTE =
  '좌우는 인물 자신의 몸 기준입니다. 인물의 오른쪽은 정면에서 화면 왼쪽입니다. 원본에서 반대쪽을 볼 수 없었다면 --opposite unknown으로 남기세요.';
function positional(args: Args, index: number, label: string) {
  const value = args.positional[index];
  if (!value) throw new CliError(`${label}을(를) 지정하세요. 사용법은 help를 보세요.`);
  return value;
}
function kindOf(value: string): Kind {
  if (!(value in KINDS))
    throw new CliError(`종류는 ${Object.keys(KINDS).join(', ')} 중 하나로 적으세요: ${value}`);
  return value as Kind;
}
function runKindOf(value: string): RunKind {
  const kind = kindOf(value);
  if (!KINDS[kind].run)
    throw new CliError(
      `${KINDS[kind].label}에는 제출 기록이 없습니다. 저장한 작업에서 바로 채택합니다.`,
    );
  return kind as RunKind;
}

async function call<T>(io: CliIo, path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${io.url}/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new CliError(
      `앱 서버(${io.url})에 연결하지 못했습니다. 저장소에서 npm run dev를 먼저 실행하거나 --url로 주소를 지정하세요.`,
    );
  }
  // 이전 버전 서버는 모르는 경로에 화면 HTML을 돌려주므로 성공으로 읽지 않습니다.
  if (!(response.headers.get('content-type') ?? '').includes('json'))
    throw new CliError(
      `서버가 이 요청(${path})을 처리하지 못했습니다. 실행 중인 서버가 현재 코드와 같은 버전인지 확인하세요.`,
    );
  const body = (await response.json()) as { error?: string } | null;
  if (!response.ok || (body && !Array.isArray(body) && typeof body.error === 'string'))
    throw new CliError(body?.error ?? `요청을 처리하지 못했습니다. (${response.status})`);
  return body as T;
}
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
/** 파일 바이트를 그대로 등록합니다. 크기·형식·내용을 바꾸지 않습니다. */
async function upload(io: CliIo, file: string) {
  const type = MIME[extname(file).toLowerCase()];
  if (!type) throw new CliError(`PNG·JPEG·WebP 파일만 등록할 수 있습니다: ${file}`);
  let bytes: Buffer;
  try {
    bytes = await readFile(resolve(file));
  } catch {
    throw new CliError(`이미지 파일을 읽지 못했습니다: ${file}`);
  }
  return call<{ fileId: string; name: string; width: number; height: number }>(io, '/images', {
    method: 'POST',
    headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(basename(file)) },
    body: new Uint8Array(bytes),
  });
}
async function download(io: CliIo, fileId: string, target: string) {
  const response = await fetch(`${io.url}/api/images/${encodeURIComponent(fileId)}`);
  if (!response.ok) throw new CliError(`이미지 파일을 찾지 못했습니다: ${fileId}`);
  await writeFile(target, new Uint8Array(await response.arrayBuffer()));
}

const draftId = (kind: Kind, draft: Draft) =>
  kind === 'character' ? (draft as CharacterProduction).character.id : String(draft.id);
const draftName = (kind: Kind, draft: Draft) =>
  kind === 'character' ? (draft as CharacterProduction).character.name : String(draft.name);
async function load<T = Draft>(io: CliIo, kind: Kind, id: string, revision?: string) {
  return call<Saved<T>>(
    io,
    `/${KINDS[kind].path}/${encodeURIComponent(id)}${revision ? `?revision=${encodeURIComponent(revision)}` : ''}`,
  );
}
async function latestRevision(io: CliIo, kind: Kind, id: string) {
  try {
    return (await load(io, kind, id)).revision;
  } catch {
    return 0;
  }
}
async function save(io: CliIo, kind: Kind, draft: Draft, revision: number) {
  const saved = await call<Saved>(io, `/${KINDS[kind].path}`, post({ draft, revision }));
  return {
    kind,
    id: draftId(kind, saved.draft),
    name: draftName(kind, saved.draft),
    revision: saved.revision,
  };
}
/** 최신 저장본을 읽어 한 가지를 바꾸고 새 버전으로 저장합니다. */
async function mutate<T>(
  io: CliIo,
  kind: Kind,
  id: string,
  edit: (draft: T) => void | Promise<void>,
) {
  const saved = await load<T>(io, kind, id);
  await edit(saved.draft);
  return save(io, kind, saved.draft as Draft, saved.revision);
}
async function preview(io: CliIo, kind: Kind, draft: Draft, maxCharacters?: string) {
  return call<Record<string, unknown> & { ok: boolean; errors: string[]; prompt: string }>(
    io,
    `/${KINDS[kind].preview}`,
    post(
      kind === 'scene'
        ? { draft }
        : { draft, ...(maxCharacters ? { maxCharacters: Number(maxCharacters) } : {}) },
    ),
  );
}

async function findRun(io: CliIo, kind: RunKind, runId: string) {
  if (kind === 'costume') {
    const found = await call<{
      run: Run;
      targets: { id: string; target: string }[] | null;
      reviews: Review[];
      decisions: Decision[];
    }>(io, `/costume-runs/${encodeURIComponent(runId)}`);
    return { ...found, ownerId: found.run.costumeId! };
  }
  if (kind === 'scene') {
    const run = await call<Run>(io, `/scene-runs/${encodeURIComponent(runId)}`);
    return {
      run,
      ownerId: run.sceneId!,
      targets: run.reviewTargets ?? [],
      reviews: await call<Review[]>(io, `/scene-runs/${encodeURIComponent(runId)}/reviews`),
      decisions: await call<Decision[]>(io, `/scene-runs/${encodeURIComponent(runId)}/decisions`),
    };
  }
  // 캐릭터 제출 기록은 작업별 목록으로만 조회할 수 있어 저장한 작업을 차례로 찾습니다.
  for (const item of await call<{ id: string }[]>(io, '/characters')) {
    const run = (await call<Run[]>(io, `/characters/${encodeURIComponent(item.id)}/runs`)).find(
      (entry) => entry.id === runId,
    );
    if (run)
      return {
        run,
        ownerId: item.id,
        targets: await call<{ id: string; label: string; target: string }[]>(
          io,
          `/character-runs/${encodeURIComponent(runId)}/review-targets`,
        ),
        reviews: await call<Review[]>(io, `/character-runs/${encodeURIComponent(runId)}/reviews`),
        decisions: await call<Decision[]>(
          io,
          `/character-runs/${encodeURIComponent(runId)}/decisions`,
        ),
      };
  }
  throw new CliError(`캐릭터 제출 기록을 찾지 못했습니다: ${runId}`);
}
/** 의상은 시트마다 요청문이 따로 있어 제출 당시 버전으로 다시 조립해 가져옵니다. */
async function sheetPrompts(io: CliIo, kind: RunKind, run: Run, ownerId: string) {
  if (kind !== 'costume') return [];
  const saved = await load<Costume>(io, 'costume', ownerId, String(run.revision));
  if (saved.draft.schemaVersion !== 2) return [];
  return ((await preview(io, 'costume', saved.draft as Draft)).sheetPrompts as string[]) ?? [];
}
async function writeAttachments(
  io: CliIo,
  dir: string,
  images: { number: number; fileId: string }[],
) {
  await mkdir(dir, { recursive: true });
  const files = [];
  for (const image of images) {
    const file = join(
      dir,
      `${String(image.number).padStart(2, '0')}.${image.fileId.split('.').at(-1)}`,
    );
    await download(io, image.fileId, file);
    files.push({ ...image, file });
  }
  return files;
}

const RETRY_NOTE =
  '생성 결과는 매번 달라집니다. 조건과 다르면 반려하고 retry로 같은 입력을 새 작업으로 열어 다시 시도하세요. 결과에 맞춰 원래 목표를 낮추지 마세요.';
const GENERATE_NOTE =
  '이 명령은 이미지를 만들지 않습니다. prompt 파일의 문구를 고치지 말고, 번호 순서대로 이미지를 함께 외부 이미지 도구에 넣어 생성하세요. 이미지 도구를 쓸 수 없으면 이 폴더를 사람에게 넘겨 생성을 부탁하세요.';

async function characterCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '캐릭터 명령');
  if (action === 'new') {
    const files = many(args, 'image');
    const roles = many(args, 'role');
    const ignores = many(args, 'ignore');
    const directions = many(args, 'direction');
    if (!files.length) throw new CliError('--image로 원본 이미지를 하나 이상 지정하세요.');
    if (directions.length && directions.length !== files.length)
      throw new CliError('--direction은 이미지마다 하나씩 --image와 같은 순서로 적으세요.');
    for (const direction of directions)
      if (!(ORIGINAL_DIRECTIONS as readonly string[]).includes(direction))
        throw new CliError(
          `--direction은 ${ORIGINAL_DIRECTIONS.join(', ')} 중 하나입니다: ${direction}`,
        );
    if (roles.length !== files.length)
      throw new CliError(
        '이미지마다 --role로 사용할 특징을 적으세요. (--image와 같은 순서, 같은 개수)',
      );
    const images = [];
    for (const [index, file] of files.entries())
      images.push({
        id: randomUUID(),
        fileId: (await upload(io, file)).fileId,
        role: roles[index],
        ignore: ignores[index] ?? '',
        ...(directions[index] ? { direction: directions[index] as OriginalDirection } : {}),
      });
    const draft = newCharacterProduction({
      schemaVersion: 1,
      id: randomUUID(),
      name: need(args, 'name'),
      sections: [...CHARACTER_SECTIONS],
      fields: [],
      images,
      options: { ...CHARACTER_OUTPUT_DEFAULTS },
    });
    return {
      ...(await save(io, 'character', draft as Draft, 0)),
      next: [
        'character extraction-prompt <id> --dir <폴더>로 판독 요청문과 원본을 받으세요.',
        '체형 조건이 없으면 제출 준비가 막힙니다.',
      ],
    };
  }
  const id = positional(args, 2, '캐릭터 작업 ID');
  if (action === 'extraction-prompt') {
    const { draft } = await load<CharacterProduction>(io, 'character', id);
    const prompt = characterExtractionPrompt(draft.character);
    const images = draft.character.images.map((image, index) => ({
      number: index + 1,
      fileId: image.fileId,
      role: image.role,
    }));
    const dir = one(args, 'dir');
    if (!dir) return { prompt, images };
    const files = await writeAttachments(io, resolve(dir), images);
    await writeFile(join(resolve(dir), 'prompt.txt'), prompt, 'utf8');
    return {
      promptFile: join(resolve(dir), 'prompt.txt'),
      images: files,
      next: [
        '이미지 생성 요청이 아니라 판독 요청입니다. prompt.txt와 번호 순서의 이미지를 판독 서비스에 그대로 넣으세요.',
        '받은 JSON 원문을 파일로 저장한 뒤 character extraction-apply <id> --response <파일>로 검토하세요.',
      ],
    };
  }
  if (action === 'extraction-apply') {
    const raw = await readFile(resolve(need(args, 'response')), 'utf8');
    const saved = await load<CharacterProduction>(io, 'character', id);
    const fields = parseCharacterExtraction(raw, saved.draft.character);
    const missing = missingBodyExtractionAspects(fields);
    const review = fields.map((field) => ({
      section: field.section,
      label: field.label,
      scope: field.scope,
      value: field.original,
      evidence: field.evidence.map((entry) => entry.region),
      ...(field.measurementRule ? { measurementRule: field.measurementRule } : {}),
    }));
    // 허용 오차는 판독 응답에 없으므로 앱이 채운 값을 검토 단계에서 알립니다.
    const toleranceNote = fields.some((field) => field.measurementRule)
      ? [
          '수치 항목의 tolerance·maxPanelSpread는 판독 응답에 없으면 앱이 채웁니다(범위 안이면 통과, 패널 간 편차는 범위의 폭까지). 더 엄격하게 검수하려면 적용한 뒤 get → 파일 수정 → put으로 고치세요.',
        ]
      : [];
    if (missing.length)
      throw new CliError(
        `체형 항목이 빠졌습니다: ${missing.join(', ')}. 판독 응답에 각 항목을 추가해 다시 받으세요. 보이지 않으면 unknown과 이유가 있어야 합니다.`,
      );
    if (!has(args, 'reviewed'))
      return {
        saved: false,
        fields: review,
        next: [
          '아직 저장하지 않았습니다. 위 조건을 원본 이미지와 대조하세요.',
          '등신·외곽 비율·측면 굴곡을 대조했고 보이지 않는 부위를 관찰 사실로 적지 않았다면 --reviewed를 붙여 다시 실행하세요.',
          ...toleranceNote,
        ],
      };
    const request = characterExtractionPrompt(saved.draft.character);
    // 응답이 적은 관찰 방향을, 방향을 아직 적지 않은 원본에만 옮깁니다. 검토를 마친 뒤의 동작입니다.
    const observed = extractionDirections(raw, saved.draft.character);
    const moved: string[] = [];
    for (const [index, image] of saved.draft.character.images.entries())
      if (!image.direction && observed[image.id]) {
        image.direction = observed[image.id];
        moved.push(`이미지 ${index + 1}: ${observed[image.id]}`);
      }
    saved.draft.character.fields.push(...fields.map((field) => ({ ...field, id: randomUUID() })));
    saved.draft.character.extractionHistory = [
      ...(saved.draft.character.extractionHistory ?? []),
      {
        request,
        raw,
        reviewedAt: new Date().toISOString(),
        imageIds: saved.draft.character.images.map((image) => image.id),
      },
    ];
    return {
      ...(await save(io, 'character', saved.draft as Draft, saved.revision)),
      added: review.length,
      ...(moved.length ? { directions: moved } : {}),
      next: [
        'preview character <id>로 요청문과 오류를 확인하세요.',
        ...(moved.length
          ? [
              '응답이 적은 관찰 방향을 원본의 방향으로 적었습니다. 원본에 없는 시점은 원본 일치가 아니라 다른 시점과 이어지는지로 검수합니다. 방향이 틀렸으면 get → 파일 수정 → put으로 고치세요.',
            ]
          : []),
      ],
    };
  }
  if (action === 'feature') {
    const label = need(args, 'label');
    const value = need(args, 'value');
    const placement = has(args, 'side') ? placementArg(args) : undefined;
    return {
      ...(await mutate<CharacterProduction>(io, 'character', id, (draft) => {
        if (draft.character.fields.some((f) => f.label === label))
          throw new CliError(`같은 이름의 항목이 이미 있습니다: ${label}`);
        const regions = many(args, 'evidence');
        // 고유 특징은 원본의 어느 영역에서 본 것인지 연결해야 제출할 수 있습니다.
        if (!regions.length)
          throw new CliError(
            '--evidence <원본에서 본 영역>을 지정하세요. 원본이 여러 장이면 --evidence-image <번호>도 적으세요.',
          );
        const evidence = regions.map((region, index) => {
          const image =
            draft.character.images[Number(many(args, 'evidence-image')[index] ?? 1) - 1];
          if (!image) throw new CliError('--evidence-image 번호에 해당하는 원본이 없습니다.');
          return { imageId: image.id, region };
        });
        // 화면의 "새 특징" 추가와 같은 항목입니다.
        draft.character.fields.push({
          id: randomUUID(),
          section: '고유 특징',
          label,
          scope: '공통',
          unit: '',
          original: { state: 'value', value },
          evidence,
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
      })),
      next: [
        ...(placement ? [PLACEMENT_NOTE] : []),
        'preview character <id>로 시점별 문장을 확인하세요. 위치를 정한 특징은 검수 목표에도 시점마다 한 항목씩 생깁니다.',
      ],
    };
  }
  if (action === 'field') {
    const label = need(args, 'label');
    const natural = has(args, 'natural') || has(args, 'no-natural');
    const side = has(args, 'side') || has(args, 'no-side');
    if (has(args, 'natural') && has(args, 'no-natural'))
      throw new CliError('--natural과 --no-natural은 함께 쓸 수 없습니다.');
    if (has(args, 'side') && has(args, 'no-side'))
      throw new CliError('--side와 --no-side는 함께 쓸 수 없습니다.');
    if (!natural && !side)
      throw new CliError(
        '--natural, --no-natural, --side <위치>, --no-side 중 바꿀 것을 지정하세요.',
      );
    const placement = has(args, 'side') ? placementArg(args) : undefined;
    return {
      ...(await mutate<CharacterProduction>(io, 'character', id, (draft) => {
        const found = draft.character.fields.filter((f) => f.id === label || f.label === label);
        if (found.length !== 1)
          throw new CliError(
            `항목을 하나로 정하지 못했습니다: ${label}. 등록한 항목: ${draft.character.fields.map((f) => f.label).join(', ')}`,
          );
        // 화면의 "보이지 않는 부분을 생성기가 자연스럽게 보완"과 같은 값입니다.
        if (natural) found[0].naturalCompletion = has(args, 'natural');
        if (placement) found[0].placement = placement;
        else if (has(args, 'no-side')) delete found[0].placement;
      })),
      next: [
        ...(natural
          ? [
              '보완을 맡긴 항목은 원본에서 확인한 사실이 아닙니다. 검수에서는 원본 일치 대신 네 시점의 연결과 자연스러움을 봅니다.',
            ]
          : []),
        ...(placement ? [PLACEMENT_NOTE] : []),
        '요청문이 바뀌었으므로 run prepare character <id>부터 다시 제출하세요.',
      ],
    };
  }
  throw new CliError(`알 수 없는 캐릭터 명령입니다: ${action}`);
}

/** 화면과 같이 구성품마다 앞면·뒷면 칸을 한 쌍씩 유지합니다. */
const syncPanels = syncCostumePanels;
function componentId(draft: Costume, nameOrId: string) {
  const found = draft.components.find((c) => c.id === nameOrId || c.name === nameOrId);
  if (!found)
    throw new CliError(
      `구성품을 찾지 못했습니다: ${nameOrId}. 등록한 구성품: ${draft.components.map((c) => c.name).join(', ') || '없음'}`,
    );
  return found.id;
}
async function costumeCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '의상 명령');
  if (action === 'new') {
    const files = many(args, 'image');
    const uses = many(args, 'use');
    if (!files.length) throw new CliError('--image로 원본 이미지를 하나 이상 지정하세요.');
    const draft: Costume = {
      schemaVersion: 2,
      sheetCapacity: 6,
      emptyBack: 'omit',
      id: randomUUID(),
      name: need(args, 'name'),
      references: [],
      components: many(args, 'component').map((name) => ({ id: randomUUID(), name })),
      constraints: [],
      exclusions: [],
      unknowns: [],
      panels: [],
    };
    for (const [index, file] of files.entries())
      draft.references.push({
        id: randomUUID(),
        fileId: (await upload(io, file)).fileId,
        useFor: uses[index] ?? '의상 전체',
      });
    syncPanels(draft);
    return {
      ...(await save(io, 'costume', draft as Draft, 0)),
      components: draft.components.map((c) => c.name),
      next: [
        'costume extraction-prompt <id> --dir <폴더>로 구성품·좌우·보이지 않는 부분을 읽어 달라는 판독 요청을 받을 수 있습니다. 직접 적으려면 costume side, costume unknown을 쓰세요.',
        '원본에서 확인되지 않는 면은 costume unknown <id> --component <이름> --reason "뒷면 ..."으로 남기세요. 뒷면 자료가 없다고 남긴 구성품은 시트에 앞면 한 칸만 그립니다.',
        'preview costume <id>로 시트별 요청문을 확인하세요.',
      ],
    };
  }
  const id = positional(args, 2, '의상 작업 ID');
  if (action === 'extraction-prompt') {
    const { draft } = await load<Costume>(io, 'costume', id);
    const prompt = costumeExtractionPrompt(draft);
    const images = draft.references.map((reference, index) => ({
      number: index + 1,
      fileId: reference.fileId,
      role: reference.useFor,
    }));
    const dir = one(args, 'dir');
    if (!dir) return { prompt, images };
    const files = await writeAttachments(io, resolve(dir), images);
    await writeFile(join(resolve(dir), 'prompt.txt'), prompt, 'utf8');
    return {
      promptFile: join(resolve(dir), 'prompt.txt'),
      images: files,
      next: [
        '이미지 생성 요청이 아니라 판독 요청입니다. prompt.txt와 번호 순서의 이미지를 판독 서비스에 그대로 넣으세요.',
        '받은 JSON 원문을 파일로 저장한 뒤 costume extraction-apply <id> --response <파일>로 검토하세요.',
      ],
    };
  }
  if (action === 'extraction-apply') {
    const raw = await readFile(resolve(need(args, 'response')), 'utf8');
    const saved = await load<Costume>(io, 'costume', id);
    let applied: ReturnType<typeof applyCostumeExtraction>;
    try {
      applied = applyCostumeExtraction(saved.draft, parseCostumeExtraction(raw, saved.draft), {
        skip: many(args, 'skip'),
        skipHidden: many(args, 'skip-hidden'),
        newId: randomUUID,
      });
    } catch (error) {
      throw new CliError((error as Error).message);
    }
    const { review } = applied;
    if (!review.components.length)
      throw new CliError('넣을 구성품이 없습니다. --skip으로 모두 뺐는지 확인하세요.');
    if (!has(args, 'reviewed'))
      return {
        saved: false,
        review,
        next: [
          '아직 저장하지 않았습니다. 구성품 이름, 좌우(sides), 뒷면이 보이지 않는 구성품(backs), 보이지 않는 부분(hidden)을 원본 이미지와 대조하세요. 판독 모델이 읽은 값이며 앱이 확인한 사실이 아닙니다.',
          '쓰지 않을 구성품은 --skip <이름>으로, 넣지 않을 hidden 문장은 --skip-hidden <문장>으로 빼세요. hidden 문장은 생성 요청문에 그대로 실리므로 쓰지 않을 물건의 이름이 든 문장과 사소한 가림은 빼는 편이 좋습니다. 맞으면 --reviewed를 붙여 다시 실행하세요.',
          PLACEMENT_NOTE,
        ],
      };
    return {
      ...(await save(io, 'costume', applied.draft as Draft, saved.revision)),
      review,
      next: [
        'backs의 구성품은 뒷면을 그리지 않고 앞면 한 칸만 둡니다. 뒷면을 생성기에 맡기려면 get → 파일 수정 → put으로 해당 미확정의 naturalCompletion을 true로 바꾸세요.',
        'hidden의 부분은 생성기가 보이지 않는 범위만 자연스럽게 보완합니다. 보완한 모습은 원본에서 확인한 사실이 아닙니다.',
        'preview costume <id>로 시트별 요청문을 확인하세요.',
      ],
    };
  }
  if (action === 'component')
    return mutate<Costume>(io, 'costume', id, (draft) => {
      for (const name of many(args, 'add')) draft.components.push({ id: randomUUID(), name });
      for (const name of many(args, 'remove')) {
        const target = componentId(draft, name);
        draft.components = draft.components.filter((c) => c.id !== target);
      }
      syncPanels(draft);
    });
  if (action === 'unknown')
    return mutate<Costume>(io, 'costume', id, (draft) => {
      draft.unknowns.push({
        id: randomUUID(),
        targetId: componentId(draft, need(args, 'component')),
        reason: need(args, 'reason'),
        action: one(args, 'action') === 'block' ? 'block' : 'do-not-infer',
        naturalCompletion: has(args, 'natural'),
      });
    });
  if (action === 'side') {
    // 구성품 하나의 좌우 조건은 하나뿐이므로 있으면 고치고 없으면 만듭니다. 화면의 구성품 위치 칸과 같습니다.
    const clear = has(args, 'clear');
    const placement = clear ? undefined : placementArg(args);
    const source = z
      .enum(['observed', 'specified', 'inferred'])
      .parse(one(args, 'source') ?? 'specified');
    return {
      ...(await mutate<Costume>(io, 'costume', id, (draft) => {
        const targetId = componentId(draft, need(args, 'component'));
        const index = draft.constraints.findIndex(
          (c) => c.targetId === targetId && c.value.kind === 'side',
        );
        if (!placement) {
          if (index >= 0) draft.constraints.splice(index, 1);
          return;
        }
        const evidence = many(args, 'evidence').map((region, i) => ({
          referenceId: draft.references[Number(many(args, 'evidence-image')[i] ?? 1) - 1]?.id ?? '',
          region,
        }));
        const next = {
          id: index >= 0 ? draft.constraints[index].id : randomUUID(),
          targetId,
          value: { kind: 'side' as const, ...placement },
          source,
          evidence,
          accepted: has(args, 'accepted'),
          included: true,
          required: has(args, 'required'),
        };
        if (index >= 0) draft.constraints[index] = next;
        else draft.constraints.push(next);
      })),
      next: [
        PLACEMENT_NOTE,
        '의상 시트는 구성품의 앞·뒤만 그려 좌우가 그림에 남지 않습니다. 이 조건은 글로 장면 조합까지 이어집니다.',
      ],
    };
  }
  if (action === 'constraint') {
    const value = costumeSchema.shape.constraints.element.shape.value.parse(
      JSON.parse(need(args, 'value')),
    );
    const source = z
      .enum(['observed', 'specified', 'inferred'])
      .parse(one(args, 'source') ?? 'specified');
    return mutate<Costume>(io, 'costume', id, (draft) => {
      const evidence = many(args, 'evidence').map((region, index) => ({
        referenceId:
          draft.references[Number(many(args, 'evidence-image')[index] ?? 1) - 1]?.id ?? '',
        region,
      }));
      if ('otherId' in value) value.otherId = componentId(draft, value.otherId);
      draft.constraints.push({
        id: randomUUID(),
        targetId: componentId(draft, need(args, 'component')),
        value,
        source,
        evidence,
        accepted: has(args, 'accepted'),
        included: true,
        required: has(args, 'required'),
      });
    });
  }
  if (action === 'sheet') {
    // 뒷면 자료가 없는 구성품의 뒷면 칸을 뺄지(omit), '자료 없음' 칸으로 둘지(label) 고릅니다.
    const emptyBack = z.enum(['omit', 'label']).parse(need(args, 'empty-back'));
    return {
      ...(await mutate<Costume>(io, 'costume', id, (draft) => {
        if (draft.schemaVersion !== 2)
          throw new CliError('여섯 패널 방식의 이전 의상에는 쓸 수 없습니다.');
        if (emptyBack === 'omit') draft.emptyBack = 'omit';
        else delete draft.emptyBack;
      })),
      next: [
        'preview costume <id>로 시트별 요청문의 칸 배치를 확인하세요. 배치를 바꾸면 검수 목표도 함께 바뀝니다.',
      ],
    };
  }
  if (action === 'panel')
    return mutate<Costume>(io, 'costume', id, (draft) => {
      const index =
        draft.components.findIndex((c) => c.id === componentId(draft, need(args, 'component'))) *
          2 +
        (need(args, 'side') === 'back' ? 1 : 0);
      draft.panels[index].title = need(args, 'title');
    });
  throw new CliError(`알 수 없는 의상 명령입니다: ${action}`);
}

const GUIDE_KINDS = { pose: 'pose_composition', style: 'style', expression: 'expression' } as const;
/** 제작 조건이 바뀌면 화면과 같이 이전 채택을 풉니다. */
/** 기본 4면도는 의상·캐릭터 기준을 받지 않으므로 한쪽에만 있는 것의 위치를 여기에 따로 적습니다. */
async function turnaroundCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '4면도 명령');
  const id = positional(args, 2, '4면도 작업 ID');
  if (action !== 'placement') throw new CliError(`알 수 없는 4면도 명령입니다: ${action}`);
  const remove = one(args, 'remove');
  const placement = remove ? undefined : placementArg(args);
  return {
    ...(await mutate<Turnaround>(io, 'turnaround', id, (draft) => {
      const name = remove ?? need(args, 'name');
      const rest = (draft.placements ?? []).filter((item) => item.name !== name);
      if (remove && rest.length === (draft.placements ?? []).length)
        throw new CliError(`위치 항목을 찾지 못했습니다: ${name}`);
      // 같은 이름을 다시 넣으면 위치만 고칩니다.
      if (placement) rest.push({ id: randomUUID(), name, placement });
      if (rest.length) draft.placements = rest;
      else delete draft.placements;
    })),
    next: [
      PLACEMENT_NOTE,
      'preview turnaround <id>로 [좌우 위치] 구역의 시점별 문장을 확인하세요. 기본 4면도에는 검수 기록이 없으므로 받은 그림은 이 문장과 직접 대조하세요.',
    ],
  };
}

async function mutateGuide(
  io: CliIo,
  id: string,
  edit: (draft: WeightedGuide) => void | Promise<void>,
) {
  return mutate<WeightedGuide>(io, 'guide', id, async (draft) => {
    const before = guideDefinitionKey(draft);
    await edit(draft);
    if (guideDefinitionKey(draft) !== before) delete draft.acceptedCandidateId;
  });
}
function candidateAt(draft: WeightedGuide, number: string) {
  const candidate = draft.candidates?.[Number(number) - 1];
  if (!candidate)
    throw new CliError(
      `결과 ${number}번이 없습니다. 등록한 결과는 ${draft.candidates?.length ?? 0}개입니다.`,
    );
  return candidate;
}
function referenceAt(draft: WeightedGuide, number: string) {
  const reference = draft.references[Number(number) - 1];
  if (!reference)
    throw new CliError(
      `레퍼런스 ${number}번이 없습니다. 등록한 레퍼런스는 ${draft.references.length}개입니다.`,
    );
  return reference;
}
async function guideCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '가이드 명령');
  if (action === 'new') {
    const kind = GUIDE_KINDS[need(args, 'kind') as keyof typeof GUIDE_KINDS];
    if (!kind) throw new CliError('--kind는 pose, style, expression 중 하나로 적으세요.');
    const files = many(args, 'image');
    const regions = many(args, 'region');
    const draft: WeightedGuide = {
      schemaVersion: 1,
      id: randomUUID(),
      name: need(args, 'name'),
      kind,
      text: (await text(args, 'text')) ?? '',
      target: one(args, 'target') ?? '',
      supplement: (await text(args, 'supplement')) ?? '',
      references: [],
      candidates: [],
    };
    const prop = one(args, 'prop');
    if (prop) draft.propHandling = weightedGuideSchema.shape.propHandling.unwrap().parse(prop);
    for (const [index, file] of files.entries())
      draft.references.push({
        id: randomUUID(),
        fileId: (await upload(io, file)).fileId,
        region: regions[index] ?? '',
      });
    return {
      ...(await save(io, 'guide', draft as Draft, 0)),
      next: [
        '태그를 아직 적지 않았다면 guide tag-prompt <id> --dir <폴더>로 태그 판독 요청문을 받으세요.',
        'preview guide <id>로 요청문과 남은 오류를 확인하세요.',
        '원본을 그대로 기준으로 쓰려면 guide candidate <id> --use-reference 1, 새로 만들었다면 --image <결과 파일>로 등록하세요.',
      ],
    };
  }
  const id = positional(args, 2, '가이드 작업 ID');
  if (action === 'tag-prompt') {
    const { draft } = await load<WeightedGuide>(io, 'guide', id);
    const number = one(args, 'reference') ?? '1';
    const reference = referenceAt(draft, number);
    const image = { number: 1, fileId: reference.fileId };
    const name = `01.${reference.fileId.split('.').at(-1)}`;
    // 가이드 화면의 "레퍼런스에서 태그 판독 받기"와 같은 문구를 씁니다.
    const scope = one(args, 'scope');
    const prompt = guideTagPrompt(draft, Number(number) - 1, {
      name,
      ...(scope === undefined ? {} : { scope }),
      ignore: one(args, 'ignore') ?? '',
    });
    const next = [
      '이미지 생성 요청이 아니라 판독 요청입니다. prompt.txt와 이미지를 판독 서비스에 그대로 넣으세요.',
      `받은 응답 원문을 파일로 저장한 뒤 guide tag-apply <id> --response <파일>로 검토하세요. 태그는 가이드 원문에, ${draft.kind === 'style' ? '그림체 설명 문장' : '[notes]의 좌우·위치·관계 설명'}은 ‘${supplementLabel(draft.kind)}’에 들어갑니다.`,
      '응답을 가이드 원문에 통째로 붙이지 마세요. [그룹] 제목 줄의 대괄호가 약화 문법으로 읽혀 제출이 막힙니다.',
      '판독 결과는 틀릴 수 있습니다. 레퍼런스와 다른 태그는 적용한 뒤 guide set으로 지우고, 다시 판독을 요청해도 됩니다.',
    ];
    const dir = one(args, 'dir');
    if (!dir) return { prompt, images: [image], next };
    const files = await writeAttachments(io, resolve(dir), [image]);
    await writeFile(join(resolve(dir), 'prompt.txt'), prompt, 'utf8');
    return { promptFile: join(resolve(dir), 'prompt.txt'), images: files, next };
  }
  if (action === 'tag-apply') {
    const raw = await readFile(resolve(need(args, 'response')), 'utf8');
    const { draft } = await load<WeightedGuide>(io, 'guide', id);
    const reading = readGuideTagResponse(raw, draft.kind);
    const applied = guideTagApplication(reading, draft.kind, {
      includeUncertain: !has(args, 'skip-uncertain'),
    });
    const label = supplementLabel(draft.kind);
    if (!applied.text)
      throw new CliError(
        '응답에서 이 가이드에 넣을 태그를 찾지 못했습니다. 응답 원문과 가이드 종류를 확인하세요.',
      );
    const review = {
      text: applied.text,
      supplement: applied.supplement,
      supplementField: label,
      uncertain: reading.uncertain,
      notApplied: {
        ...(draft.kind === 'style' ? { notes: reading.notes } : {}),
        unknowns: reading.unknowns,
        unprocessed: reading.unprocessed,
      },
    };
    if (!has(args, 'reviewed'))
      return {
        saved: false,
        review,
        next: [
          '아직 저장하지 않았습니다. text와 supplement를 레퍼런스 이미지와 대조하세요. 판독 모델이 읽은 값이며 앱이 확인한 사실이 아닙니다.',
          ...(reading.uncertain.length
            ? [
                'uncertain은 판독 쪽이 표기나 그룹을 확신하지 못한 표현입니다. text에 포함돼 있습니다. 빼려면 --skip-uncertain을 붙이세요.',
              ]
            : []),
          ...(applied.supplement
            ? []
            : [`응답에 ‘${label}’에 넣을 문장이 없습니다. 이 칸은 바꾸지 않습니다.`]),
          '대조를 마쳤으면 --reviewed를 붙여 다시 실행하세요.',
        ],
      };
    const replaces =
      (draft.text.trim() && draft.text.trim() !== applied.text) ||
      (applied.supplement &&
        draft.supplement.trim() &&
        draft.supplement.trim() !== applied.supplement);
    if (replaces && !has(args, 'replace'))
      throw new CliError(
        `이미 적은 태그나 ‘${label}’이 있습니다. 판독 응답으로 바꾸려면 --replace를 붙이세요. 바꾸면 이전 채택이 풀립니다.`,
      );
    return {
      ...(await mutateGuide(io, id, (target) => {
        target.text = applied.text;
        if (applied.supplement) target.supplement = applied.supplement;
      })),
      applied: review,
      next: [
        'preview guide <id>로 요청문과 남은 오류를 확인하세요.',
        '레퍼런스와 다른 태그나 문장은 guide set <id> --text-file / --supplement-file로 고치세요.',
      ],
    };
  }
  if (action === 'set')
    return mutateGuide(io, id, async (draft) => {
      const name = one(args, 'name');
      const target = one(args, 'target');
      const body = await text(args, 'text');
      const supplement = await text(args, 'supplement');
      const prop = one(args, 'prop');
      if (name !== undefined) draft.name = name;
      if (target !== undefined) draft.target = target;
      if (body !== undefined) draft.text = body;
      if (supplement !== undefined) draft.supplement = supplement;
      if (prop !== undefined)
        draft.propHandling = weightedGuideSchema.shape.propHandling.unwrap().parse(prop);
      for (const [index, region] of many(args, 'region').entries())
        if (draft.references[index]) draft.references[index].region = region;
    });
  if (action === 'candidate')
    return mutateGuide(io, id, async (draft) => {
      draft.candidates ??= [];
      const reference = one(args, 'use-reference');
      const crop = one(args, 'crop-reference');
      if (reference) {
        const source = referenceAt(draft, reference);
        draft.candidates.push({
          id: randomUUID(),
          fileId: source.fileId,
          note: '',
          sourceReferenceId: source.id,
          definitionKey: guideDefinitionKey(draft),
        });
      }
      if (crop) {
        const source = referenceAt(draft, crop);
        const [left, top, width, height] = need(args, 'area').split(',').map(Number);
        const area = { left, top, width, height };
        const result = await call<{ fileId: string }>(
          io,
          '/guide-crop',
          post({ fileId: source.fileId, area }),
        );
        draft.candidates.push({
          id: randomUUID(),
          fileId: result.fileId,
          note: '',
          sourceReferenceId: source.id,
          crop: area,
          definitionKey: guideDefinitionKey(draft),
        });
      }
      const files = many(args, 'image');
      if (files.length && draft.kind === 'style')
        throw new CliError(
          '스타일은 새로 그린 이미지를 기준으로 등록할 수 없습니다. --use-reference나 --crop-reference로 원본에서 고르세요.',
        );
      for (const file of files)
        draft.candidates.push({
          id: randomUUID(),
          fileId: (await upload(io, file)).fileId,
          note: '',
          definitionKey: guideDefinitionKey(draft),
        });
      if (!reference && !crop && !files.length)
        throw new CliError('--use-reference, --crop-reference, --image 중 하나를 지정하세요.');
    });
  if (action === 'note')
    return mutateGuide(io, id, (draft) => {
      candidateAt(draft, need(args, 'candidate')).note = need(args, 'note');
    });
  if (action === 'accept')
    return {
      ...(await mutateGuide(io, id, (draft) => {
        const candidate = candidateAt(draft, need(args, 'candidate'));
        if (!candidate.note.trim())
          throw new CliError(
            '레퍼런스와 비교한 내용을 guide note로 먼저 적으세요. 비교 기록 없이는 채택할 수 없습니다.',
          );
        if (draft.kind === 'style' && !candidate.sourceReferenceId)
          throw new CliError('스타일은 원본에서 고른 이미지만 채택할 수 있습니다.');
        candidate.definitionKey = guideDefinitionKey(draft);
        draft.acceptedCandidateId = candidate.id;
      })),
      next: ['채택한 버전은 scene sources에서 선택 가능한 가이드로 보입니다.'],
    };
  if (action === 'unaccept')
    return mutateGuide(io, id, (draft) => {
      delete draft.acceptedCandidateId;
    });
  throw new CliError(`알 수 없는 가이드 명령입니다: ${action}`);
}

function subjectId(draft: Scene, nameOrId: string) {
  const found = draft.subjects.find((s) => s.id === nameOrId || s.name === nameOrId);
  if (!found)
    throw new CliError(
      `대상을 찾지 못했습니다: ${nameOrId}. 등록한 대상: ${draft.subjects.map((s) => s.name).join(', ') || '없음'}`,
    );
  return found.id;
}
async function sceneCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '장면 명령');
  if (action === 'sources') {
    const sources = await call<SceneSources>(io, '/scene-sources');
    // 저장할 때마다 버전이 늘어 목록이 길어집니다. 기본은 쓸 수 있는 버전과 가장 최근 버전만 보여 줍니다.
    const all = has(args, 'all');
    const recent = <T extends { revision: number; selectable: boolean }>(
      items: T[],
      key: (item: T) => string,
    ) =>
      all
        ? items
        : items.filter(
            (item) =>
              item.selectable ||
              item.revision ===
                Math.max(...items.filter((o) => key(o) === key(item)).map((o) => o.revision)),
          );
    return {
      assets: recent(
        sources.assets.map((a) => ({
          kind: a.kind,
          assetId: a.assetId,
          revision: a.revision,
          name: a.name,
          selectable: Boolean(a.selection),
          reasons: a.reasons,
        })),
        (a) => a.assetId,
      ),
      guides: recent(
        sources.guides.map((g) => ({
          guideId: g.guideId,
          revision: g.revision,
          name: g.draft.name,
          kind: g.draft.kind,
          selectable: g.reasons.length === 0,
          reasons: g.reasons,
        })),
        (g) => g.guideId,
      ),
      next: all ? [] : ['이전 버전까지 모두 보려면 scene sources --all을 쓰세요.'],
    };
  }
  if (action === 'new') {
    const draft: Scene = {
      schemaVersion: 1,
      id: randomUUID(),
      name: need(args, 'name'),
      goal: (await text(args, 'goal')) ?? '',
      subjects: many(args, 'subject').map((name) => ({ id: randomUUID(), name })),
      assets: [],
      guides: [],
      relations: [],
    };
    if (has(args, 'original-trial')) {
      draft.mode = 'original_trial';
      draft.originalAssets = [];
    }
    return {
      ...(await save(io, 'scene', draft as Draft, 0)),
      next: ['scene sources로 선택할 수 있는 자료와 선택할 수 없는 이유를 확인하세요.'],
    };
  }
  const id = positional(args, 2, '장면 작업 ID');
  if (action === 'set')
    return mutate<Scene>(io, 'scene', id, async (draft) => {
      const name = one(args, 'name');
      const goal = await text(args, 'goal');
      if (name !== undefined) draft.name = name;
      if (goal !== undefined) draft.goal = goal;
      for (const subject of many(args, 'subject'))
        draft.subjects.push({ id: randomUUID(), name: subject });
    });
  if (action === 'add-asset') {
    const sources = await call<SceneSources>(io, '/scene-sources');
    const assetId = need(args, 'asset');
    const revision = one(args, 'revision');
    const matches = sources.assets.filter(
      (a) => a.assetId === assetId && (!revision || a.revision === Number(revision)),
    );
    const source = matches.find((a) => a.selection) ?? matches[0];
    if (!source) throw new CliError(`저장한 캐릭터·의상 자료를 찾지 못했습니다: ${assetId}`);
    if (!source.selection)
      throw new CliError(
        `이 자료는 채택한 기준으로 선택할 수 없습니다: ${source.reasons.join(' / ') || '사유 없음'}\n원본만으로 시험하려면 scene new --original-trial로 만든 장면에서 scene add-original을 쓰세요.`,
      );
    return mutate<Scene>(io, 'scene', id, (draft) => {
      const selection = randomUUID();
      draft.assets.push({
        ...source.selection!,
        id: selection,
        subjectId: subjectId(draft, need(args, 'subject')),
      });
      draft.imageOrder?.push(selection);
      draft.referenceOrder?.push(selection);
    });
  }
  if (action === 'add-original') {
    const kind = z.enum(['character', 'costume']).parse(need(args, 'kind'));
    const saved = await load(io, kind, need(args, 'asset'), one(args, 'revision'));
    const references =
      kind === 'character'
        ? (saved.draft as CharacterProduction).character.images.map((i) => ({
            imageId: i.id,
            role: i.role,
            ignore: i.ignore,
          }))
        : (saved.draft as Costume).references.map((r) => ({
            imageId: r.id,
            role: r.useFor,
            ignore: '얼굴·체형·헤어',
          }));
    return mutate<Scene>(io, 'scene', id, (draft) => {
      if (draft.mode !== 'original_trial')
        throw new CliError(
          '원본 시험 장면이 아닙니다. scene new --original-trial로 새 장면을 만드세요.',
        );
      const selection = randomUUID();
      draft.originalAssets = [
        ...(draft.originalAssets ?? []),
        {
          id: selection,
          kind,
          assetId: need(args, 'asset'),
          revision: saved.revision,
          subjectId: subjectId(draft, need(args, 'subject')),
          confirmedOriginals: has(args, 'confirm-originals'),
          references,
        },
      ];
      draft.imageOrder?.push(selection);
    });
  }
  if (action === 'add-guide') {
    const sources = await call<SceneSources>(io, '/scene-sources');
    const guideId = need(args, 'guide');
    const revision = one(args, 'revision');
    const matches = sources.guides.filter(
      (g) => g.guideId === guideId && (!revision || g.revision === Number(revision)),
    );
    const source = matches.find((g) => !g.reasons.length) ?? matches[0];
    if (!source) throw new CliError(`저장한 가이드를 찾지 못했습니다: ${guideId}`);
    if (source.reasons.length)
      throw new CliError(`이 가이드는 선택할 수 없습니다: ${source.reasons.join(' / ')}`);
    return mutate<Scene>(io, 'scene', id, (draft) => {
      const selection = randomUUID();
      const subjects = many(args, 'subject').map((name) => subjectId(draft, name));
      // 이미 넣은 가이드는 버전만 바꿉니다. 재시도에서 고친 가이드로 갈아 끼울 때 중복 첨부를 막습니다.
      const existing = draft.guides.find((g) => g.guideId === guideId);
      if (existing) {
        existing.revision = source.revision;
        existing.reviewed = has(args, 'reviewed');
        if (subjects.length) {
          existing.sceneWide = false;
          existing.subjectIds = subjects;
        }
        return;
      }
      draft.guides.push({
        id: selection,
        guideId,
        revision: source.revision,
        sceneWide: subjects.length === 0,
        subjectIds: subjects,
        reviewed: has(args, 'reviewed'),
      });
      draft.referenceOrder?.push(selection);
    });
  }
  if (action === 'exclude-component') {
    const saved = await load<Scene>(io, 'scene', id);
    const pick = [...saved.draft.assets, ...(saved.draft.originalAssets ?? [])].find(
      (a) =>
        a.kind === 'costume' &&
        (a.id === one(args, 'selection') || a.assetId === one(args, 'asset')),
    );
    if (!pick)
      throw new CliError('이 장면에서 선택한 의상을 --asset 또는 --selection으로 지정하세요.');
    const costume = await load<Costume>(io, 'costume', pick.assetId, String(pick.revision));
    saved.draft.changes = [
      ...(saved.draft.changes ?? []),
      {
        id: randomUUID(),
        selectionId: pick.id,
        kind: 'exclude_component',
        componentId: componentId(costume.draft, need(args, 'component')),
        reason: need(args, 'reason'),
      },
    ];
    return save(io, 'scene', saved.draft as Draft, saved.revision);
  }
  throw new CliError(`알 수 없는 장면 명령입니다: ${action}`);
}

async function runCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '제출 명령');
  const kind = runKindOf(positional(args, 2, '종류'));
  const id = positional(args, 3, action === 'prepare' ? '작업 ID' : '제출 기록 ID');
  const base = `/${KINDS[kind].run}/${encodeURIComponent(id)}`;
  if (action === 'prepare') {
    const revision = Number(one(args, 'revision') ?? (await load(io, kind, id)).revision);
    const maxCharacters = one(args, 'max-characters');
    const result = await call<Run | { run: Run }>(
      io,
      `/${KINDS[kind].path}/${encodeURIComponent(id)}/runs`,
      post({
        revision,
        ...(maxCharacters && kind !== 'scene' ? { maxCharacters: Number(maxCharacters) } : {}),
      }),
    );
    const run = 'run' in result ? result.run : result;
    return {
      runId: run.id,
      revision: run.revision,
      images: run.images,
      next: [
        `run export ${kind} ${run.id} --dir <폴더>로 요청문과 첨부 이미지를 받으세요.`,
        GENERATE_NOTE,
      ],
    };
  }
  const found = await findRun(io, kind, id);
  const sheets = await sheetPrompts(io, kind, found.run, found.ownerId);
  if (action === 'show') return found;
  if (action === 'export') {
    const dir = resolve(need(args, 'dir'));
    const files = await writeAttachments(io, dir, found.run.images);
    const prompts = [];
    if (sheets.length)
      for (const [index, sheet] of sheets.entries()) {
        const file = join(dir, `prompt-sheet-${index + 1}.txt`);
        await writeFile(file, sheet, 'utf8');
        prompts.push(file);
      }
    else {
      await writeFile(join(dir, 'prompt.txt'), found.run.prompt, 'utf8');
      prompts.push(join(dir, 'prompt.txt'));
    }
    return {
      runId: id,
      prompts,
      images: files.map((f) => ({ ...f, ...found.run.images.find((i) => i.number === f.number) })),
      next: [
        GENERATE_NOTE,
        ...(sheets.length > 1
          ? ['시트마다 요청문 하나씩, 같은 원본을 첨부해 따로 생성하세요.']
          : []),
        `생성한 뒤 run submit ${kind} ${id} --service <도구 이름>으로 실제 제출을 기록하세요. 문구나 첨부 순서를 바꿔 보냈다면 --prompt-file, --file-ids로 실제 보낸 내용을 적으세요.`,
      ],
    };
  }
  if (action === 'submit') {
    const sent = await text(args, 'prompt');
    const prompt = sent ?? (sheets.length ? sheets.join('\n\n[다음 시트]\n\n') : found.run.prompt);
    const fileIds = one(args, 'file-ids')?.split(',') ?? found.run.images.map((i) => i.fileId);
    await call(
      io,
      `${base}/submission`,
      post({
        prompt,
        fileIds,
        service: need(args, 'service'),
        model: one(args, 'model') ?? '',
        note:
          one(args, 'note') ??
          (sheets.length ? '시트별 요청문을 각각 원본과 함께 사용; 결과 파일은 시트 순서' : ''),
      }),
    );
    return {
      runId: id,
      recorded: 'submission',
      asPrepared: sent === undefined && !has(args, 'file-ids'),
      next: [
        `run outcome ${kind} ${id} --image <결과 파일>로 받은 이미지를 등록하세요. 받지 못했으면 --no-image "<이유>"를 쓰세요.`,
      ],
    };
  }
  if (action === 'outcome') {
    const reason = one(args, 'no-image');
    const files = many(args, 'image');
    if (!reason && !files.length)
      throw new CliError('--image로 결과 파일을 지정하거나 --no-image로 이유를 적으세요.');
    const fileIds = [];
    for (const file of files) fileIds.push((await upload(io, file)).fileId);
    await call(
      io,
      `${base}/outcome`,
      post(
        reason
          ? { status: 'no_image', reason }
          : { status: 'images', fileIds, note: one(args, 'note') ?? '' },
      ),
    );
    return {
      runId: id,
      recorded: 'outcome',
      fileIds,
      next: reason
        ? [`retry ${kind} ${id}로 같은 입력을 다시 시도할 수 있습니다.`, RETRY_NOTE]
        : [
            '결과 등록은 검수 통과나 채택이 아닙니다.',
            `review template ${kind} ${id} --candidate 1 --out <파일>로 검수 목록을 받아 원본과 대조하세요.`,
            RETRY_NOTE,
          ],
    };
  }
  throw new CliError(`알 수 없는 제출 명령입니다: ${action}`);
}

async function reviewCommand(io: CliIo, args: Args) {
  const action = positional(args, 1, '검수 명령');
  const kind = runKindOf(positional(args, 2, '종류'));
  const id = positional(args, 3, '제출 기록 ID');
  const found = await findRun(io, kind, id);
  const targets = found.targets ?? [];
  if (action === 'targets') return { runId: id, targets };
  if (action === 'template') {
    const outcome = found.run.outcome;
    if (outcome?.status !== 'images')
      throw new CliError('결과 이미지를 먼저 등록하세요. (run outcome)');
    const pick = one(args, 'candidate') ?? '1';
    const candidateFileId = outcome.fileIds[Number(pick) - 1] ?? pick;
    if (!outcome.fileIds.includes(candidateFileId))
      throw new CliError(
        `이 제출의 결과 이미지가 아닙니다. 결과는 ${outcome.fileIds.length}장입니다.`,
      );
    const references = found.run.submission?.fileIds ?? found.run.images.map((i) => i.fileId);
    const review =
      kind === 'character'
        ? {
            candidateFileId,
            referenceFileIds: references,
            items: (targets as { id: string; label: string; target: string }[]).map((t) => ({
              id: randomUUID(),
              requirementId: t.id,
              inputConfirmed: false,
              label: t.label,
              target: t.target,
              region: '',
              verdict: '',
              observation: '',
            })),
            note: '',
          }
        : kind === 'costume'
          ? {
              candidateFileId,
              items: targets.map((t) => ({
                id: t.id,
                target: t.target,
                input: 'unchecked',
                verdict: '',
                region: '',
                observation: '',
              })),
              note: '',
            }
          : {
              candidateFileId,
              referenceFileIds: references,
              items: targets.map((t) => ({
                targetId: t.id,
                input: 'unknown',
                verdict: 'unreviewed',
                region: '',
                observation: '',
                nextChange: '',
              })),
              note: '',
            };
    const body = {
      review,
      targets,
      howToFill: {
        verdict: 'match(일치) | mismatch(불일치) | unverifiable(확인 불가)',
        input:
          kind === 'character'
            ? 'inputConfirmed: 실제 제출문·첨부에 이 조건이 있었으면 true. 빠졌으면 inputMissing: true'
            : kind === 'costume'
              ? 'present(입력에 있었음) | missing(빠짐) | unchecked(확인 전)'
              : 'present | missing | unknown',
        region: '비교한 시점·부위',
        observation: '이미지에서 실제로 본 내용. 확인하지 못했으면 그 이유',
        caution:
          '후보 이미지와 원본을 직접 열어 대조한 항목만 일치로 적으세요. 확인할 수 없는 항목을 일치로 채우지 마세요.',
      },
    };
    const out = one(args, 'out');
    if (!out) return body;
    await writeFile(resolve(out), JSON.stringify(body, null, 2), 'utf8');
    return {
      file: resolve(out),
      items: review.items.length,
      next: [`항목을 채운 뒤 review save ${kind} ${id} --file ${out}로 저장하세요.`],
    };
  }
  if (action === 'save') {
    const parsed = JSON.parse(await readFile(resolve(need(args, 'file')), 'utf8'));
    const saved = await call<unknown>(
      io,
      `/${KINDS[kind].run}/${encodeURIComponent(id)}/reviews`,
      post({ review: parsed.review ?? parsed, revision: found.reviews[0]?.revision ?? 0 }),
    );
    return {
      runId: id,
      saved,
      next: [
        `decide ${kind} ${id} --status accepted|rejected|preview --reason "<근거>"로 판정하세요.`,
        '불일치·확인 불가가 하나라도 있으면 채택할 수 없습니다.',
        ...(kind === 'character'
          ? [
              '원본에서 확인할 수 없어 미확정으로 남은 체형 항목은 그대로는 채택할 수 없습니다. 원본을 더 등록하거나, character field <작업 ID> --label <항목> --natural로 보완을 맡긴 뒤 다시 제출하세요.',
            ]
          : []),
        RETRY_NOTE,
      ],
    };
  }
  throw new CliError(`알 수 없는 검수 명령입니다: ${action}`);
}

async function decideCommand(io: CliIo, args: Args) {
  const kind = runKindOf(positional(args, 1, '종류'));
  const id = positional(args, 2, '제출 기록 ID');
  const found = await findRun(io, kind, id);
  const review = found.reviews[0];
  if (!review) throw new CliError('저장한 검수가 없습니다. review save를 먼저 하세요.');
  const status = z.enum(['accepted', 'rejected', 'preview']).parse(need(args, 'status'));
  const result = await call<unknown>(
    io,
    `/${KINDS[kind].run}/${encodeURIComponent(id)}/decisions`,
    post({
      decision: { reviewRevision: review.revision, status, reason: need(args, 'reason') },
      revision: found.decisions[0]?.revision ?? 0,
    }),
  ).catch((error: unknown) => {
    // 거부 문구는 화면의 설정 이름으로 안내하므로 같은 설정을 켜는 명령을 덧붙입니다.
    if (error instanceof CliError && error.message.includes(NATURAL_COMPLETION_LABEL))
      throw new CliError(
        `${error.message} CLI에서는 character field <작업 ID> --label <항목> --natural로 켠 뒤 run prepare character <작업 ID>부터 다시 진행하세요.`,
      );
    throw error;
  });
  return {
    runId: id,
    result,
    next:
      status === 'accepted'
        ? ['채택한 기준은 scene sources에서 선택 가능한 자료로 보입니다.']
        : [
            `retry ${kind} ${id} --save로 제출 당시 설정을 새 작업으로 열어 입력을 고친 뒤 다시 제출하세요.`,
            RETRY_NOTE,
          ],
  };
}

async function retryCommand(io: CliIo, args: Args) {
  const kind = runKindOf(positional(args, 1, '종류'));
  const id = positional(args, 2, '제출 기록 ID');
  const reviewRevision = one(args, 'review-revision');
  const result = await call<Draft | { draft: Draft }>(
    io,
    `/${KINDS[kind].run}/${encodeURIComponent(id)}/retry${reviewRevision ? `?reviewRevision=${encodeURIComponent(reviewRevision)}` : ''}`,
  );
  const draft = ('draft' in result && kind === 'character' ? result.draft : result) as Draft;
  const out = one(args, 'out');
  if (out) await writeFile(resolve(out), JSON.stringify(draft, null, 2), 'utf8');
  if (!has(args, 'save'))
    return {
      saved: false,
      id: draftId(kind, draft),
      ...(out ? { file: resolve(out) } : { draft }),
      next: [
        '--save를 붙이면 새 작업으로 저장합니다. 결과 후보와 외부에서 고친 입력은 자동으로 옮기지 않습니다.',
      ],
    };
  return {
    ...(await save(io, kind, draft, 0)),
    next: [
      '원래 목표는 그대로 두고 필요한 입력만 고치세요. (get → 파일 수정 → put, 또는 각 종류의 편집 명령)',
      `같은 입력으로 다시 생성만 하려면 run prepare ${kind} <새 ID>부터 진행하세요.`,
    ],
  };
}

export async function runCli(argv: string[], io: CliIo): Promise<unknown> {
  const args = parseArgs(argv);
  const command = args.positional[0] ?? 'help';
  switch (command) {
    case 'help':
      return HELP;
    case 'health':
      return call(io, '/health');
    case 'image': {
      const action = positional(args, 1, 'image 명령');
      if (action === 'add') {
        if (args.positional.length < 3) throw new CliError('등록할 이미지 파일을 지정하세요.');
        const uploaded = [];
        for (const file of args.positional.slice(2))
          uploaded.push({ file, ...(await upload(io, file)) });
        return uploaded;
      }
      if (action === 'get') {
        const target = resolve(need(args, 'out'));
        await download(io, positional(args, 2, '파일 ID'), target);
        return { file: target };
      }
      throw new CliError(`알 수 없는 image 명령입니다: ${action}`);
    }
    case 'list':
      return call(io, `/${KINDS[kindOf(positional(args, 1, '종류'))].path}`);
    case 'versions':
      return call(
        io,
        `/${KINDS[kindOf(positional(args, 1, '종류'))].path}/${encodeURIComponent(positional(args, 2, '작업 ID'))}/versions`,
      );
    case 'get': {
      const kind = kindOf(positional(args, 1, '종류'));
      const saved = await load(io, kind, positional(args, 2, '작업 ID'), one(args, 'revision'));
      const out = one(args, 'out');
      if (!out) return saved;
      await writeFile(resolve(out), JSON.stringify(saved.draft, null, 2), 'utf8');
      return { file: resolve(out), revision: saved.revision };
    }
    case 'put': {
      const kind = kindOf(positional(args, 1, '종류'));
      const draft = JSON.parse(await readFile(resolve(need(args, 'file')), 'utf8')) as Draft;
      return save(
        io,
        kind,
        draft,
        Number(one(args, 'revision') ?? (await latestRevision(io, kind, draftId(kind, draft)))),
      );
    }
    case 'schema':
      return z.toJSONSchema(KINDS[kindOf(positional(args, 1, '종류'))].schema, {
        unrepresentable: 'any',
      });
    case 'preview': {
      const kind = kindOf(positional(args, 1, '종류'));
      const saved = await load(io, kind, positional(args, 2, '작업 ID'), one(args, 'revision'));
      const result = await preview(io, kind, saved.draft, one(args, 'max-characters'));
      return {
        revision: saved.revision,
        ...result,
        next: result.ok
          ? KINDS[kind].run
            ? [`run prepare ${kind} <id>로 이 버전의 제출을 준비하세요.`]
            : kind === 'guide'
              ? [
                  '이 요청문과 레퍼런스로 이미지를 만들었다면 guide candidate <id> --image <파일>로 등록하세요.',
                  GENERATE_NOTE,
                ]
              : []
          : ['오류가 남아 있으면 제출을 준비할 수 없습니다. 해당 입력을 고친 뒤 다시 확인하세요.'],
      };
    }
    case 'character':
      return characterCommand(io, args);
    case 'costume':
      return costumeCommand(io, args);
    case 'turnaround':
      return turnaroundCommand(io, args);
    case 'guide':
      return guideCommand(io, args);
    case 'scene':
      return sceneCommand(io, args);
    case 'run':
      return runCommand(io, args);
    case 'review':
      return reviewCommand(io, args);
    case 'decide':
      return decideCommand(io, args);
    case 'retry':
      return retryCommand(io, args);
    default:
      throw new CliError(`알 수 없는 명령입니다: ${command}. help로 사용법을 확인하세요.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const urlIndex = argv.indexOf('--url');
  const url = (
    urlIndex >= 0
      ? argv.splice(urlIndex, 2)[1]
      : (process.env.ASSETPROMPTER_URL ?? `http://127.0.0.1:${process.env.PORT || 4317}`)
  ).replace(/\/$/, '');
  runCli(argv, { url })
    .then((result) =>
      console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2)),
    )
    .catch((error) => {
      if (error instanceof z.ZodError)
        console.error(
          error.issues.map((i) => `${i.path.join(' → ') || '입력'}: ${i.message}`).join('\n'),
        );
      else console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
