import { z } from 'zod';
import { responseHeadingLines } from './guide-tags.ts';

const id = z.string().trim().min(1).max(100);
/** 세 가이드만 취급합니다. 편집 원문의 공백과 줄바꿈은 저장할 때 바꾸지 않습니다. */
export const weightedGuideSchema = z
  .object({
    schemaVersion: z.literal(1),
    basedOn: z.object({ guideId: id, revision: z.number().int().positive() }).strict().optional(),
    id,
    name: z.string().trim().min(1).max(500),
    kind: z.enum(['pose_composition', 'style', 'expression']),
    text: z.string().max(100000),
    target: z.string().max(5000),
    supplement: z.string().max(20000),
    /** 포즈·구도의 손에 든 소품 처리입니다. 생성 모델에게 판단을 넘기지 않도록 사용자가 고릅니다. */
    propHandling: z.enum(['none', 'remove', 'keep']).optional(),
    references: z
      .array(
        z
          .object({
            id,
            fileId: id,
            region: z.string().max(5000),
          })
          .strict(),
      )
      .max(100),
    candidates: z
      .array(
        z
          .object({
            id,
            fileId: id,
            note: z.string().max(2000),
            definitionKey: z.string().optional(),
            sourceReferenceId: id.optional(),
            crop: z
              .object({
                left: z.number().int().nonnegative(),
                top: z.number().int().nonnegative(),
                width: z.number().int().positive(),
                height: z.number().int().positive(),
              })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .max(30)
      .optional(),
    acceptedCandidateId: id.optional(),
  })
  .strict();
export type WeightedGuide = z.infer<typeof weightedGuideSchema>;

/** 결과가 어느 제작 조건에서 나왔는지 보존합니다. 이름·비교 메모는 제작 조건에 포함하지 않습니다. */
export function guideDefinitionKey(guide: WeightedGuide) {
  const key: unknown[] = [guide.kind, guide.target, guide.text, guide.supplement, guide.references];
  // 소품 처리를 고르기 전에 만든 결과의 조건 키는 그대로 둡니다.
  if (guide.propHandling) key.push(guide.propHandling);
  return JSON.stringify(key);
}

/**
 * 보완문 칸의 이름입니다. 스타일은 이 칸에 그림체 설명 문장을 적습니다.
 * 태그와 첨부 이미지만으로는 선의 결과 채색 방식이 생성 결과에 옮겨지지 않았기 때문입니다.
 */
export const supplementLabel = (kind: WeightedGuide['kind']) =>
  kind === 'style' ? '그림체 설명' : '관계·범위 보완';

/** 요청문에 싣는 보완문 구역입니다. 가이드 요청문과 장면 요청문이 같은 제목을 씁니다. */
export const supplementSection = (guide: Pick<WeightedGuide, 'kind' | 'supplement'>) =>
  guide.supplement.trim() ? `[${supplementLabel(guide.kind)}]\n${guide.supplement}` : '';

/** 포즈·구도의 소품 처리 지시입니다. 미선택이면 요청문을 제출할 수 없습니다. */
export const propHandlingText = {
  none: '원본의 지정 인물은 손에 소품을 들고 있지 않습니다. 소품을 새로 추가하지 마세요. 손의 모양·위치와 손목의 각도·회전은 원본대로 유지하세요.',
  remove:
    '손에 든 소품은 모두 지우세요. 소품이 없어도 손의 쥔 모양·위치와 손목의 각도·회전은 원본대로 유지하세요.',
  keep: '손에 든 소품은 남기세요. 색과 장식만 빼고 원본의 부품 연결과 방향을 유지하고, 손의 쥔 모양·위치와 손목의 각도·회전도 원본대로 유지하세요.',
} as const;

/** 채택 이미지가 현재 조건과 연결되고 비교 기록·실제 파일이 있는지 확인합니다. */
export function guideAcceptanceIssues(guide: WeightedGuide, files: ReadonlySet<string>) {
  const candidate = guide.candidates?.find((c) => c.id === guide.acceptedCandidateId);
  if (!candidate) return ['채택한 기준 이미지가 없습니다.'];
  const errors: string[] = [];
  if (!files.has(candidate.fileId)) errors.push('채택한 기준 이미지 파일을 찾지 못했습니다.');
  if (candidate.definitionKey !== guideDefinitionKey(guide))
    errors.push('기준 이미지 제작 당시 조건과 현재 조건이 다릅니다. 다시 비교하세요.');
  if (!candidate.note.trim()) errors.push('채택할 이미지의 원본 비교 기록을 적으세요.');
  return errors;
}

export type WeightScope = {
  kind: 'strengthen' | 'weaken' | 'numeric';
  value?: number;
  /** JavaScript 문자열의 UTF-16 인덱스입니다. 화면에서는 줄·열 위치로 바꿔 표시합니다. */
  start: number;
  contentStart: number;
  contentEnd: number;
  end: number;
};
export type WeightDiagnostic = { offset: number; message: string };

/** 원문을 바꾸지 않고 명시한 범위와 닫지 않은 구간을 검사합니다. 생성 효과는 계산하지 않습니다. */
export function inspectWeights(text: string) {
  const scopes: WeightScope[] = [];
  const errors: WeightDiagnostic[] = [];
  const warnings: WeightDiagnostic[] = [];
  const opened: Omit<WeightScope, 'contentEnd' | 'end'>[] = [];
  const close = (index: number, at: number, end: number) => {
    const [scope] = opened.splice(index, 1);
    if (!text.slice(scope.contentStart, at).trim())
      errors.push({ offset: scope.start, message: '가중치를 적용할 내용이 비어 있습니다.' });
    scopes.push({ ...scope, contentEnd: at, end });
  };
  for (let i = 0; i < text.length;) {
    const numeric = text.slice(i).match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)::/);
    if (numeric && (i === 0 || /[\s,{}[\]:]/.test(text[i - 1]))) {
      const value = Number(numeric[0].slice(0, -2));
      if (!Number.isFinite(value)) {
        errors.push({ offset: i, message: '가중치는 유한한 수로 적으세요.' });
      } else if (opened.some((s) => s.kind === 'numeric')) {
        errors.push({
          offset: i,
          message: '수치 구간을 ::로 닫은 뒤 다음 수치 구간을 시작하세요.',
        });
      } else {
        opened.push({ kind: 'numeric', value, start: i, contentStart: i + numeric[0].length });
        if (value <= 0)
          warnings.push({
            offset: i,
            message: '0 또는 음수 가중치입니다. 삭제나 금지 조건으로 자동 변환하지 않습니다.',
          });
      }
      i += numeric[0].length;
      continue;
    }
    if (text.startsWith('::', i)) {
      if (!opened.length)
        errors.push({
          offset: i,
          message: '닫을 가중치 구간이 없습니다. 수치와 구간 시작을 확인하세요.',
        });
      while (opened.length) close(opened.length - 1, i, i + 2);
      i += 2;
      continue;
    }
    const ch = text[i];
    if (ch === '{' || ch === '[') {
      opened.push({ kind: ch === '{' ? 'strengthen' : 'weaken', start: i, contentStart: i + 1 });
    } else if (ch === '}' || ch === ']') {
      const kind = ch === '}' ? 'strengthen' : 'weaken';
      const index = opened.findLastIndex((s) => s.kind === kind);
      if (index < 0) errors.push({ offset: i, message: '대응하는 여는 괄호가 없습니다.' });
      else close(index, i, i + 1);
    }
    i++;
  }
  for (const scope of opened)
    errors.push({
      offset: scope.start,
      message: '가중치 구간이 닫히지 않았습니다. 괄호 또는 ::로 닫으세요.',
    });
  scopes.sort((a, b) => a.start - b.start);
  return { text, scopes, errors, warnings };
}

/** 저장 가능한 초안과 제작 요청 가능한 가이드를 구분합니다. */
export function inspectWeightedGuide(input: unknown, availableFiles: ReadonlySet<string>) {
  const parsed = weightedGuideSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, errors: parsed.error.issues.map((e) => e.message), analysis: null };
  const guide = parsed.data;
  const analysis = inspectWeights(guide.text);
  const errors = analysis.errors.map((e) => `${e.offset + 1}번째 위치: ${e.message}`);
  if (!guide.text.trim()) errors.push('기준 이미지에서 확인한 태그를 적으세요.');
  // 판독 응답을 통째로 붙이면 [comp] 같은 제목 줄이 약화 구간으로 읽힙니다.
  for (const found of responseHeadingLines(guide.text))
    errors.push(
      `가이드 원문 ${found.line}행에 판독 응답의 제목 줄(${found.heading})이 그대로 있습니다. 대괄호는 약화 문법으로 읽힙니다. 제목 줄을 지우세요. 화면의 ‘레퍼런스에서 태그 판독 받기’와 CLI의 guide tag-apply는 응답에서 태그만 골라 넣습니다.`,
    );
  if (!guide.target.trim()) errors.push('적용 대상을 적으세요.');
  if (!guide.references.length) errors.push('기준으로 사용할 레퍼런스 이미지를 추가하세요.');
  if (new Set(guide.references.map((r) => r.id)).size !== guide.references.length)
    errors.push('근거 자료 ID가 중복됐습니다.');
  for (const ref of guide.references) {
    if (!availableFiles.has(ref.fileId)) errors.push(`근거 파일을 찾지 못했습니다: ${ref.id}`);
    if (!ref.region.trim()) errors.push(`참고한 영역을 적으세요: ${ref.id}`);
  }
  if (
    guide.acceptedCandidateId &&
    !guide.candidates?.some((c) => c.id === guide.acceptedCandidateId)
  )
    errors.push('채택한 결과 이미지를 찾지 못했습니다.');
  return { ok: errors.length === 0, errors, analysis };
}

