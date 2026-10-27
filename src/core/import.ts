import { GROUPS, isGroupId, type GroupId } from './groups.ts';
import { lookup } from './dictionary.ts';
import { makeTag, type DictionaryEntry, type Tag } from './model.ts';

export interface ImportPreview {
  tags: Tag[];
  notes: string[];
  unknowns: string[];
  unprocessed: string[];
  raw: string;
}

/** 추출 응답을 읽습니다. 알 수 없는 제목과 문장은 버리지 않고 검토 영역에 남깁니다. */
export function previewImport(
  raw: string,
  targetId: string,
  fallback: GroupId,
  dictionary: DictionaryEntry[],
): ImportPreview {
  const result: ImportPreview = { tags: [], notes: [], unknowns: [], unprocessed: [], raw };
  let section: GroupId | 'notes' | 'unknowns' | 'unprocessed' = fallback;
  let explicitGroup = false;
  for (const original of raw.split(/\r?\n/)) {
    const line = original.trim();
    if (!line || /^```/.test(line)) continue;
    const heading = line.match(/^(?:\[([^\]]+)\]|#{1,3}\s+(.+))$/);
    if (heading) {
      const label = (heading[1] ?? heading[2]).split('/')[0].trim();
      const group = GROUPS.find((item) => item.label === label)?.id;
      section = isGroupId(label)
        ? label
        : (group ?? (label === 'notes' || label === 'unknowns' ? label : 'unprocessed'));
      explicitGroup = isGroupId(section);
      if (section === 'unprocessed') result.unprocessed.push(original);
      continue;
    }
    if (section === 'notes' || section === 'unknowns' || section === 'unprocessed') {
      result[section].push(original);
      continue;
    }
    for (const value of line
      .replace(/^[-*]\s+/, '')
      .split(/[,，]/)
      .map((text) => text.trim())
      .filter(Boolean)) {
      if (value.length > 300 || /[{}[\]:]/.test(value) || value.split(/\s+/).length > 5) {
        result.unprocessed.push(value);
        continue;
      }
      const entry = lookup(value, dictionary);
      const tag = makeTag(entry?.text ?? value, targetId, section, entry);
      // 응답의 명시적인 그룹은 사전 자동 분류보다 우선합니다.
      if (explicitGroup) tag.group = section;
      tag.source = { kind: 'external', raw: original, referenceId: '' };
      result.tags.push(tag);
    }
  }
  return result;
}
