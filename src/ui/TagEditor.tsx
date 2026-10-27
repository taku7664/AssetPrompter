import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ClipboardPaste,
  Copy,
  Scissors as Cut,
  Eye,
  EyeOff,
  GripVertical,
  HelpCircle,
  Plus,
  Search,
  Tag as TagIcon,
  Trash2,
} from 'lucide-react';
import { GROUPS, groupLabel, type GroupId } from '../core/groups.ts';
import { insertTags, moveTags, nudgeTags, selectRange } from '../core/edit.ts';
import { lookup, matchesTag, searchDictionary } from '../core/dictionary.ts';
import { makeTag, type DictionaryEntry, type Tag, type Work } from '../core/model.ts';
import { previewImport } from '../core/import.ts';
import {
  isTextEditing,
  readClipboard,
  readClipboardEvent,
  writeClipboard,
  writeClipboardEvent,
} from './clipboard.ts';
import { Dialog } from './Dialog.tsx';

interface Props {
  work: Work;
  targetId: string;
  selected: string[];
  onSelect: (ids: string[]) => void;
  change: (update: (work: Work) => Work) => void;
  onTarget: (id: string) => void;
  undo: () => void;
  redo: () => void;
  notify: (message: string) => void;
  onImport?: (text: string, group: GroupId) => void;
}
export const MOVE_MIME = 'application/x-assetprompter-move';
export function draggedIds(data: DataTransfer, workId: string): string[] {
  try {
    const value = JSON.parse(data.getData(MOVE_MIME));
    return value.workId === workId &&
      Array.isArray(value.ids) &&
      value.ids.every((id: unknown) => typeof id === 'string')
      ? value.ids
      : [];
  } catch {
    return [];
  }
}

