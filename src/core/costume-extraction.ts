import { z } from 'zod';
import { COSTUME_BACK_UNKNOWN, syncCostumePanels, type Costume } from './costume.ts';
import { placementLabel } from './placement.ts';

export const COSTUME_EXTRACTION_FORMAT = 'assetprompter-costume-extraction-v1';

/** 뒷면이 보이지 않는다는 판독을 미확정 부위로 옮길 때 쓰는 사유입니다. 뒷면 칸을 빼는 기준과 같은 말을 씁니다. */
export const BACK_NOT_VISIBLE = '원본에서 뒷면이 보이지 않음';

const line = z.string().trim().min(1).max(1000);
// 요청하지 않은 키가 붙어 와도 응답 전체를 거부하지 않고, 요청한 키만 읽습니다.
const extractionSchema = z.object({
  format: z.literal(COSTUME_EXTRACTION_FORMAT),
  components: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        imageNumber: z.number().int().positive(),
        region: line,
        side: z.enum(['left', 'right', 'bilateral', 'center', 'none']),
        opposite: z.enum(['absent', 'unknown']).optional(),
        backVisible: z.boolean(),
        hidden: z.array(line).max(20).default([]),
      }),
    )
    .min(1)
    .max(100),
});

export type CostumeReading = z.infer<typeof extractionSchema>['components'][number];

/** 외부 판독용 요청만 만듭니다. 앱은 원본을 판독하지 않고 값을 채우지 않습니다. */
export function costumeExtractionPrompt(draft: Pick<Costume, 'references' | 'components'>): string {
  return [
    '첨부한 원본에서 의상 세트의 구성품을 정리하세요. 이미지 생성 요청이 아닙니다.',
    '이번 판독에서 받을 것은 구성품 목록, 한쪽에만 있는 것의 좌우, 원본에서 보이지 않는 부분입니다. 색·재질·문양·장식의 모양은 원본 이미지가 전달하므로 글로 옮기지 마세요. 얼굴·체형·헤어·포즈·배경은 다루지 않습니다.',
    '',
    '[원본]',
    ...draft.references.map((reference, index) => `이미지 ${index + 1}: ${reference.useFor}`),
    ...(draft.components.length
      ? [
          '',
          '[이미 적어 둔 구성품]',
          draft.components.map((component) => component.name).join(', '),
          '같은 물건은 이 이름을 그대로 쓰고 다른 이름으로 다시 적지 마세요. 빠진 구성품이 보이면 추가하세요.',
        ]
      : []),
    '',
    '[판독할 항목]',
    '함께 입거나 지니는 물건을 하나씩 구성품으로 적으세요. 따로 벗거나 뗄 수 있는 단위로 나눕니다(예: 외투, 치마, 장갑, 부츠, 목걸이). 옷에 붙은 깃·소매·단추는 따로 적지 않습니다.',
    '[원본]의 설명에 구성품의 이름이 적혀 있으면 그 이름을 그대로 쓰세요. 설명에서 쓰지 않는다고 한 것은 구성품에 넣지 마세요.',
    '구성품마다 다음을 적으세요.',
    '- side: 인물 자신의 몸을 기준으로 한 위치입니다. 인물의 오른쪽은 정면에서 화면 왼쪽입니다. 한쪽에만 있으면 left 또는 right, 좌우 한 쌍이면 bilateral, 몸 가운데에 걸치면(상의·하의·허리띠) center, 좌우를 말할 수 없으면 none.',
    '- opposite: side가 left나 right일 때만 적습니다. 반대쪽이 원본에 보이고 거기에 없으면 absent, 반대쪽이 머리카락·몸에 가리거나 화면 밖이라 확인할 수 없으면 unknown. 보이지 않는 쪽을 없다고 적지 마세요.',
    '- backVisible: 이 구성품의 뒷면이 원본 어디에든 보이면 true, 아니면 false. 사선에서 옆이 조금 보이는 것은 뒷면이 아닙니다.',
    '- hidden: 이 구성품을 따로 떼어 그리려면 모양을 지어내야 하는 부분입니다. 앞에서 봐도 다른 것에 가리거나 잘리거나 너무 작아서 끝·길이·여밈·연결부를 알 수 없는 부분만, 어느 부분이 왜 보이지 않는지 한 항목에 하나씩 적으세요(예: "손목 끝이 소매에 덮여 길이와 여밈이 보이지 않음"). 가린 자리의 모양이 양옆에서 그대로 이어지는 작은 가림(고리 밑을 지나는 띠, 손이 덮은 소매 한쪽)은 적지 않습니다. 뒷면은 backVisible로 적으므로 여기에 다시 적지 않습니다. 없으면 빈 배열로 두세요.',
    '',
    '[판독 규칙]',
    '이미지에서 실제로 보이는 것만 적으세요. 보이지 않는 부분의 모양을 짐작해 적지 마세요.',
    'hidden의 문장은 이미지 생성 요청문에 그대로 실립니다. 한국어로, 구성품 이름과 마침표 없이, 보이지 않는 부분과 이유만 적으세요. 판독 과정 이야기는 적지 마세요.',
    '[원본]의 설명에서 쓰지 않는다고 한 물건의 이름은 hidden에 적지 마세요. 그 물건에 가린 부분은 "다른 물건에 가려 보이지 않음"으로 적으세요.',
    '',
    '[응답 형식]',
    `JSON만 반환하세요. 최상위에는 format과 components만 씁니다. format은 ${COSTUME_EXTRACTION_FORMAT}.`,
    'components의 각 항목은 name(한국어 짧은 이름), imageNumber(근거가 된 원본의 번호), region(이미지에서 이 구성품이 보이는 위치), side, opposite(side가 left·right일 때만), backVisible, hidden(문장 배열)을 가집니다.',
  ].join('\n');
}

