import { useState } from 'react';
import {
  Copy,
  FilePlus2,
  FolderOpen,
  Layers3,
  Plus,
  Redo2,
  Save,
  Settings2,
  Undo2,
  WandSparkles,
} from 'lucide-react';
import { groupLabel } from '../core/groups.ts';
import { moveTags } from '../core/edit.ts';
import { newWork, type Work } from '../core/model.ts';
import { api } from './api.ts';
import { Dialog } from './Dialog.tsx';
import { draggedIds, TagEditor } from './TagEditor.tsx';
import { TagDetails } from './TagDetails.tsx';
import { useWorkspace } from './useWorkspace.ts';
import { ImportDialog } from './ImportDialog.tsx';
import { ReferencePanel } from './ReferencePanel.tsx';
import { GroupNotes } from './GroupNotes.tsx';
import { PresetPanel } from './PresetPanel.tsx';
import type { GroupId } from '../core/groups.ts';
import { WorkspaceNav } from './WorkspaceHeader.tsx';

export function App() {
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
  const [dialog, setDialog] = useState<'open' | 'rename' | 'save-as' | 'target' | 'goal' | null>(
    null,
  );
  const [name, setName] = useState('');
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
    } else if (dialog === 'rename') change((current) => ({ ...current, name: name.trim() }));
    else if (dialog === 'save-as') {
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
    <main className="app">
      <header className="brandbar">
        <div className="brand">
          <Layers3 size={23} />
          <h1>AssetPrompter</h1>
          <span>기존 태그 작업실</span>
        </div>
        <WorkspaceNav path="/legacy" />
        <span className={`local-badge ${error ? 'save-error' : ''}`} role="status">
          <i />
          {status}
        </span>
      </header>
      {!work && (
        <section className="panel">
          <p>{error || '저장한 작업을 불러옵니다…'}</p>
          {error && <button onClick={() => location.reload()}>다시 불러오기</button>}
        </section>
      )}
      {work && (
        <>
          <section className="workbar" aria-label="작업 관리">
            <button
              className="work-name ghost"
              title="작업 이름 바꾸기"
              onClick={() => {
                setName(work.name);
                setDialog('rename');
              }}
            >
              {work.name}
            </button>
            <button
              className="ghost"
              onClick={() => {
                change(newWork());
                switchTarget('scene');
                notify('새 작업을 열었습니다. 되돌리기로 이전 작업을 복구할 수 있습니다.');
              }}
            >
              <FilePlus2 size={15} />새 작업
            </button>
            <button className="ghost" onClick={() => void openWorks()}>
              <FolderOpen size={15} />
              열기
            </button>
            <button onClick={() => void save(work)}>
              <Save size={15} />
              저장
            </button>
            <button
              className="ghost"
              onClick={() => {
                setName(`${work.name} 사본`);
                setDialog('save-as');
              }}
            >
              다른 이름으로
            </button>
            <span className="spacer" />
            <button
              aria-label="되돌리기"
              title="Ctrl+Z"
              disabled={!history?.past.length}
              onClick={undo}
            >
              <Undo2 size={16} />
            </button>
            <button
              aria-label="다시 하기"
              title="Ctrl+Shift+Z"
              disabled={!history?.future.length}
              onClick={redo}
            >
              <Redo2 size={16} />
            </button>
          </section>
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
                다른 이름으로 보관
              </button>
            </div>
          )}
          <nav className="target-tabs" aria-label="적용 대상">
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
                {target.name}
                <small>{work.tags.filter((item) => item.targetId === target.id).length}</small>
              </button>
            ))}
            <button
              className="ghost"
              onClick={() => {
                setName(
                  `인물 ${String.fromCharCode(65 + work.targets.filter((target) => target.kind === 'person').length)}`,
                );
                setDialog('target');
              }}
            >
              <Plus size={14} />
              대상 추가
            </button>
            <span className="spacer" />
            <button className="ghost" onClick={() => setDialog('goal')}>
              작업 목표
            </button>
          </nav>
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
              <section className="panel">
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
            </aside>
          </div>
        </>
      )}
      <footer className="app-footer">기준은 유지하고, 이번에 바꿀 조건만 분명하게.</footer>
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
      {dialog && ['rename', 'save-as', 'target'].includes(dialog) && (
        <Dialog
          title={
            dialog === 'target'
              ? '대상 추가'
              : dialog === 'rename'
                ? '작업 이름'
                : '다른 이름으로 저장'
          }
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
