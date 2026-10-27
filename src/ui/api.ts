import type { ReferenceImage, Work } from '../core/model.ts';
import type { Preset, PresetPayload } from '../core/presets.ts';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok)
    throw new ApiError(body.error ?? '요청을 처리하지 못했습니다.', response.status);
  return body as T;
}
export const api = {
  presets: () =>
    request<{ id: string; name: string; version: number; tags: number; images: number }[]>(
      '/presets',
    ),
  preset: (id: string, version: number) =>
    request<Preset>(`/presets/${encodeURIComponent(id)}/${version}`),
  savePreset: (id: string, expectedVersion: number, name: string, payload: PresetPayload) =>
    request<Preset>('/presets', {
      method: 'POST',
      body: JSON.stringify({ id, expectedVersion, name, payload }),
    }),
  upload: async (file: File): Promise<ReferenceImage> => {
    const response = await fetch('/api/images', {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
      body: file,
    });
    const body = await response.json();
    if (!response.ok)
      throw new ApiError(body.error ?? '이미지를 등록하지 못했습니다.', response.status);
    return body as ReferenceImage;
  },
  draft: () => request<{ work: Work; revision: number }>('/draft'),
  saveDraft: (work: Work, revision: number) =>
    request<{ revision: number }>('/draft', {
      method: 'PUT',
      body: JSON.stringify({ work, revision }),
    }),
  list: () => request<{ id: string; name: string; updatedAt: string }[]>('/works'),
  load: (id: string) => request<Work>(`/works/${encodeURIComponent(id)}`),
  save: (work: Work) =>
    request<{ ok: boolean }>('/works', { method: 'POST', body: JSON.stringify(work) }),
};
