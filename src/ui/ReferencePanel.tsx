import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Copy,
  Images,
  Maximize2,
  Plus,
  Trash2,
} from 'lucide-react';
import { GROUPS, groupLabel, type GroupId } from '../core/groups.ts';
import { extractionPrompt, imageUrl } from '../core/references.ts';
import type { Work } from '../core/model.ts';
import { api } from './api.ts';
import { Dialog } from './shared/Dialog.tsx';

interface Props {
  work: Work;
  targetId: string;
  change: (update: (work: Work) => Work) => void;
  notify: (text: string) => void;
  onImport: (imageId: string) => void;
}
export function ReferencePanel({ work, targetId, change, notify, onImport }: Props) {
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [groups, setGroups] = useState<GroupId[]>([]);
  const [group, setGroup] = useState<GroupId>('hair');
  const [scope, setScope] = useState('');
  const [ignore, setIgnore] = useState('');
  const image = work.images.find((item) => item.id === chosen) ?? work.images[0];
  const bindings = work.bindings.filter(
    (item) => item.imageId === image?.id && item.targetId === targetId,
  );
  const prompt = image
    ? extractionPrompt(
        image.name,
        groups,
        bindings
          .filter((item) => groups.includes(item.group))
          .map((item) => item.scope)
          .filter(Boolean)
          .join(', '),
        bindings
          .filter((item) => groups.includes(item.group))
          .map((item) => item.ignore)
          .filter(Boolean)
          .join(', '),
      )
    : '';

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let added = 0;
    for (const file of Array.from(files)) {
      try {
        const uploaded = await api.upload(file);
        change((current) => ({ ...current, images: [...current.images, uploaded] }));
        setChosen(uploaded.id);
        added++;
      } catch (reason) {
        notify(`${file.name}: ${(reason as Error).message}`);
        setBusy(false);
        return;
      }
    }
    setBusy(false);
    notify(`${added}개 이미지를 등록했습니다`);
  }
  function reorder(direction: -1 | 1) {
    if (!image) return;
    const index = work.images.findIndex((item) => item.id === image.id);
    const destination = index + direction;
    if (destination < 0 || destination >= work.images.length) return;
    change((current) => {
      const images = [...current.images];
      [images[index], images[destination]] = [images[destination], images[index]];
      return { ...current, images };
    });
  }
  return (
    <section className="panel reference-panel">
      <div className="panel-title">
        <Images size={18} />
        <h2>참조 이미지</h2>
        <span className="muted">{work.images.length}장</span>
      </div>
      <label className={`file-button ${busy ? 'busy' : ''}`}>
        <Plus size={15} />
        {busy ? '등록 중…' : '이미지 추가'}
        <input
          aria-label="참조 이미지 파일"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={busy}
          onChange={(event) => {
            void upload(event.target.files);
            event.target.value = '';
          }}
        />
      </label>
      {!image && (
        <p className="muted">
          원본 이미지나 준비한 부분 이미지를 등록하세요. PNG·JPEG·WebP, 파일당 20MB까지 지원합니다.
        </p>
      )}
      <div className="reference-strip">
        {work.images.map((item, index) => (
          <button
            key={item.id}
            className={image?.id === item.id ? 'active' : ''}
            aria-label={`${item.name} 선택`}
            onClick={() => setChosen(item.id)}
          >
            <img src={imageUrl(item.fileId)} alt={item.name} />
            <span>{index + 1}</span>
          </button>
        ))}
      </div>
      {image && (
        <>
          <button
            className="reference-preview"
            aria-label="참조 이미지 확대"
            onClick={() => setZoom(true)}
          >
            <img src={imageUrl(image.fileId)} alt={image.name} />
            <span>
              <Maximize2 size={14} /> 확대
            </span>
          </button>
          <div className="detail-form">
            <label>
              이미지 이름
              <input
                aria-label="이미지 이름"
                value={image.name}
                maxLength={300}
                onChange={(event) => {
                  if (event.target.value.trim())
                    change((current) => ({
                      ...current,
                      images: current.images.map((item) =>
                        item.id === image.id ? { ...item, name: event.target.value } : item,
                      ),
                    }));
                }}
              />
            </label>
            <label>
              자료 구분
              <select
                aria-label="참조 자료 구분"
                value={image.kind}
                onChange={(event) =>
                  change((current) => ({
                    ...current,
                    images: current.images.map((item) =>
                      item.id === image.id
                        ? { ...item, kind: event.target.value as typeof image.kind }
                        : item,
                    ),
                  }))
                }
              >
                <option value="source">원본 자료</option>
                <option value="candidate">생성 후보 · 미채택</option>
                <option value="adopted">검토 후 채택한 자료</option>
              </select>
            </label>
            <label>
              출처 메모
              <input
                aria-label="이미지 출처 메모"
                value={image.sourceNote}
                onChange={(event) =>
                  change((current) => ({
                    ...current,
                    images: current.images.map((item) =>
                      item.id === image.id ? { ...item, sourceNote: event.target.value } : item,
                    ),
                  }))
                }
              />
            </label>
          </div>
          {image.kind === 'candidate' && (
            <p className="warning-text">
              미채택 후보입니다. 검토 후 채택하기 전에는 제출 기준으로 사용하지 않습니다.
            </p>
          )}
          <div className="button-row">
            <button
              aria-label="이미지 순서 앞으로"
              disabled={work.images[0].id === image.id}
              onClick={() => reorder(-1)}
            >
              <ArrowUp size={14} />
            </button>
            <button
              aria-label="이미지 순서 뒤로"
              disabled={work.images.at(-1)!.id === image.id}
              onClick={() => reorder(1)}
            >
              <ArrowDown size={14} />
            </button>
            <span className="muted">목록 순서대로 첨부 번호를 정합니다</span>
          </div>
          <details open>
            <summary>이 대상에서 가져올 특징</summary>
            <div className="binding-list">
              {bindings.map((binding) => (
                <div key={binding.id}>
                  <strong>{groupLabel(binding.group)}</strong>
                  <p>
                    {binding.scope || '그룹의 시각 특징'}
                    {binding.ignore && (
                      <>
                        <br />
                        제외: {binding.ignore}
                      </>
                    )}
                  </p>
                  <button
                    className="icon-button ghost danger"
                    aria-label={`${groupLabel(binding.group)} 역할 제거`}
                    onClick={() =>
                      change((current) => ({
                        ...current,
                        bindings: current.bindings.filter((item) => item.id !== binding.id),
                      }))
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <form
              className="detail-form"
              onSubmit={(event) => {
                event.preventDefault();
                change((current) => ({
                  ...current,
                  bindings: [
                    ...current.bindings,
                    {
                      id: crypto.randomUUID(),
                      targetId,
                      imageId: image.id,
                      group,
                      scope: scope.trim(),
                      ignore: ignore.trim(),
                    },
                  ],
                }));
                setScope('');
                setIgnore('');
                notify('참조 역할을 연결했습니다');
              }}
            >
              <label>
                역할 그룹
                <select
                  aria-label="참조 역할 그룹"
                  value={group}
                  onChange={(event) => setGroup(event.target.value as GroupId)}
                >
                  {GROUPS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                가져올 특징
                <input
                  aria-label="참조에서 가져올 특징"
                  value={scope}
                  onChange={(event) => setScope(event.target.value)}
                  placeholder="예: 얼굴과 머리 모양"
                />
              </label>
              <label>
                가져오지 않을 특징
                <input
                  aria-label="참조에서 제외할 특징"
                  value={ignore}
                  onChange={(event) => setIgnore(event.target.value)}
                  placeholder="예: 의상, 배경"
                />
              </label>
              <button type="submit" disabled={!scope.trim()}>
                역할 연결
              </button>
            </form>
          </details>
          <div className="button-row">
            <button
              onClick={() => {
                setGroups([...new Set(bindings.map((item) => item.group))]);
                setRequestOpen(true);
              }}
            >
              <Copy size={14} />
              태그 추출 요청
            </button>
            <button onClick={() => onImport(image.id)}>
              <ClipboardPaste size={14} />
              응답 붙여넣기
            </button>
          </div>
        </>
      )}
      {zoom && image && (
        <Dialog title={image.name} onClose={() => setZoom(false)}>
          <img className="zoom-image" src={imageUrl(image.fileId)} alt={image.name} />
          <p className="muted">
            {image.width} × {image.height} ·{' '}
            {image.kind === 'source'
              ? '원본 자료'
              : image.kind === 'candidate'
                ? '생성 후보'
                : '채택 자료'}
          </p>
        </Dialog>
      )}
      {requestOpen && image && (
        <Dialog title="외부 서비스에 태그 추출 요청" onClose={() => setRequestOpen(false)}>
          <p>
            이 이미지에서 추출할 범위를 고르세요. 요청문과 이미지를 외부 서비스에 직접 제출하세요.
          </p>
          <div className="scope-checkboxes">
            {GROUPS.map((item) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={groups.includes(item.id)}
                  onChange={() =>
                    setGroups((current) =>
                      current.includes(item.id)
                        ? current.filter((id) => id !== item.id)
                        : [...current, item.id],
                    )
                  }
                />
                {item.label}
              </label>
            ))}
          </div>
          <textarea
            aria-label="태그 추출 요청문"
            className="output-text"
            rows={12}
            readOnly
            value={groups.length ? prompt : ''}
            placeholder="추출할 그룹을 선택하세요"
          />
          <button
            className="primary"
            disabled={!groups.length}
            onClick={() =>
              void navigator.clipboard
                .writeText(prompt)
                .then(() => notify('추출 요청문을 복사했습니다'))
                .catch(() => notify('복사하지 못했습니다. 요청문을 직접 선택해 복사하세요.'))
            }
          >
            요청문 복사
          </button>
          <a className="text-link" href={imageUrl(image.fileId)} download={image.name}>
            이미지 파일 받기
          </a>
        </Dialog>
      )}
    </section>
  );
}
