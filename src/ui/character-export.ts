import { characterExport } from '../core/character-export.ts';
import type { CharacterRun } from '../core/character-runs.ts';

/** 서버의 원본 바이트를 포함한 단일 HTML 파일을 내려받습니다. 원본 이미지는 변경하지 않습니다. */
export async function downloadCharacterExport(run: CharacterRun, mode: 'prepared' | 'submitted') {
  const files = mode === 'submitted' ? run.submission?.fileIds : run.images.map((i) => i.fileId);
  if (!files?.length) throw new Error('내보낼 이미지가 없습니다.');
  const images = new Map<string, string>();
  for (const file of new Set(files)) {
    const response = await fetch(`/api/images/${encodeURIComponent(file)}`);
    if (!response.ok) throw new Error('첨부 이미지가 없습니다. 내려받기를 취소했습니다.');
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
      void response.blob().then((blob) => reader.readAsDataURL(blob), reject);
    });
    images.set(file, data);
  }
  const html = characterExport(run, mode, images);
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `character-${run.id}-${mode}.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
