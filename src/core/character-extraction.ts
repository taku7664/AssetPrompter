import { z } from 'zod';
import {
  characterFieldSchema,
  DEFAULT_UNRESOLVED_ACTION,
  ORIGINAL_DIRECTIONS,
  type OriginalDirection,
  type CharacterDocument,
  type CharacterField,
} from './character.ts';

/** 판독 응답의 수치 기준입니다. 허용 오차는 판독 모델에 묻지 않으며 이전 응답에 있으면 그대로 받습니다. */
const extractedRuleSchema = characterFieldSchema.shape.measurementRule
  .unwrap()
  .partial({ tolerance: true, maxPanelSpread: true });

const extractionSchema = z
  .object({
    format: z.literal('assetprompter-character-extraction-v2'),
    // 요청문은 최상위에 format과 items만 쓰라고 합니다. 그래도 판독 모델이 이 두 키를 붙여 오는 일이 있어
    // 응답 전체를 거부하지 않고 받되, 조건으로 올리지 않고 원문에만 남깁니다. 다른 키는 거부합니다.
    imageNumber: z.number().int().positive().optional(),
    observation: z.unknown().optional(),
    items: z
      .array(
        z
          .object({
            section: z.enum(['체형', '고유 특징', '미확정']),
            bodyAspect: characterFieldSchema.shape.bodyAspect,
            label: z.string().trim().min(1).max(300),
            scope: z.string().trim().min(1).max(1000),
            // 원본에서 값을 관찰한 방향입니다. scope(결과에서 지킬 시점)와 따로 받습니다.
            observedFrom: z.string().trim().min(1).max(100).optional(),
            value: characterFieldSchema.shape.original,
            imageNumber: z.number().int().positive(),
            region: z.string().trim().min(1).max(1000),
            // 단위는 수치 항목에만 있습니다. 없으면 빈 값으로 둡니다.
            unit: z.string().max(100).optional(),
            measurementRule: extractedRuleSchema.optional(),
            // 기준점을 어떻게 잡았는지 적은 사람 검토용 메모입니다. 항목에는 넣지 않고 보관하는 응답 원문에만 남깁니다.
            measurementNote: z.string().max(5000).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

/** 외부 판독용 요청만 만듭니다. 원본 이미지를 대신 판독하거나 값을 채우지 않습니다. */
export function characterExtractionPrompt(document: CharacterDocument): string {
  return [
    '첨부한 원본에서 캐릭터 체형 기준을 추출하세요. 이미지 생성 요청이 아닙니다.',
    '이번 추출의 목적은 신체 비례입니다. 얼굴·눈·헤어·피부의 시각 정보는 원본 이미지에 맡기고, 의상·신발·장신구·포즈·표정·배경은 조건으로 만들지 마세요.',
    '',
    '[원본]',
    ...document.images.map(
      (image, index) =>
        `이미지 ${index + 1}: ${image.role}; 제외: ${image.ignore || '의상·신발·장신구·포즈·배경'}`,
    ),
    '',
    '[판독할 항목]',
    '체형은 세 묶음을 각각 한 항목씩 반드시 반환하세요: headCount(머리 대비 전신 높이인 등신), silhouette(보이는 시점에서 가슴·허리·골반의 외곽과 상대 폭, 팔다리와의 비례), profile(옆모습에서 가슴의 앞쪽 돌출과 등·허리·둔부로 이어지는 굴곡). 각 항목은 section을 체형으로, bodyAspect를 괄호 앞 영문 값으로 적으세요. 안 보이면 항목을 빼지 말고 unknown과 이유를 적으세요. 이 세 항목의 value는 관찰 문장이나 등신 수치입니다.',
    '그 밖에 수치로 잴 수 있는 값이 있으면 같은 bodyAspect를 붙인 수치 항목을 label을 달리해 따로 추가하세요: widthToHeight·widthRatio·shoulderSlope·verticalPosition은 silhouette, profileOffset은 profile, headCount는 headCount에 속합니다. 잴 근거가 없으면 수치 항목을 만들지 마세요.',
    '실제로 확인한 고유 표식이나 특이한 신체 구조가 제작에 꼭 필요한 경우에만 고유 특징 한 항목에 묶고, 위치와 좌우를 함께 적으세요. 세부 부위마다 항목을 늘리지 마세요.',
    'section 미확정은 체형·고유 특징 어디에도 넣을 수 없지만 제작에 영향을 주는 항목에만 씁니다. 체형 세 묶음이 안 보이면 section은 체형으로 두고 value만 unknown으로 적으세요.',
    '',
    '[판독 규칙]',
    '각 항목은 실제 이미지에서 보이는 방향과 부위를 근거로 관찰값을 적으세요. 추정값을 관찰값에 넣지 마세요. 체형을 평균 체형으로 축소하지 마세요.',
    '정면 폭과 측면 돌출은 별개입니다. 측면이 없으면 등 굴곡이나 가슴의 앞쪽 돌출을 사선 한 장으로 확정하지 말고 unknown과 이유를 적으세요. 사선 폭에서 정면 너비·측면 깊이를 동시에 만들지 마세요. 가슴·등의 튀어나온 정도는 측면에서 비교할 기준점이 확인될 때만 상대 관계나 측정값으로 적으세요.',
    '의상 외곽을 해부학적 치수로 확정하지 마세요. 가려진 후면·체형은 unknown과 이유로 기록하세요.',
    '',
    '[수치와 기준점]',
    '세로 기준점은 두개골 윗점=0, 발바닥=1입니다. 머리카락의 부피와 신발 밑창의 두께는 신체 치수에 넣지 않습니다.',
    '기준점이 머리카락이나 신발에 가려 있다는 이유만으로 판독을 포기하지 마세요. 두개골 윗점은 머리카락 윤곽에서 머리카락 두께만큼 아래로, 발바닥은 신발이 바닥에 닿는 선에서 밑창 두께만큼 위로 잡으세요. 두께를 정확히 알 수 없는 만큼은 범위의 폭으로 적고, 기준점을 어떻게 잡았는지 measurementNote에 적으세요. 이것은 가려진 형태를 지어내는 추정이 아니라 보이는 윤곽에서 잰 값의 오차를 밝히는 것입니다.',
    '머리나 발끝이 화면에서 잘렸거나, 굽이 높아 발이 들렸거나, 원근 왜곡이 크면 등신 숫자를 만들지 말고 unknown과 이유를 적으세요.',
    '수치는 기준점을 잡을 때 생기는 오차를 포함해 min~max 범위로 적으세요. 허용 오차는 적지 않습니다. 검수에 쓸 허용 오차는 앱에서 사람이 정합니다.',
    '잴 수 없으면 숫자를 만들지 말고 관찰 가능한 외곽 관계를 문장으로 설명하거나 unknown으로 남기세요. 불확실하다고 평균적인 값을 적지 마세요.',
    'mode별 계산식 (좌표는 이미지 너비·높이 기준):',
    '- headCount = (두개골 윗점~발바닥 세로 길이) / (두개골 윗점~턱 끝 세로 길이). 단위 등신.',
    '- widthToHeight = 두개골 가로 너비 / (두개골 윗점~발바닥 세로 길이). 단위 없음.',
    '- verticalPosition = 측정할 기준점의 세로 위치(0~1). 단위 없음.',
    '- widthRatio = 측정 부위 가로 너비 / 기준 부위 가로 너비. 단위 없음. 기준 부위 이름을 context에 반드시 적으세요.',
    '- shoulderSlope = 목 밑점에서 어깨뼈 끝까지 선이 수평과 이루는 각도. 단위 도. 어깨 끝이 목 밑점보다 아래면 양수.',
    '- profileOffset = |돌출 외곽 x - 비교 몸통 외곽 x| × 이미지 너비 / ((턱 y - 두개골 윗점 y) × 이미지 높이). 단위 없음. 가슴은 가슴 앞 외곽과 가슴 아래 몸통 앞 외곽, 골반 앞은 골반 앞 외곽과 허리 앞 외곽, 둔부 뒤는 둔부 뒤 외곽과 허리 뒤 외곽을 비교합니다. 측면이 실제로 보이고 기준점이 확인될 때만 쓰세요. 사진 평면의 외곽 차이이지 실제 신체 치수가 아닙니다.',
    '',
    '[응답 형식]',
    'JSON만 반환하세요. 최상위에는 format과 items만 씁니다. format은 assetprompter-character-extraction-v2.',
    'items의 각 항목은 section(체형/고유 특징/미확정), label, scope, observedFrom, value, imageNumber, region을 가집니다. 체형 세 묶음에는 bodyAspect도 반드시 넣으세요. 수치 항목에는 unit, measurementRule, measurementNote도 넣으세요.',
    'label: 항목을 구분하는 짧은 이름. 같은 section과 scope 안에서 겹치지 않게 적으세요.',
    'scope: 결과 시트에서 이 값을 지켜야 하는 시점입니다. 원본에서 값을 관찰한 방향이 아닙니다. 정면, 좌측면, 후면, 우측면 중 하나 또는 네 시점 공통. 등신이나 몸통과 팔다리의 비례처럼 보는 방향과 상관없는 신체 비례는 네 시점 공통으로 적으세요.',
    `observedFrom: 원본에서 이 값을 관찰한 방향. ${ORIGINAL_DIRECTIONS.join(', ')} 중 하나. 사선에서 본 것을 정면이나 측면에서 본 것으로 적지 마세요.`,
    'region: 관찰한 부위. imageNumber: 근거가 된 원본의 번호.',
    'value: {"state":"value","value":"관찰 내용"} 또는 {"state":"range","min":숫자,"max":숫자} 또는 {"state":"unknown","reason":"판독 불가 이유"}. 확인한 부재만 {"state":"absent"}.',
    'unit: 단위가 있는 수치에만 적으세요(등신, 도). 단위 없는 비율과 수치가 아닌 항목에는 이 키를 넣지 않습니다.',
    'measurementRule: 수치 항목에만 넣습니다. {"mode":"headCount|widthToHeight|verticalPosition|widthRatio|shoulderSlope|profileOffset 중 하나","views":["결과 시트에서 이 값을 잴 시점. front|left|back|right 중 실제 비교 가능한 것. left는 인물의 왼쪽면이 보이는 측면, right는 오른쪽면이 보이는 측면"],"context":"무엇과 무엇 사이를 쟀는지 한 문장"}. context는 이미지 생성 요청문에 그대로 실립니다. 신체 기준점의 이름으로만 적고 픽셀 좌표, 판독 과정, 원본의 신발·머리카락 이야기는 적지 마세요.',
    'measurementNote: 수치 항목에만 넣습니다. 기준점을 어떻게 잡았는지와 읽은 좌표를 적는 사람 검토용 메모입니다. 생성 요청문에는 실리지 않습니다.',
  ].join('\n');
}

/** 응답을 코드 블록으로 감싸 온 경우 울타리만 벗깁니다. */
const withoutCodeFence = (raw: string) =>
  raw
    .trim()
    .replace(/^```(?:json)?\s*/, '')
    .replace(/\s*```$/, '');

/** 검토할 응답을 변환합니다. 적용은 별도 사용자 동작이며 기존 항목은 덮어쓰지 않습니다. */
export function parseCharacterExtraction(
  raw: string,
  document: CharacterDocument,
): CharacterField[] {
  if (raw.length > 100000) throw new Error('추출 응답이 너무 깁니다. 100,000자 이내로 나누세요.');
  let decoded: unknown;
  try {
    decoded = JSON.parse(withoutCodeFence(raw));
  } catch {
    throw new Error(
      'JSON 형식을 읽지 못했습니다. 응답의 여는 중괄호부터 닫는 중괄호까지 전부 붙여넣으세요.',
    );
  }
  const parsed = extractionSchema.safeParse(decoded);
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues
        .map((issue) => {
          const location = issue.path.length ? issue.path.join(' → ') : '응답 전체';
          return issue.code === 'unrecognized_keys'
            ? `${location}: 지원하지 않는 항목 ${issue.keys.join(', ')}. 원문은 보관됩니다.`
            : `${location}: 필수 값이나 형식을 확인하세요 (${issue.message}).`;
        })
        .join('\n'),
    );
  }
  const response = parsed.data;
  const labels = new Set(document.fields.map((f) => `${f.section}:${f.label}:${f.scope}`));
  return response.items.map((item, index) => {
    const image = document.images[item.imageNumber - 1];
    if (!image) throw new Error(`${item.label}: 실제 첨부에 없는 이미지 번호입니다.`);
    const key = `${item.section}:${item.label}:${item.scope}`;
    if (labels.has(key))
      throw new Error(`${item.label}: 같은 범위의 기존 조건과 중복됩니다. 기존 조건을 검토하세요.`);
    labels.add(key);
    const numeric =
      item.value.state === 'range' ||
      (item.value.state === 'value' && typeof item.value.value === 'number');
    if (numeric && !item.measurementRule)
      throw new Error(`${item.label}: 수치 측정 기준이 없습니다.`);
    if (item.value.state === 'empty')
      throw new Error(`${item.label}: 빈 값 대신 미확정 사유를 적으세요.`);
    // 허용 오차가 없는 응답은 조건을 더 얹지 않는 값으로 채웁니다. 범위는 그 범위 안이면 통과이고,
    // 패널 간 편차는 범위의 폭까지 허용합니다. 더 엄격한 기준은 사람이 편집 화면에서 정합니다.
    const rule = item.measurementRule && {
      ...item.measurementRule,
      tolerance: item.measurementRule.tolerance ?? 0,
      maxPanelSpread:
        item.measurementRule.maxPanelSpread ??
        (item.value.state === 'range' ? Number((item.value.max - item.value.min).toFixed(6)) : 0),
    };
    return characterFieldSchema.parse({
      id: `extract-${index}`,
      section: item.section,
      ...(item.bodyAspect ? { bodyAspect: item.bodyAspect } : {}),
      label: item.label,
      scope: item.scope,
      unit: item.unit ?? '',
      original: item.value,
      evidence: [
        {
          imageId: image.id,
          // 관찰한 방향은 근거와 함께 남깁니다. 적용 시점(scope)으로 옮기지 않습니다.
          region: item.observedFrom ? `${item.observedFrom}: ${item.region}` : item.region,
        },
      ],
      candidates: [],
      acceptedId: null,
      included: true,
      required: item.value.state !== 'unknown',
      critical: item.section === '체형',
      delivery: 'both',
      rangeMode: 'range',
      chosenValue: null,
      // 이 칸은 요청문에 그대로 나갑니다. 채택 전 할 일 같은 사람용 메모는 넣지 않습니다.
      unresolvedAction: item.value.state === 'unknown' ? DEFAULT_UNRESOLVED_ACTION : '',
      derived: null,
      ...(rule ? { measurementRule: rule } : {}),
    });
  });
}

/**
 * 판독 응답이 적은 관찰 방향을 원본별로 모읍니다. 한 원본의 항목이 모두 같은 방향을 적었을 때만 돌려줍니다.
 * 적용은 사람이 응답을 검토한 뒤의 동작이며, 이미 방향을 적은 원본은 바꾸지 않습니다.
 */
export function extractionDirections(
  raw: string,
  document: CharacterDocument,
): Record<string, OriginalDirection> {
  let decoded: unknown;
  try {
    decoded = JSON.parse(withoutCodeFence(raw));
  } catch {
    return {};
  }
  const parsed = extractionSchema.safeParse(decoded);
  if (!parsed.success) return {};
  const seen = new Map<string, Set<string>>();
  for (const item of parsed.data.items) {
    const image = document.images[item.imageNumber - 1];
    if (!image || image.direction) continue;
    const values = seen.get(image.id) ?? new Set<string>();
    values.add(item.observedFrom ?? '');
    seen.set(image.id, values);
  }
  const result: Record<string, OriginalDirection> = {};
  for (const [imageId, values] of seen) {
    const [only] = [...values];
    if (values.size === 1 && (ORIGINAL_DIRECTIONS as readonly string[]).includes(only))
      result[imageId] = only as OriginalDirection;
  }
  return result;
}

export const bodyExtractionAspects = {
  headCount: '등신',
  silhouette: '가슴·허리·골반의 외곽 비율',
  profile: '가슴 돌출·등 굴곡',
} as const;

/** 판독 응답에 필요한 체형 항목이 모두 있는지 확인합니다. */
export function missingBodyExtractionAspects(fields: CharacterField[]): string[] {
  const present = new Set(
    fields.filter((field) => field.section === '체형').map((field) => field.bodyAspect),
  );
  return Object.entries(bodyExtractionAspects)
    .filter(([aspect]) => !present.has(aspect as CharacterField['bodyAspect']))
    .map(([, label]) => label);
}