export const weightMeaning =
  '가중치 문법: {내용}은 강조, [내용]은 약화이며 괄호를 겹칠수록 그 방향으로 한 단계씩 더 반영합니다. 수치::내용::은 1을 보통으로 둔 상대 강도로, 1보다 크면 더 두드러지게, 1보다 작으면 덜 두드러지게 반영하세요. 약화는 제외가 아니며, 0·음수도 삭제 명령으로 치환하지 말고 가장 약하게 반영하세요.';

/** 레퍼런스 역할과 가이드 원문을 묶어 이미지 제작 요청문을 출력합니다. */
export function compileWeightedGuide(
  input: unknown,
  availableFiles: ReadonlySet<string>,
  maxCharacters?: number,
) {
  const checked = inspectWeightedGuide(input, availableFiles);
  const parsed = weightedGuideSchema.safeParse(input);
  if (!parsed.success) return { ...checked, prompt: '', characters: 0, bytes: 0 };
  const guide = parsed.data;
  const labels = { pose_composition: '포즈·구도', style: '스타일', expression: '표정' };
  const role =
    '눈썹·눈·볼·입·턱의 표정 형태만 가져오고 원본 인물의 얼굴 정체성·장식은 가져오지 마세요.';
  const referenceLines = guide.references.map(
    (ref, index) => `이미지 ${index + 1}: ${ref.region.trim() || '참고 영역 미지정'}`,
  );
  const expressionRules =
    guide.kind === 'expression'
      ? `\n[표정 재현 규칙]\n지정한 얼굴의 표정 하나만 재현한 얼굴 중심 이미지 한 장을 만드세요. 여러 표정이나 시트 전체를 그리지 마세요.\n감정 이름에 맞는 전형적인 표정으로 바꾸지 말고 보이는 형태를 따르세요. 양쪽 눈의 열림과 눈꺼풀 곡률, 눈썹의 높이·기울기, 시선, 입의 벌어짐, 치아 노출, 입꼬리 높이와 좌우 비대칭을 각각 원본과 맞추세요. 가늘게 열린 눈을 감긴 눈으로 바꾸거나 미소를 더 크게 만들지 마세요.\n시선은 카메라가 아니라 얼굴을 기준으로 옮기세요. 원본에서 눈동자가 눈 안에서 어느 쪽으로 얼마나 치우쳤는지를 정면 얼굴의 두 눈에 같은 방향·같은 정도로 적용하세요. 원본이 고개를 돌린 채 카메라를 보고 있었다면, 정면 얼굴에서는 눈동자가 고개를 돌렸던 반대쪽으로 치우친 모습이 됩니다. 원본에서 눈동자가 눈 가운데에 있으면 가운데에 두세요.\n표정은 원본에서 가져오되 촬영 방향과 고개 자세는 정면으로 통일하세요. 얼굴을 카메라에 정면으로 향하게 하고 좌우 회전(yaw), 위아래 숙임(pitch), 옆으로 기울임(roll)을 모두 없애세요. 이마 중앙·콧대·인중·턱 중앙을 화면의 수직 중심축에 놓고 눈의 기본 배치선을 수평으로 두세요. 원근에 따른 한쪽 얼굴의 축소나 비스듬한 윤곽을 없애세요. 표정의 비대칭은 지정 원본에서 실제로 보이는 경우에만 유지하세요. 원본에 없는 눈 감기, 입 벌리기, 치아 노출이나 눈썹 변화를 새로 추가하지 마세요. 두 눈의 높이 차이와 두 입꼬리의 높이 차이가 같은 방향으로 함께 기울어 있으면 얼굴 전체의 기울기로 보고 없애세요. 한쪽 눈이나 한쪽 입꼬리·눈썹만 다르면 표정의 비대칭으로 보고 유지하세요. 이마부터 턱까지 얼굴 부위만 화면 중앙에 크게 배치하세요. 머리카락·두피·귀·목·어깨·몸·의상·장신구를 그리지 마세요. 민머리 인물의 머리 전체나 흉상이 아니라, 이마·눈썹·눈·코·볼·입·턱으로 이루어진 얼굴 영역만 표현하세요. 얼굴 바깥은 흰색 단색 배경으로 두세요. 얼굴 경계에서 필요한 표정 부위를 잘라내지 마세요.\n[그릴 얼굴]\n적용 대상(${guide.target.trim() || '미지정'})은 이 표정을 나중에 적용할 인물의 이름입니다. 이번 이미지에서 그 인물이나 원본 인물의 얼굴을 그리라는 뜻이 아닙니다. 특정 인물이 아닌 표정 재현용 중립 얼굴 하나를 그리세요. 그림체와 눈·코·입의 크기 비율은 원본 그림을 따르되, 색은 쓰지 말고 무채색 회색의 명도 차이만 쓰세요: 피부는 중간 회색, 눈 흰자와 치아는 밝은 회색, 눈동자와 입 안은 어두운 회색, 입술은 피부보다 조금 어두운 회색. 눈동자 위치와 치아 노출이 또렷하게 읽혀야 합니다. 머리색·눈동자 색·화장·점·주근깨·흉터·문신·피어싱·속눈썹 장식처럼 원본 인물을 알아볼 수 있는 표식은 넣지 마세요.`
      : '';
  const purpose =
    guide.kind === 'expression'
      ? '재현 시험 이미지'
      : guide.kind === 'style'
        ? '기준 이미지 선택'
        : '기준 이미지 제작';
  const poseRules =
    guide.kind === 'pose_composition'
      ? [
          '[포즈·구도 재현 규칙]',
          '원본에서 보이는 머리·몸통의 회전, 어깨·팔꿈치·손목·골반·무릎·발의 위치와 팔다리의 겹침을 유지하세요.',
          '카메라 방향·높이와 화면 비율, 인물의 위치·크기·여백·잘림을 유지하세요. 자세를 펴거나 화면 밖 신체를 보이게 하려고 줌아웃하지 마세요. 화면 기준은 첨부한 레퍼런스 이미지 전체입니다. 지정하지 않은 인물이 있던 자리는 배경으로 비워 두고, 지정 인물을 가운데로 옮기거나 확대하지 마세요.',
          '적용 대상으로 지정한 인물만 그리세요. 지정 인물이 여러 명이면 원본과 같은 인원수로 그리고, 인물 사이의 거리·앞뒤 순서·겹침과 서로 닿는 부위를 원본대로 유지하세요. 지정하지 않은 인물은 그리지 마세요. 적용 대상에 적힌 이름이 원본의 어느 인물인지는 [첨부할 레퍼런스]의 영역 설명과 [관계·범위 보완]을 따르세요. 거기에 적혀 있지 않으면 적용 대상에 적힌 순서대로 화면 왼쪽 인물부터 대응시키세요.',
          '지정 인물마다 얼굴·머리카락·의상·장신구를 제거하고 성별이 드러나지 않는 회색 무광 마네킹 한 명으로 바꾸세요. 여러 명이면 모두 같은 마네킹 형태와 색으로 만드세요. 원본의 몸 윤곽은 체형 기준으로 쓰지 말고 관절 위치와 회전만 가져오세요. 몸통은 가슴의 독립된 돌출이 없는 완만한 단일 덩어리로 만들고, 흉곽부터 골반까지 양옆을 거의 곧게 이으세요. 골반 폭은 흉곽과 비슷하게, 팔·다리는 근육·지방 굴곡 없이 관절 쪽으로 조금씩 가늘어지는 매끈한 원기둥 형태로 만드세요. 팔다리 길이와 머리 크기의 비율은 원본의 관절 위치를 따르세요.',
          '몸통과 팔다리는 끊기지 않는 입체 형태로 연결하세요. 팔꿈치·무릎의 관절 경계와 흉곽·복부·골반의 방향을 읽을 수 있도록 표면에 얇은 구획선을 그리세요. 구획선은 표면 표시일 뿐 몸을 분리하거나 가슴·허리 굴곡을 강조하지 않습니다. 머리에는 눈·코·입을 그리지 말고, 얼굴 쪽 면에만 이마에서 턱까지의 세로 중심선과 눈높이의 가로선을 얇게 그려 머리가 향한 방향을 읽을 수 있게 하세요. 뒤통수 쪽에는 이 선을 그리지 마세요. 구형 관절·연결봉·기계 부품은 그리지 마세요.',
          guide.propHandling ? propHandlingText[guide.propHandling] : '손에 든 소품 처리: 미선택',
          '배경은 밝은 단색으로 하고 글자·패널은 넣지 마세요.',
        ].join('\n')
      : '';
  const intro =
    guide.kind === 'pose_composition'
      ? '첨부한 레퍼런스에서 적용 대상으로 지정한 인물의 자세와 화면 배치를 포즈·구도 기준 이미지로 만드세요.'
      : guide.kind === 'style'
        ? '스타일 기준 이미지는 첨부한 원본 전체 또는 지정 영역을 그대로 사용하세요. 생성 시험 이미지는 비교 자료이며 기준 이미지를 대체하지 않습니다.'
        : `첨부한 레퍼런스 이미지의 지정 영역과 시각적 특징을 기준으로 한 장의 결과 이미지를 만드세요. ${role}`;
  // 사용자 태그와 고정 재현 규칙이 부딪칠 때 생성 모델이 임의로 고르지 않게 합니다.
  const precedence = {
    pose_composition:
      '[가이드 원문]이 위 재현 규칙과 충돌하면 재현 규칙을 따르세요. 의상·얼굴·표정·색 태그는 그리지 말고 무시하세요.',
    expression:
      '[가이드 원문]이 위 재현 규칙과 충돌하면 재현 규칙을 따르세요. smile·angry 같은 감정 이름 태그는 원본에서 보이는 형태를 확인하는 참고로만 쓰고, 그 감정의 전형적인 표정으로 바꾸지 마세요.',
    style: '[가이드 원문]은 선·채색·명암·질감 특징만 뜻합니다. 인물·사물·구도 태그는 무시하세요.',
  }[guide.kind];
  const prompt = `[${labels[guide.kind]} ${purpose} / 적용 대상: ${guide.target}]\n${intro}\n[첨부할 레퍼런스]\n${referenceLines.join('\n') || '레퍼런스 이미지 없음'}${expressionRules}${poseRules ? `\n${poseRules}` : ''}${guide.text.trim() ? `\n${weightMeaning}\n${precedence}\n[가이드 원문]\n${guide.text}` : ''}${guide.supplement.trim() ? `\n${supplementSection(guide)}` : ''}`;
  const errors = [...checked.errors];
  if (guide.kind === 'pose_composition' && !guide.propHandling)
    errors.push('손에 든 소품을 어떻게 처리할지 고르세요.');
  const characters = [...prompt].length;
  if (maxCharacters !== undefined) {
    if (!Number.isInteger(maxCharacters) || maxCharacters <= 0)
      errors.push('분량 기준은 양의 정수 문자 수로 지정하세요.');
    else if (characters > maxCharacters)
      errors.push('분량 기준을 초과했습니다. 원문을 자르지 않았습니다.');
  }
  return {
    ...checked,
    ok: errors.length === 0,
    errors,
    prompt,
    characters,
    bytes: new TextEncoder().encode(prompt).length,
  };
}