/** 응답을 코드 블록으로 감싸 온 경우 울타리만 벗깁니다. */
const withoutCodeFence = (raw: string) =>
  raw
    .trim()
    .replace(/^```(?:json)?\s*/, '')
    .replace(/\s*```$/, '');
const same = (a: string, b: string) =>
  a.normalize('NFKC').replace(/\s+/g, '') === b.normalize('NFKC').replace(/\s+/g, '');

/** 판독 응답을 읽어 검토할 목록으로 바꿉니다. 형식만 확인하며 원본과 맞는지는 사람이 대조합니다. */
export function parseCostumeExtraction(
  raw: string,
  draft: Pick<Costume, 'references'>,
): CostumeReading[] {
  let json: unknown;
  try {
    json = JSON.parse(withoutCodeFence(raw));
  } catch {
    throw new Error('판독 응답이 JSON이 아닙니다. 응답 전체를 그대로 붙여넣었는지 확인하세요.');
  }
  const parsed = extractionSchema.safeParse(json);
  if (!parsed.success)
    throw new Error(
      `판독 응답의 형식이 요청과 다릅니다: ${parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.')} ${issue.message}`)
        .join(' / ')}`,
    );
  const readings = parsed.data.components;
  for (const [index, reading] of readings.entries()) {
    if (reading.imageNumber > draft.references.length)
      throw new Error(
        `${reading.name}: 원본 ${reading.imageNumber}번이 없습니다. 등록한 원본은 ${draft.references.length}개입니다.`,
      );
    if (readings.findIndex((other) => same(other.name, reading.name)) !== index)
      throw new Error(
        `${reading.name}: 같은 이름의 구성품이 응답에 두 번 있습니다. 하나로 합쳐 다시 받으세요.`,
      );
  }
  return readings;
}

/** 요청문 줄 끝에 마침표가 겹치지 않게 응답 문장의 마침표를 뗍니다. */
export const hiddenReason = (reason: string) => reason.replace(/[.。]\s*$/, '');

export type CostumeExtractionReview = {
  /** 새로 추가하는 구성품과 이미 있어 그대로 쓰는 구성품입니다. */
  components: { name: string; added: boolean; region: string }[];
  /** 한쪽에만 있다고 읽은 구성품의 좌우 조건입니다. */
  sides: { name: string; label: string; region: string }[];
  /** 뒷면이 보이지 않아 미확정 부위로 남기는 구성품입니다. */
  backs: string[];
  /** 앞에서도 보이지 않아 보완을 맡기는 부분입니다. */
  hidden: { name: string; reason: string }[];
  /** 이미 적어 둔 값이 있어 응답으로 바꾸지 않은 것입니다. */
  kept: string[];
};

/**
 * 판독 응답을 의상 초안에 더합니다. 이미 적어 둔 구성품·좌우 조건·미확정 부위는 바꾸지 않습니다.
 * skip은 넣지 않을 구성품, skipHidden은 넣지 않을 '보이지 않는 부분' 문장입니다.
 * 좌우는 응답이 근거로 든 원본과 영역을 붙여 관찰 조건으로 넣습니다. 반대쪽을 적지 않은 한쪽 위치는
 * 없다고 단정하지 않도록 미확정으로 둡니다.
 */
export function applyCostumeExtraction(
  source: Costume,
  readings: CostumeReading[],
  options: { skip?: string[]; skipHidden?: string[]; newId?: () => string } = {},
): { draft: Costume; review: CostumeExtractionReview } {
  const draft = structuredClone(source);
  const newId = options.newId ?? (() => crypto.randomUUID());
  const review: CostumeExtractionReview = {
    components: [],
    sides: [],
    backs: [],
    hidden: [],
    kept: [],
  };
  for (const reading of readings) {
    if (options.skip?.some((name) => same(name, reading.name))) continue;
    let component = draft.components.find((item) => same(item.name, reading.name));
    review.components.push({ name: reading.name, added: !component, region: reading.region });
    if (!component) {
      component = { id: newId(), name: reading.name };
      draft.components.push(component);
    }
    const targetId = component.id;
    if (reading.side === 'left' || reading.side === 'right') {
      const placement = { side: reading.side, opposite: reading.opposite ?? 'unknown' } as const;
      if (draft.constraints.some((c) => c.targetId === targetId && c.value.kind === 'side'))
        review.kept.push(`${component.name}: 이미 적어 둔 좌우 조건을 그대로 둡니다.`);
      else {
        draft.constraints.push({
          id: newId(),
          targetId,
          value: { kind: 'side', ...placement },
          source: 'observed',
          evidence: [
            { referenceId: draft.references[reading.imageNumber - 1].id, region: reading.region },
          ],
          accepted: false,
          included: true,
          required: false,
        });
        review.sides.push({
          name: component.name,
          label: placementLabel(placement),
          region: reading.region,
        });
      }
    }
    const own = draft.unknowns.filter((unknown) => unknown.targetId === targetId);
    if (!reading.backVisible) {
      if (own.some((unknown) => COSTUME_BACK_UNKNOWN.test(unknown.reason)))
        review.kept.push(`${component.name}: 뒷면에 관해 이미 적어 둔 미확정을 그대로 둡니다.`);
      else {
        draft.unknowns.push({
          id: newId(),
          targetId,
          reason: BACK_NOT_VISIBLE,
          action: 'do-not-infer',
          naturalCompletion: false,
        });
        review.backs.push(component.name);
      }
    }
    for (const reason of reading.hidden) {
      const text = hiddenReason(reason);
      // 문장만 적거나 "구성품: 문장"으로 적어 뺄 수 있습니다.
      if (
        options.skipHidden?.some(
          (skip) => same(skip, text) || same(skip, `${reading.name}: ${text}`),
        )
      )
        continue;
      if (own.some((unknown) => same(unknown.reason, text))) continue;
      draft.unknowns.push({
        id: newId(),
        targetId,
        reason: text,
        action: 'do-not-infer',
        naturalCompletion: true,
      });
      review.hidden.push({ name: component.name, reason: text });
    }
  }
  syncCostumePanels(draft);
  return { draft, review };
}
