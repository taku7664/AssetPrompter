import { useMemo, useState } from 'react';
import { GROUPS, groupLabel, type GroupId } from '../core/groups.ts';
import { previewImport } from '../core/import.ts';
import { applyImport } from '../core/references.ts';
import type { Work } from '../core/model.ts';
import { Dialog } from './shared/Dialog.tsx';

interface Props {
  work: Work;
  targetId: string;
  initial: string;
  group: GroupId;
  imageId?: string;
  onClose: () => void;
  onApply: (work: Work, ids: string[]) => void;
}
export function ImportDialog({
  work,
  targetId,
  initial,
  group,
  imageId = '',
  onClose,
  onApply,
}: Props) {
  const [raw, setRaw] = useState(initial);
  const [target, setTarget] = useState(targetId);
  const [source, setSource] = useState(imageId);
  const [fallback, setFallback] = useState(group);
  const [replace, setReplace] = useState(false);
  const [excluded, setExcluded] = useState<number[]>([]);
  const preview = useMemo(
    () => previewImport(raw, target, fallback, work.dictionary),
    [raw, target, fallback, work.dictionary],
  );
  return (
    <Dialog title="추출 응답 검토·붙여넣기" onClose={onClose}>
      <div className="form-row">
        <label className="field">
          적용 대상
          <select
            aria-label="가져올 대상"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          >
            {work.targets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          출처 이미지
          <select
            aria-label="추출 출처"
            value={source}
            onChange={(event) => setSource(event.target.value)}
          >
            <option value="">이미지 없음 / 텍스트</option>
            {work.images.map((image) => (
              <option key={image.id} value={image.id}>
                {image.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        그룹이 없는 태그의 기본 분류
        <select
          aria-label="기본 그룹"
          value={fallback}
          onChange={(event) => setFallback(event.target.value as GroupId)}
        >
          {GROUPS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        태그 또는 외부 서비스 응답
        <textarea
          aria-label="추출 응답 원문"
          autoFocus
          rows={7}
          value={raw}
          maxLength={100000}
          onChange={(event) => {
            setRaw(event.target.value);
            setExcluded([]);
          }}
          placeholder={'[hair]\nshort_hair, black_hair\n\n[notes]\n앞머리 모양은 이미지 참고'}
        />
      </label>
      <p>
        {preview.tags.length - excluded.length}개 태그 적용 · 설명 {preview.notes.length}개 · 미확정{' '}
        {preview.unknowns.length}개 · 읽지 못한 내용 {preview.unprocessed.length}개
      </p>
      <div className="import-tags">
        {preview.tags.map((tag, index) => (
          <label key={tag.id}>
            <input
              type="checkbox"
              checked={!excluded.includes(index)}
              onChange={() =>
                setExcluded((current) =>
                  current.includes(index)
                    ? current.filter((value) => value !== index)
                    : [...current, index],
                )
              }
            />
            <span>{tag.text}</span>
            <small>{groupLabel(tag.group)}</small>
          </label>
        ))}
      </div>
      {(
        [
          ['설명', preview.notes],
          ['미확정', preview.unknowns],
          ['읽지 못한 내용', preview.unprocessed],
        ] as const
      ).map(
        ([title, lines]) =>
          lines.length > 0 && (
            <details key={title} open>
              <summary>{title} · 원문과 함께 보관</summary>
              <pre className="import-remainder">{lines.join('\n')}</pre>
            </details>
          ),
      )}
      <div className="radio-row">
        <label>
          <input type="radio" checked={!replace} onChange={() => setReplace(false)} />
          현재 태그에 추가
        </label>
        <label>
          <input type="radio" checked={replace} onChange={() => setReplace(true)} />
          선택 대상의 태그 교체
        </label>
      </div>
      {replace && (
        <p className="warning-text">
          {work.targets.find((item) => item.id === target)?.name}의 기존 태그{' '}
          {work.tags.filter((tag) => tag.targetId === target).length}개를 교체합니다. 다른 대상과
          참조는 유지하며 되돌릴 수 있습니다.
        </p>
      )}
      <button
        className="primary"
        disabled={!raw.trim()}
        onClick={() => {
          const next = applyImport(
            work,
            preview,
            target,
            source,
            replace,
            preview.tags.map((_, index) => index).filter((index) => !excluded.includes(index)),
          );
          onApply(next, next.imports.at(-1)!.tagIds);
        }}
      >
        검토 내용 적용
      </button>
      <p className="muted">
        태그로 읽지 못한 내용도 원문과 함께 보관합니다. 설명을 생성에 넣으려면 그룹 설명으로 따로
        지정하세요.
      </p>
    </Dialog>
  );
}