export function TagEditor({
  work,
  targetId,
  selected,
  onSelect,
  change,
  onTarget,
  undo,
  redo,
  notify,
  onImport,
}: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<GroupId | ''>('');
  const [adding, setAdding] = useState(false);
  const [addText, setAddText] = useState('');
  const [addGroup, setAddGroup] = useState<GroupId>('unc');
  const [addKo, setAddKo] = useState('');
  const [moveGroup, setMoveGroup] = useState<GroupId | ''>('');
  const [moveTarget, setMoveTarget] = useState('');
  const [help, setHelp] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);
  const anchor = useRef<string | null>(null);
  const selectedSet = new Set(selected);
  const targetTags = work.tags.filter((tag) => tag.targetId === targetId);
  const matchingTags = targetTags.filter((tag) => matchesTag(query, tag, work.dictionary));
  const visible = GROUPS.flatMap((group) =>
    matchingTags.filter((tag) => tag.group === group.id && (!filter || tag.group === filter)),
  );
  const visibleIds = visible.map((tag) => tag.id);
  const selection = work.tags.filter((tag) => selectedSet.has(tag.id));
  const hits = searchDictionary(query, work.dictionary);
  const preview =
    paste === null ? null : previewImport(paste, targetId, filter || 'unc', work.dictionary);

  function select(id: string, shift = false, toggle = false) {
    if (shift) {
      const range = selectRange(visibleIds, anchor.current, id);
      onSelect(toggle ? [...new Set([...selected, ...range])] : range);
    } else if (toggle) {
      onSelect(selectedSet.has(id) ? selected.filter((value) => value !== id) : [...selected, id]);
      anchor.current = id;
    } else {
      onSelect([id]);
      anchor.current = id;
    }
  }
  function remove() {
    change((current) => ({
      ...current,
      tags: current.tags.filter((tag) => !selectedSet.has(tag.id)),
    }));
    onSelect([]);
  }
  function patchSelected(patch: Partial<Tag>) {
    change((current) => ({
      ...current,
      tags: current.tags.map((tag) => (selectedSet.has(tag.id) ? { ...tag, ...patch } : tag)),
    }));
  }
  function pasted(tags: Tag[] | null, text: string) {
    if (tags?.length) {
      const result = insertTags(work, tags, targetId, filter || undefined);
      change(() => result.work);
      onSelect(result.ids);
      setQuery('');
      notify(`${result.ids.length}개 태그를 붙였습니다`);
    } else if (text.trim()) {
      if (onImport) onImport(text, filter || 'unc');
      else setPaste(text);
    } else notify('클립보드에 붙여넣을 태그가 없습니다');
  }
  async function copy(cut = false) {
    if (!selection.length) return;
    try {
      await writeClipboard(selection);
      if (cut) remove();
      notify(`${selection.length}개 태그를 ${cut ? '잘라냈습니다' : '복사했습니다'}`);
    } catch {
      notify('클립보드에 쓰지 못했습니다. 태그를 선택하고 Ctrl+C 또는 Ctrl+X를 사용하세요.');
    }
    setContext(null);
  }
  async function pasteButton() {
    try {
      const data = await readClipboard();
      pasted(data.tags, data.text);
    } catch {
      notify('클립보드를 읽지 못했습니다. Ctrl+V 또는 텍스트 붙여넣기를 사용하세요.');
    }
    setContext(null);
  }
  function add(entry?: DictionaryEntry) {
    const values = (entry?.text ?? addText)
      .split(/[,\n]/)
      .map((text) => text.trim())
      .filter(Boolean);
    if (!values.length) return;
    const tags = values.map((text) =>
      makeTag(
        lookup(text, work.dictionary)?.text ?? text,
        targetId,
        addGroup,
        entry ?? lookup(text, work.dictionary),
      ),
    );
    if (values.length === 1 && addKo) tags[0].ko = addKo;
    const custom = tags
      .filter((tag) => !lookup(tag.text, work.dictionary))
      .map((tag) => ({
        text: tag.text,
        ko: tag.ko,
        group: tag.group,
        slot: tag.slot,
        aliases: [],
      }));
    change((current) => ({
      ...current,
      tags: [...current.tags, ...tags],
      dictionary: [...current.dictionary, ...custom],
    }));
    onSelect(tags.map((tag) => tag.id));
    setQuery('');
    setFilter('');
    setAddText('');
    setAddKo('');
    notify(`${tags.length}개 태그를 추가했습니다`);
  }
  function move() {
    const target = moveTarget || targetId;
    change((current) => moveTags(current, selected, target, moveGroup || undefined));
    onTarget(target);
    onSelect(selected);
    setFilter('');
    setQuery('');
    notify(`${selected.length}개 태그를 옮겼습니다`);
  }
  function drop(event: DragEvent, group: GroupId, before?: string) {
    event.preventDefault();
    event.stopPropagation();
    const ids = draggedIds(event.dataTransfer, work.id);
    if (!ids.length) return;
    change((current) => moveTags(current, ids, targetId, group, before));
    onSelect(ids);
    setFilter('');
    notify(`${ids.length}개 태그를 옮겼습니다`);
  }
  function drag(event: DragEvent, id: string) {
    const ids = selectedSet.has(id) ? selected : [id];
    onSelect(ids);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(MOVE_MIME, JSON.stringify({ workId: work.id, ids }));
  }
  function rowKey(event: KeyboardEvent, id: string) {
    if (isTextEditing(event.target)) return;
    if (event.key === ' ' && event.target === event.currentTarget) {
      event.preventDefault();
      select(id, event.shiftKey, true);
    }
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !event.altKey) {
      event.preventDefault();
      const next = visibleIds[visibleIds.indexOf(id) + (event.key === 'ArrowUp' ? -1 : 1)];
      if (!next) return;
      if (!event.ctrlKey && !event.metaKey) select(next, event.shiftKey);
      document.getElementById(`tag-${next}`)?.focus();
    }
  }
  function rowClick(event: MouseEvent, tag: Tag) {
    if ((event.target as HTMLElement).closest('button,input,select')) return;
    select(tag.id, event.shiftKey, event.ctrlKey || event.metaKey);
  }
  useEffect(() => {
    const keyboard = (event: globalThis.KeyboardEvent) => {
      if (isTextEditing(event.target) || document.querySelector('dialog[open]')) return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        onSelect(visibleIds);
      }
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
      if (event.key === 'Escape') {
        onSelect([]);
        setContext(null);
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected.length) {
        event.preventDefault();
        remove();
      }
      if (event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key) && selected.length) {
        event.preventDefault();
        change((current) => nudgeTags(current, selected, event.key === 'ArrowUp' ? -1 : 1));
      }
    };
    const copying = (event: ClipboardEvent) => {
      if (
        !selection.length ||
        isTextEditing(event.target) ||
        document.querySelector('dialog[open]') ||
        !event.clipboardData
      )
        return;
      event.preventDefault();
      writeClipboardEvent(event.clipboardData, selection);
      if (event.type === 'cut') remove();
      notify(
        `${selection.length}개 태그를 ${event.type === 'cut' ? '잘라냈습니다' : '복사했습니다'}`,
      );
    };
    const pasting = (event: ClipboardEvent) => {
      if (
        isTextEditing(event.target) ||
        document.querySelector('dialog[open]') ||
        !event.clipboardData
      )
        return;
      event.preventDefault();
      const data = readClipboardEvent(event.clipboardData);
      pasted(data.tags, data.text);
    };
    const closing = () => setContext(null);
    document.addEventListener('keydown', keyboard);
    document.addEventListener('copy', copying);
    document.addEventListener('cut', copying);
    document.addEventListener('paste', pasting);
    document.addEventListener('click', closing);
    return () => {
      document.removeEventListener('keydown', keyboard);
      document.removeEventListener('copy', copying);
      document.removeEventListener('cut', copying);
      document.removeEventListener('paste', pasting);
      document.removeEventListener('click', closing);
    };
  });

  return (
    <section className="panel editor-panel" aria-label="태그 편집 영역">
      <div className="panel-title">
        <TagIcon size={18} />
        <h2>태그 편집</h2>
        <span className="muted">
          {targetTags.length}개 · {targetTags.filter((tag) => tag.enabled).length}개 사용
        </span>
        <button
          className="icon-button ghost"
          aria-label="편집 단축키"
          onClick={() => setHelp(true)}
        >
          <HelpCircle size={16} />
        </button>
      </div>
      <div className="editor-toolbar">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="태그 검색"
            placeholder="태그·한국어·별칭 검색"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              onSelect([]);
            }}
          />
        </label>
        <button onClick={() => setAdding(!adding)}>
          <Plus size={15} />
          태그 추가
        </button>
        <button onClick={() => (onImport ? onImport('', filter || 'unc') : setPaste(''))}>
          <ClipboardPaste size={15} />
          텍스트 붙여넣기
        </button>
      </div>
      {query.trim() && (
        <div className="search-summary" role="status">
          <p>
            현재 대상: {matchingTags.length}개 일치 · 현재 그룹에서 {visible.length}개 표시 · 사전:{' '}
            {hits.length}개
          </p>
          {filter && matchingTags.length > visible.length && (
            <button onClick={() => setFilter('')}>그룹 필터 해제</button>
          )}
          {hits.length === 0 && (
            <p>사전에 일치하는 항목이 없습니다. 직접 태그를 추가할 수 있습니다.</p>
          )}
        </div>
      )}
      {hits.length > 0 && (
        <div className="search-results">
          {hits.map((entry) => (
            <button key={entry.text} onClick={() => add(entry)}>
              <Plus size={12} />
              {entry.text}
              <span className="muted">{entry.ko}</span>
            </button>
          ))}
        </div>
      )}
      {adding && (
        <form
          className="add-form"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <input
            autoFocus
            aria-label="추가할 태그"
            placeholder="태그를 쉼표로 구분해 입력"
            value={addText}
            onChange={(event) => setAddText(event.target.value)}
          />
          <select
            aria-label="추가할 그룹"
            value={addGroup}
            onChange={(event) => setAddGroup(event.target.value as GroupId)}
          >
            {GROUPS.map((group) => (
              <option key={group.id} value={group.id}>
                {group.label}
              </option>
            ))}
          </select>
          <input
            aria-label="추가할 한국어 이름"
            placeholder="한국어 이름 (하나씩 추가할 때)"
            value={addKo}
            onChange={(event) => setAddKo(event.target.value)}
          />
          <button type="submit" className="primary" disabled={!addText.trim()}>
            추가
          </button>
        </form>
      )}
      <nav className="group-nav" aria-label="그룹 필터">
        <button
          className={`group-pill ${!filter ? 'chosen' : ''}`}
          onClick={() => {
            setFilter('');
            onSelect([]);
          }}
        >
          전체 {targetTags.length}
        </button>
        {GROUPS.map((group) => (
          <button
            key={group.id}
            style={{ color: group.color }}
            className={`group-pill ${filter === group.id ? 'chosen' : ''}`}
            onClick={() => {
              setFilter(filter === group.id ? '' : group.id);
              onSelect([]);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => drop(event, group.id)}
          >
            {group.label}
            <small>{targetTags.filter((tag) => tag.group === group.id).length || ''}</small>
          </button>
        ))}
      </nav>
      <div className={`selection-toolbar ${selected.length ? 'has-selection' : ''}`}>
        <button
          className="ghost"
          aria-label="보이는 태그 전체 선택"
          disabled={!visible.length}
          onClick={() => onSelect(selected.length === visible.length ? [] : visibleIds)}
        >
          <CheckSquare size={15} />
          {selected.length ? `${selected.length}개 선택` : '전체 선택'}
        </button>
        <button
          aria-label="선택 복사"
          title="Ctrl+C"
          disabled={!selected.length}
          onClick={() => void copy()}
        >
          <Copy size={14} />
        </button>
        <button
          aria-label="선택 잘라내기"
          title="Ctrl+X"
          disabled={!selected.length}
          onClick={() => void copy(true)}
        >
          <Cut size={14} />
        </button>
        <button aria-label="태그 붙여넣기" title="Ctrl+V" onClick={() => void pasteButton()}>
          <ClipboardPaste size={14} />
        </button>
        <button
          aria-label="선택 위로"
          title="Alt+↑"
          disabled={!selected.length}
          onClick={() => change((current) => nudgeTags(current, selected, -1))}
        >
          <ArrowUp size={14} />
        </button>
        <button
          aria-label="선택 아래로"
          title="Alt+↓"
          disabled={!selected.length}
          onClick={() => change((current) => nudgeTags(current, selected, 1))}
        >
          <ArrowDown size={14} />
        </button>
        <button
          aria-label="선택 켜기"
          disabled={!selected.length}
          onClick={() => patchSelected({ enabled: true })}
        >
          <Eye size={14} />
        </button>
        <button
          aria-label="선택 끄기"
          disabled={!selected.length}
          onClick={() => patchSelected({ enabled: false })}
        >
          <EyeOff size={14} />
        </button>
        <button
          className="danger"
          aria-label="선택 삭제"
          disabled={!selected.length}
          onClick={remove}
        >
          <Trash2 size={14} />
        </button>
      </div>
      {selected.length > 0 && (
        <div className="move-toolbar">
          <span>선택 이동</span>
          <select
            aria-label="이동할 대상"
            value={moveTarget || targetId}
            onChange={(event) => setMoveTarget(event.target.value)}
          >
            {work.targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name}
              </option>
            ))}
          </select>
          <select
            aria-label="이동할 그룹"
            value={moveGroup}
            onChange={(event) => setMoveGroup(event.target.value as GroupId | '')}
          >
            <option value="">그룹 유지</option>
            {GROUPS.map((group) => (
              <option key={group.id} value={group.id}>
                {group.label}
              </option>
            ))}
          </select>
          <button onClick={move}>옮기기</button>
          <button className="ghost" onClick={() => onSelect([])}>
            선택 해제
          </button>
        </div>
      )}
      <div className="tag-grid" role="grid" aria-label="태그 목록" aria-multiselectable="true">
        {GROUPS.filter(
          (group) =>
            (!filter || group.id === filter) && visible.some((tag) => tag.group === group.id),
        ).map((group) => {
          const rows = visible.filter((tag) => tag.group === group.id);
          const allSelected = rows.every((tag) => selectedSet.has(tag.id));
          return (
            <div
              className="tag-group"
              role="rowgroup"
              key={group.id}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => drop(event, group.id)}
            >
              <div className="group-heading">
                <input
                  type="checkbox"
                  aria-label={`${group.label} 전체 선택`}
                  checked={allSelected}
                  onChange={() =>
                    onSelect(
                      allSelected
                        ? selected.filter((id) => !rows.some((tag) => tag.id === id))
                        : [...new Set([...selected, ...rows.map((tag) => tag.id)])],
                    )
                  }
                />
                <span style={{ color: group.color }}>{group.label}</span>
                <small>{rows.length}</small>
                <button
                  className="icon-button ghost"
                  aria-label={`${group.label}에 추가`}
                  onClick={() => {
                    setAdding(true);
                    setAddGroup(group.id);
                  }}
                >
                  <Plus size={14} />
                </button>
              </div>
              {rows.map((tag) => (
                <div
                  key={tag.id}
                  id={`tag-${tag.id}`}
                  data-tag-id={tag.id}
                  className={`tag-row ${selectedSet.has(tag.id) ? 'selected' : ''} ${!tag.enabled ? 'disabled-tag' : ''}`}
                  role="row"
                  aria-selected={selectedSet.has(tag.id)}
                  tabIndex={0}
                  onClick={(event) => rowClick(event, tag)}
                  onKeyDown={(event) => rowKey(event, tag.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => drop(event, group.id, tag.id)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    if (!selectedSet.has(tag.id)) onSelect([tag.id]);
                    setContext({
                      x: Math.min(event.clientX, innerWidth - 200),
                      y: Math.min(event.clientY, innerHeight - 230),
                    });
                  }}
                >
                  <span role="gridcell" className="row-controls">
                    <span
                      className="drag-handle"
                      draggable
                      title="끌어서 순서·그룹 변경"
                      onDragStart={(event) => drag(event, tag.id)}
                    >
                      <GripVertical size={15} />
                    </span>
                    <input
                      aria-label={`${tag.text} 선택`}
                      type="checkbox"
                      checked={selectedSet.has(tag.id)}
                      onChange={() => select(tag.id, false, true)}
                    />
                  </span>
                  <span role="gridcell" className="tag-name">
                    <strong>{tag.text}</strong>
                    <span>{tag.ko || '한국어 이름 없음'}</span>
                    {tag.notes && <small>{tag.notes}</small>}
                  </span>
                  <span role="gridcell" className="tag-status">
                    {tag.required && <span className="required-badge">필수</span>}
                    {tag.source.kind === 'external' && (
                      <span title="외부 서비스에서 추출한 초안">추출</span>
                    )}
                  </span>
                  <span role="gridcell">
                    <button
                      className="icon-button ghost"
                      aria-label={`${tag.text} ${tag.enabled ? '끄기' : '켜기'}`}
                      aria-pressed={tag.enabled}
                      onClick={() =>
                        change((current) => ({
                          ...current,
                          tags: current.tags.map((item) =>
                            item.id === tag.id ? { ...item, enabled: !item.enabled } : item,
                          ),
                        }))
                      }
                    >
                      {tag.enabled ? <Eye size={15} /> : <EyeOff size={15} />}
                    </button>
                  </span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {!visible.length && (
        <div className="empty-state">
          <TagIcon size={34} />
          <h3>
            {targetTags.length ? '검색 조건에 맞는 태그가 없습니다' : '첫 태그를 추가해 보세요'}
          </h3>
          <p>이미지에서 추출한 태그를 붙여 넣거나 직접 추가할 수 있습니다.</p>
          <button className="primary" onClick={() => setAdding(true)}>
            <Plus size={15} />
            태그 추가
          </button>
        </div>
      )}
      <p className="editor-hint">
        클릭으로 선택 · Ctrl 클릭으로 여러 개 · Shift 클릭으로 범위 선택 · 손잡이를 끌어 이동
      </p>
      {context && (
        <div className="context-menu" role="menu" style={{ left: context.x, top: context.y }}>
          <button role="menuitem" onClick={() => void copy()}>
            복사 <kbd>Ctrl+C</kbd>
          </button>
          <button role="menuitem" onClick={() => void copy(true)}>
            잘라내기 <kbd>Ctrl+X</kbd>
          </button>
          <button role="menuitem" onClick={() => void pasteButton()}>
            붙여넣기 <kbd>Ctrl+V</kbd>
          </button>
          <button role="menuitem" onClick={() => patchSelected({ required: true })}>
            필수 조건으로
          </button>
          <button role="menuitem" className="danger" onClick={remove}>
            삭제 <kbd>Delete</kbd>
          </button>
        </div>
      )}
      {help && (
        <Dialog title="태그 편집 단축키" onClose={() => setHelp(false)}>
          <dl className="shortcut-list">
            <dt>클릭 / Ctrl·Cmd 클릭 / Shift 클릭</dt>
            <dd>하나 선택 / 선택 추가·해제 / 범위 선택</dd>
            <dt>Ctrl·Cmd+A / Esc</dt>
            <dd>보이는 태그 전체 선택 / 선택 해제</dd>
            <dt>Ctrl·Cmd+C·X·V</dt>
            <dd>복사 / 잘라내기 / 붙여넣기. 내부 태그는 설명·출처도 유지합니다.</dd>
            <dt>↑·↓ / Shift+↑·↓ / Space</dt>
            <dd>행 이동 / 범위 선택 / 선택 전환</dd>
            <dt>Alt+↑·↓</dt>
            <dd>같은 그룹 안에서 선택한 태그의 순서 변경</dd>
            <dt>Delete / Ctrl·Cmd+Z / Ctrl·Cmd+Shift+Z</dt>
            <dd>삭제 / 되돌리기 / 다시 하기</dd>
          </dl>
          <p className="muted">입력 칸에서는 일반적인 글자 편집 단축키가 동작합니다.</p>
        </Dialog>
      )}
      {paste !== null && preview && (
        <Dialog title="태그 붙여넣기" onClose={() => setPaste(null)}>
          <label className="field">
            태그 또는 추출 응답
            <textarea
              autoFocus
              rows={8}
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
            />
          </label>
          <p>
            {preview.tags.length}개 태그 · 설명 {preview.notes.length}개 · 미확정{' '}
            {preview.unknowns.length}개 · 읽지 못한 내용 {preview.unprocessed.length}개
          </p>
          <div className="preview-chips">
            {preview.tags.map((tag) => (
              <span key={tag.id}>
                {tag.text} <small>{groupLabel(tag.group)}</small>
              </span>
            ))}
          </div>
          {[...preview.notes, ...preview.unknowns, ...preview.unprocessed].length > 0 && (
            <pre className="import-remainder">
              {[...preview.notes, ...preview.unknowns, ...preview.unprocessed].join('\n')}
            </pre>
          )}
          <button
            className="primary"
            disabled={!preview.tags.length}
            onClick={() => {
              change((current) => ({ ...current, tags: [...current.tags, ...preview.tags] }));
              onSelect(preview.tags.map((tag) => tag.id));
              setPaste(null);
            }}
          >
            태그 추가
          </button>
          <p className="muted">
            원문과 설명 보관은 참조 가져오기 단계에서 연결합니다. 지금은 태그만 추가합니다.
          </p>
        </Dialog>
      )}
    </section>
  );
}
