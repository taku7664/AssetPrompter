import { z } from 'zod';

// 서버가 돌려주는 입력 검사 메시지를 한국어로 맞추고, 어느 칸이 문제인지 함께 적습니다.
z.config({
  localeError: z.locales.ko().localeError,
  customError: (issue) => {
    if (issue.code === 'too_small' && issue.origin === 'string')
      return issue.minimum === 1 ? '비워 둘 수 없습니다' : `${issue.minimum}자 이상 적으세요`;
    if (issue.code === 'too_big' && issue.origin === 'string')
      return `${issue.maximum}자 이하로 줄이세요`;
    if (issue.code === 'too_small' && issue.origin === 'array')
      return issue.minimum === 1 ? '하나 이상 필요합니다' : `${issue.minimum}개 이상 필요합니다`;
    if (issue.code === 'too_big' && issue.origin === 'array')
      return `${issue.maximum}개까지만 넣을 수 있습니다`;
    if (issue.code === 'invalid_type') return '값 형식이 맞지 않습니다';
    return undefined;
  },
});

const labels: Record<string, string> = {
  name: '이름',
  goal: '생성 목표',
  subjects: '대상',
  relations: '관계',
  action: '행동',
  subjectPart: '주체의 부위',
  targetPart: '상대의 부위',
  assets: '기준 자료',
  originalAssets: '원본 자료',
  guides: '가이드',
  changes: '변경',
  reason: '이유',
  value: '값',
  components: '구성품',
  constraints: '조건',
  exclusions: '배타 관계',
  unknowns: '미확정',
  panels: '패널',
  title: '패널 내용',
  references: '참조 이미지',
  useFor: '참고 영역',
  region: '참고 영역',
  role: '가져올 특징',
  ignore: '가져오지 않을 특징',
  text: '원문',
  target: '적용 대상',
  supplement: '관계·범위 보완',
  fields: '조건',
  label: '항목 이름',
  images: '기준 이미지',
  garment: '기준복',
  maxCharacters: '문자 수 상한',
  evidence: '근거',
  candidates: '후보',
  instruction: '보완 내용',
  preserve: '유지할 내용',
};

function describePath(path: PropertyKey[]) {
  const parts: string[] = [];
  for (let i = 0; i < path.length; i += 1) {
    const key = path[i];
    if (typeof key === 'symbol') continue;
    if (typeof key === 'number') continue;
    if (key === 'draft' && i === 0) continue;
    const next = path[i + 1];
    const label = labels[key] ?? key;
    parts.push(typeof next === 'number' ? `${label} ${next + 1}` : label);
  }
  return parts.join(' › ');
}

/** 첫 문제만이 아니라 모든 문제를 칸 이름과 함께 한 줄씩 돌려줍니다. */
export function describeIssues(error: z.ZodError) {
  const lines = error.issues.map((issue) => {
    const where = describePath(issue.path);
    return where ? `${where}: ${issue.message}` : issue.message;
  });
  return `입력을 확인하세요. ${[...new Set(lines)].join('\n')}`;
}
