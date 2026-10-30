import { FilePlus2, FolderOpen, Redo2, Save, Undo2 } from 'lucide-react';

type Step = { disabled?: boolean; onClick: () => void; shortcut?: string };

/** 네 작업실이 같은 자리에 같은 순서로 쓰는 작업 도구 막대입니다: 이름 → 새 작업 → 열기 → 저장 → 사본 저장 → 되돌리기. */
export function WorkspaceToolbar({
  label,
  nameLabel,
  name,
  onName,
  busy,
  onNew,
  onOpen,
  onSave,
  canSave,
  onSaveCopy,
  undo,
  redo,
  status,
}: {
  label: string;
  nameLabel: string;
  name: string;
  onName: (value: string) => void;
  busy: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  canSave: boolean;
  onSaveCopy: () => void;
  undo: Step;
  redo?: Step;
  status: string;
}) {
  return (
    <section className="workspace-toolbar" aria-label={label}>
      <label className="work-title">
        {nameLabel}
        <input value={name} disabled={busy} onChange={(e) => onName(e.target.value)} />
      </label>
      <button disabled={busy} onClick={onNew}>
        <FilePlus2 size={16} />새 작업
      </button>
      <button disabled={busy} onClick={onOpen}>
        <FolderOpen size={16} />
        열기
      </button>
      <button className="primary" disabled={busy || !canSave} onClick={onSave}>
        <Save size={16} />
        저장
      </button>
      <button disabled={busy} onClick={onSaveCopy}>
        사본 저장
      </button>
      <button
        disabled={busy || undo.disabled}
        title={undo.shortcut ? `되돌리기 · ${undo.shortcut}` : undefined}
        onClick={undo.onClick}
      >
        <Undo2 size={16} />
        되돌리기
      </button>
      {redo && (
        <button
          disabled={busy || redo.disabled}
          title={redo.shortcut ? `다시 하기 · ${redo.shortcut}` : undefined}
          onClick={redo.onClick}
        >
          <Redo2 size={16} />
          다시 하기
        </button>
      )}
      <span className="workspace-save-state" role="status">
        {status}
      </span>
    </section>
  );
}

/** 저장 상태 한 줄: 처리 중 → 저장하지 않은 변경 → 버전 N 저장됨 → 새 작업 순으로 고릅니다. 메시지가 상태와 같으면 한 번만 보여 줍니다. */
export function saveState(
  { busy, dirty, revision }: { busy: boolean; dirty: boolean; revision: number },
  message = '',
) {
  const state = busy
    ? '처리 중…'
    : dirty
      ? '저장하지 않은 변경'
      : revision
        ? `버전 ${revision} 저장됨`
        : '새 작업';
  return message && message !== state ? `${state} · ${message}` : state;
}
