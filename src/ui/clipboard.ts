import { z } from 'zod';
import { tagSchema, type Tag } from '../core/model.ts';

const MIME = 'application/x-assetprompter-tags+json';
const envelope = z.object({
  format: z.literal('assetprompter-tags-v1'),
  tags: z.array(tagSchema).max(10000),
});
const payload = (tags: Tag[]) => JSON.stringify({ format: 'assetprompter-tags-v1', tags });
export const plainTags = (tags: Tag[]) => tags.map((tag) => tag.text).join(', ');
const asHtml = (tags: Tag[]) =>
  `<div data-assetprompter="${encodeURIComponent(payload(tags))}">${plainTags(tags).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</div>`;

export function parseClipboard(json: string): Tag[] | null {
  try {
    const parsed = envelope.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data.tags : null;
  } catch {
    return null;
  }
}
function fromHtml(html: string) {
  try {
    const data = new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelector('[data-assetprompter]')
      ?.getAttribute('data-assetprompter');
    return data ? parseClipboard(decodeURIComponent(data)) : null;
  } catch {
    return null;
  }
}
export function writeClipboardEvent(data: DataTransfer, tags: Tag[]) {
  data.setData('text/plain', plainTags(tags));
  data.setData('text/html', asHtml(tags));
  data.setData(MIME, payload(tags));
}
export function readClipboardEvent(data: DataTransfer) {
  return {
    tags: parseClipboard(data.getData(MIME)) ?? fromHtml(data.getData('text/html')),
    text: data.getData('text/plain'),
  };
}
export async function writeClipboard(tags: Tag[]) {
  await navigator.clipboard.write([
    new ClipboardItem({
      'text/plain': new Blob([plainTags(tags)], { type: 'text/plain' }),
      'text/html': new Blob([asHtml(tags)], { type: 'text/html' }),
    }),
  ]);
}
export async function readClipboard() {
  const items = await navigator.clipboard.read();
  let text = '';
  for (const item of items) {
    if (item.types.includes('text/html')) {
      const tags = fromHtml(await (await item.getType('text/html')).text());
      if (tags) return { tags, text: plainTags(tags) };
    }
    if (item.types.includes('text/plain')) text += await (await item.getType('text/plain')).text();
  }
  return { tags: null, text };
}
export const isTextEditing = (element: EventTarget | null) =>
  element instanceof HTMLElement &&
  Boolean(element.closest('input, textarea, select, [contenteditable="true"]'));
