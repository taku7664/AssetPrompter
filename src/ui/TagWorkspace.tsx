import { useEffect, useState } from 'react';
import {
  Copy,
  FilePlus2,
  Files,
  FolderOpen,
  Plus,
  Redo2,
  Save,
  Settings2,
  Target,
  Undo2,
  WandSparkles,
} from 'lucide-react';
import { groupLabel } from '../core/groups.ts';
import { moveTags } from '../core/edit.ts';
import { newWork, type Work } from '../core/model.ts';
import { api } from './api.ts';
import { Dialog } from './shared/Dialog.tsx';
import { draggedIds, TagEditor } from './TagEditor.tsx';
import { TagDetails } from './TagDetails.tsx';
import { useWorkspace } from './useWorkspace.ts';
import { ImportDialog } from './ImportDialog.tsx';
import { ReferencePanel } from './ReferencePanel.tsx';
import { GroupNotes } from './GroupNotes.tsx';
import { PresetPanel } from './PresetPanel.tsx';
import type { GroupId } from '../core/groups.ts';
import { WorkspaceHeader } from './shared/WorkspaceHeader.tsx';
import { BrandMark } from './shared/BrandMark.tsx';
import { CustomScrollArea } from './shared/CustomScrollArea.tsx';
import './tag-workspace.css';

