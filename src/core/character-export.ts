import type { CharacterRun } from './character-runs.ts';
export type ExportRun = Pick<CharacterRun, 'id' | 'revision' | 'prompt' | 'images' | 'submission'> & {
  sourceMap?: { text: string; source: string }[];
};

const escape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** 고정된 제출 기록을 오프라인에서 열 수 있게 만듭니다. 파일 누락 시 전체 내보내기를 거부합니다. */
export function characterExport(
  run: ExportRun,
  mode: 'prepared' | 'submitted',
  images: ReadonlyMap<string, string>,
  contextLabel = '',
) {
  if (mode === 'submitted' && !run.submission) throw new Error('실제 제출 기록이 없습니다.');
  const prompt = mode === 'submitted' ? run.submission!.prompt : run.prompt;
  const files = mode === 'submitted' ? run.submission!.fileIds : run.images.map((i) => i.fileId);
  const cards = files.map((fileId, index) => {
    const data = images.get(fileId);
    if (
      !/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(fileId) ||
      !data ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)
    )
      throw new Error(`이미지 ${index + 1} 파일을 읽지 못했습니다. 내보내기를 취소했습니다.`);
    const info = run.images.find((i) => i.fileId === fileId);
    const role =
      mode === 'prepared' && info
        ? `${info.role}${info.ignore ? ` · 제외: ${info.ignore}` : ''}`
        : '실제 제출 순서입니다. 역할은 실제 제출문에서 확인하세요.';
    const filename = `${String(index + 1).padStart(2, '0')}-${fileId}`;
    return `<section><h2>이미지 ${index + 1}</h2><p>${escape(role)}</p><a download="${filename}" href="${data}">이미지 ${index + 1} 내려받기</a><p><img src="${data}" alt="첨부 이미지 ${index + 1}"></p></section>`;
  });
  const title =
    escape(contextLabel) +
    (mode === 'prepared' ? '준비한 제출 자료 · 실제 제출 전' : '기록한 실제 제출 자료');
  const sameAsPrepared =
    mode === 'prepared' ||
    (run.submission?.prompt === run.prompt &&
      run.submission.fileIds.length === run.images.length &&
      run.submission.fileIds.every((file, index) => file === run.images[index].fileId));
  const sourceMap =
    sameAsPrepared && run.sourceMap?.map((item) => item.text).join('\n') === run.prompt
      ? `<section><h2>요청문 문구의 출처</h2>${run.sourceMap.map((item) => `<div><strong>${escape(item.source)}</strong><pre>${escape(item.text)}</pre></div>`).join('')}</section>`
      : '';
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${title}</title><style>body{max-width:960px;margin:32px auto;padding:0 20px;font:16px/1.6 sans-serif;color:#182c3a}textarea{width:100%;min-height:320px;box-sizing:border-box}img{max-width:100%;max-height:600px}section{border-top:1px solid #ccc;margin-top:24px}a{color:#075d91}</style><h1>${title}</h1><p>작업 버전 ${run.revision} · 기록 ${escape(run.id)}</p><p>아래 입력과 이미지를 번호 순서대로 외부 서비스에 첨부하세요. 이 파일은 생성 요청을 보내지 않습니다. 앱으로 돌아와 실제 제출 내용과 결과를 기록하세요.</p><h2>입력</h2><a download="prompt.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(prompt)}">요청문 내려받기</a><textarea readonly aria-label="제출문">${escape(prompt)}</textarea>${cards.join('')}${sourceMap}</html>`;
}