/** 대상별로 태그를 모으고 켜 둔 조건을 텍스트로 내보내는 화면입니다. */
export function TagWorkspace() {
  const workspace = useWorkspace();
  const { work, history, change, status, error } = workspace;
  const [targetId, setTargetId] = useState('scene');
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [importing, setImporting] = useState<{
    text: string;
    group: GroupId;
    imageId: string;
  } | null>(null);
  const [dialog, setDialog] = useState<'open' | 'save-as' | 'target' | 'goal' | null>(null);
  const [name, setName] = useState('');
  // 이름은 입력을 마쳤을 때 한 번만 반영해 되돌리기 기록과 자동 저장이 글자마다 쌓이지 않게 합니다.
  const [title, setTitle] = useState('');
  useEffect(() => setTitle(work?.name ?? ''), [work?.name]);
  const commitTitle = () => {
    const next = title.trim();
    if (!work || !next || next === work.name) return setTitle(work?.name ?? '');
    change((current) => ({ ...current, name: next }));
  };
  const [works, setWorks] = useState<{ id: string; name: string; updatedAt: string }[]>([]);
  const activeTarget = work?.targets.some((target) => target.id === targetId)
    ? targetId
    : (work?.targets[0].id ?? 'scene');
  const liveSelected = selected.filter((id) => work?.tags.some((tag) => tag.id === id));
  const tag =
    liveSelected.length === 1 ? work?.tags.find((item) => item.id === liveSelected[0]) : undefined;
  const notify = (text: string) => setMessage(text);
  const switchTarget = (id: string) => {
    setTargetId(id);
    setSelected([]);
  };
  const undo = () => {
    workspace.undo();
    setSelected([]);
  };
  const redo = () => {
    workspace.redo();
    setSelected([]);
  };

  async function openWorks() {
    try {
      setWorks(await api.list());
      setDialog('open');
    } catch (reason) {
      notify((reason as Error).message);
    }
  }
  async function save(value: Work) {
    try {
      await api.save(value);
      notify(`“${value.name}” 작업을 저장했습니다`);
      return true;
    } catch (reason) {
      notify((reason as Error).message);
      return false;
    }
  }
  async function submitName() {
    if (!work || !name.trim()) return;
    if (dialog === 'target') {
      const target = { id: crypto.randomUUID(), name: name.trim(), kind: 'person' as const };
      change((current) => ({ ...current, targets: [...current.targets, target] }));
      switchTarget(target.id);
    } else if (dialog === 'save-as') {
      const copy = { ...work, id: crypto.randomUUID(), name: name.trim() };
      if (!(await save(copy))) return;
      change(copy);
    }
    setDialog(null);
  }
  const tagOutput =
    work?.tags
      .filter((item) => item.enabled)
      .map(
        (item) =>
          `${work.targets.find((target) => target.id === item.targetId)?.name} · ${groupLabel(item.group)}: ${item.text}${item.notes ? ` (${item.notes})` : ''}`,
      )
      .join('\n') ?? '';

  return (
    <main className="workspace-shell light-kit tag-app">
      <aside className="flow-rail tag-rail">
        <div className="flow-brand">
          <BrandMark /> AssetPrompter
        </div>
        <div className="flow-rail-intro">
          <h1>태그</h1>
          <p>대상별로 태그를 모으고, 켜 둔 조건을 텍스트로 복사합니다.</p>
        </div>
        {work && (
          <nav className="tag-targets" aria-label="적용 대상">
            <h2>적용 대상</h2>
            {work.targets.map((target) => (
              <button
                key={target.id}
                className={activeTarget === target.id ? 'active' : ''}
                aria-pressed={activeTarget === target.id}
                onClick={() => switchTarget(target.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const ids = draggedIds(event.dataTransfer, work.id);
                  if (ids.length) {
                    change((current) => moveTags(current, ids, target.id));
                    switchTarget(target.id);
                    setSelected(ids);
                    notify(`${ids.length}개 태그를 ${target.name}(으)로 옮겼습니다`);
                  }
                }}
              >
                <span>{target.name}</span>
                <small>{work.tags.filter((item) => item.targetId === target.id).length}</small>
              </button>
            ))}
            <button
              className="ghost tag-target-add"
              onClick={() => {
                setName(
                  `인물 ${String.fromCharCode(65 + work.targets.filter((target) => target.kind === 'person').length)}`,
                );
                setDialog('target');
              }}
            >
              <Plus size={14} aria-hidden="true" />
              대상 추가
            </button>
            <button className="ghost tag-goal" onClick={() => setDialog('goal')}>
              <Target size={14} aria-hidden="true" />
              작업 목표
            </button>
          </nav>
        )}
      </aside>
      <WorkspaceHeader path="/tags" title="태그" />
      {work && (
        <section className="workspace-toolbar" aria-label="작업 관리">
          <label className="work-title">
            작업 이름
            <input
              value={title}
              maxLength={100}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={commitTitle}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          </label>
          <button
            aria-label="새 작업"
            title="새 작업"
            onClick={() => {
              change(newWork());
              switchTarget('scene');
              notify('새 작업을 열었습니다. 되돌리기로 이전 작업을 복구할 수 있습니다.');
            }}
          >
            <FilePlus2 size={16} />
            <span className="toolbar-action-text">새 작업</span>
          </button>
          <button aria-label="열기" title="열기" onClick={() => void openWorks()}>
            <FolderOpen size={16} />
            <span className="toolbar-action-text">열기</span>
          </button>
          <button
            className="primary"
            aria-label="저장"
            title="저장"
            onClick={() => void save(work)}
          >
            <Save size={16} />
            <span className="toolbar-action-text">저장</span>
          </button>
          <button
            aria-label="사본 저장"
            title="사본 저장"
            onClick={() => {
              setName(`${work.name} 사본`);
              setDialog('save-as');
            }}
          >
            <Files size={16} />
            <span className="toolbar-action-text">사본 저장</span>
          </button>
          <button
            aria-label="되돌리기"
            title="되돌리기 · Ctrl+Z"
            disabled={!history?.past.length}
            onClick={undo}
          >
            <Undo2 size={16} />
            <span className="toolbar-action-text">되돌리기</span>
          </button>
          <button
            aria-label="다시 하기"
            title="다시 하기 · Ctrl+Shift+Z"
            disabled={!history?.future.length}
            onClick={redo}
          >
            <Redo2 size={16} />
            <span className="toolbar-action-text">다시 하기</span>
          </button>
          <span
            className={`workspace-save-state local-badge ${error ? 'save-error' : ''}`}
            role="status"
          >
            {status}
          </span>
        </section>
      )}
      <CustomScrollArea className="tag-scroll" label="태그 내용">
        {!work && (
          <section className="panel tag-loading">
            <p>{error || '저장한 작업을 불러옵니다…'}</p>
            {error && <button onClick={() => location.reload()}>다시 불러오기</button>}
          </section>
        )}
        {work && (
          <>
            {error && (
              <div className="error-banner" role="alert">
                {error}
                <button onClick={() => void workspace.retry()}>저장 재시도</button>
                <button
                  onClick={() => {
                    setName(`${work.name} 복구본`);
                    setDialog('save-as');
                  }}
                >
                  사본으로 보관
                </button>
              </div>
            )}
            <div className="workspace">
              <TagEditor
                key={work.id + activeTarget}
                work={work}
                targetId={activeTarget}
                selected={liveSelected}
                onSelect={setSelected}
                change={change}
                onTarget={switchTarget}
                undo={undo}
                redo={redo}
                notify={notify}
                onImport={(text, group) => setImporting({ text, group, imageId: '' })}
              />
              <aside className="side-panel">
                <section className="panel tag-output">
                  <div className="panel-title">
                    <WandSparkles size={18} />
                    <h2>태그 텍스트</h2>
                    <span className="muted">켜진 조건</span>
                  </div>
                  <textarea
                    className="output-text"
                    aria-label="태그 출력"
                    readOnly
                    value={tagOutput}
                    rows={8}
                    placeholder="태그를 추가하면 여기에 표시됩니다"
                  />
                  <button
                    disabled={!tagOutput}
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(tagOutput)
                        .then(() => notify('태그 텍스트를 복사했습니다'))
                        .catch(() =>
                          notify('복사하지 못했습니다. 출력 칸에서 직접 선택해 복사하세요.'),
                        )
                    }
                  >
                    <Copy size={14} />
                    텍스트 복사
                  </button>
                </section>
                <PresetPanel
                  work={work}
                  targetId={activeTarget}
                  selected={liveSelected}
                  change={change}
                  notify={notify}
                />
                {tag && (
                  <section className="panel">
                    <div className="panel-title">
                      <Settings2 size={17} />
                      <h2>선택한 태그</h2>
                    </div>
                    <TagDetails
                      tag={tag}
                      onChange={(next) =>
                        change((current) => ({
                          ...current,
                          tags: current.tags.map((item) => (item.id === next.id ? next : item)),
                        }))
                      }
                    />
                  </section>
                )}
                <ReferencePanel
                  work={work}
                  targetId={activeTarget}
                  change={change}
                  notify={notify}
                  onImport={(imageId) => setImporting({ text: '', group: 'unc', imageId })}
                />
                <GroupNotes work={work} targetId={activeTarget} change={change} />
              </aside>
            </div>
          </>
        )}
      </CustomScrollArea>
      {importing && work && (
        <ImportDialog
          work={work}
          targetId={activeTarget}
          initial={importing.text}
          group={importing.group}
          imageId={importing.imageId}
          onClose={() => setImporting(null)}
          onApply={(next, ids) => {
            change(next);
            setTargetId(next.imports.at(-1)!.targetId);
            setSelected(ids);
            setImporting(null);
            notify(`${ids.length}개 태그와 추출 원문을 보관했습니다`);
          }}
        />
      )}
      {message && (
        <div className="toast" role="status">
          <span>{message}</span>
          <button className="ghost" aria-label="알림 닫기" onClick={() => setMessage('')}>
            ×
          </button>
        </div>
      )}
      {dialog === 'open' && (
        <Dialog title="저장한 작업 열기" onClose={() => setDialog(null)}>
          <div className="saved-list">
            {works.map((item) => (
              <button
                key={item.id}
                onClick={() =>
                  void api
                    .load(item.id)
                    .then((loaded) => {
                      change(loaded);
                      switchTarget(loaded.targets[0].id);
                      setDialog(null);
                    })
                    .catch((reason: Error) => notify(reason.message))
                }
              >
                <strong>{item.name}</strong>
                <small>{new Date(item.updatedAt).toLocaleString('ko-KR')}</small>
              </button>
            ))}
            {!works.length && <p className="muted">아직 이름을 붙여 저장한 작업이 없습니다.</p>}
          </div>
        </Dialog>
      )}
      {dialog && ['save-as', 'target'].includes(dialog) && (
        <Dialog
          title={dialog === 'target' ? '대상 추가' : '사본 저장'}
          onClose={() => setDialog(null)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitName();
            }}
          >
            <label className="field">
              이름
              <input
                autoFocus
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button type="submit" className="primary" disabled={!name.trim()}>
              확인
            </button>
          </form>
        </Dialog>
      )}
      {dialog === 'goal' && work && (
        <Dialog title="이번 작업의 목표" onClose={() => setDialog(null)}>
          <label className="field">
            만들고 싶은 이미지
            <textarea
              rows={5}
              value={work.goal}
              onChange={(event) => change((current) => ({ ...current, goal: event.target.value }))}
              placeholder="예: 같은 캐릭터의 전신 모습을 다른 포즈로 만들기"
            />
          </label>
          <button onClick={() => setDialog(null)}>닫기</button>
        </Dialog>
      )}
    </main>
  );
}
