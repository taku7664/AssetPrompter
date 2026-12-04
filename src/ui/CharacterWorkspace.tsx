import { WorkspaceHeader } from './shared/WorkspaceHeader.tsx';
import { StepHeading } from './shared/StepHeading.tsx';
import { StepActions } from './shared/StepActions.tsx';
import { ImageAddIcon } from './shared/ImageDropzone.tsx';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, HelpCircle, RotateCcw, Trash2 } from 'lucide-react';
import {
  BODY_PART_LABELS,
  CHARACTER_OUTPUT_DEFAULTS,
  CHARACTER_SECTIONS,
  ORIGINAL_DIRECTIONS,
  characterFieldSchema,
  type CharacterField,
  type OriginalDirection,
} from '../core/character.ts';
import { extractionDirections } from '../core/character-extraction.ts';
import {
  compileCharacterProduction,
  characterProductionSchema,
  CHARACTER_VIEWS,
  newCharacterProduction,
  PRODUCTION_CONDITIONS,
  usesLegacyViews,
  SHORT_VIEW_LABELS,
  type CharacterProduction,
} from '../core/character-production.ts';
import { api, request } from './api.ts';
import { Dialog } from './shared/Dialog.tsx';
import { CHARACTER_OPTION_LABELS } from './character-options.ts';
import './character-workspace.css';
import { CharacterFieldEditor } from './CharacterFieldEditor.tsx';
import { WorkspaceToolbar, saveState } from './shared/WorkspaceToolbar.tsx';
import { WorkPicker } from './shared/WorkPicker.tsx';
import { CharacterRuns } from './CharacterRuns.tsx';
import { CharacterGuide } from './CharacterGuide.tsx';
import { BODY_REFERENCE_GARMENT } from '../core/character-garment.ts';
import { CharacterExtraction } from './CharacterExtraction.tsx';
import { ItemActions } from './ItemActions.tsx';
import { isTextEditing } from './clipboard.ts';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { CharacterFlowSidebar, characterFlowSteps } from './CharacterFlow.tsx';
import { CustomScrollArea } from './shared/CustomScrollArea.tsx';
import type { CharacterRun } from '../core/character-runs.ts';
import './character-flow.css';

type Preview = ReturnType<typeof compileCharacterProduction>;
type Saved = { revision: number; latestRevision?: number; draft: CharacterProduction };
const viewLabels = SHORT_VIEW_LABELS;
const conditionLabels = Object.fromEntries(
  Object.entries(PRODUCTION_CONDITIONS).map(([key, value]) => [key, value.label]),
) as Record<keyof typeof PRODUCTION_CONDITIONS, string>;
const settingsTabs = [
  { key: 'views', label: '시점' },
  { key: 'garment', label: '기준복' },
  { key: 'character', label: '캐릭터' },
  { key: 'other', label: '기타' },
] as const;
type SettingsTab = (typeof settingsTabs)[number]['key'];
const isBodyCondition = (field: CharacterField) =>
  field.section === '체형' || field.section === '미확정';
function fresh() {
  return newCharacterProduction({
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '새 캐릭터',
    sections: [...CHARACTER_SECTIONS],
    fields: [],
    images: [],
    options: { ...CHARACTER_OUTPUT_DEFAULTS },
  });
}

export function CharacterWorkspace() {
  const [flowStep, setFlowStep] = useState(0);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('views');
  const [quickBodyValue, setQuickBodyValue] = useState('');
  const [quickBodyRegion, setQuickBodyRegion] = useState('');
  const [quickBodyImageId, setQuickBodyImageId] = useState('');
  const [recovered] = useState(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem('assetprompter:character-session') ?? 'null');
      if (
        value &&
        characterProductionSchema.safeParse(value.draft).success &&
        Number.isInteger(value.revision) &&
        Number.isInteger(value.latestRevision) &&
        typeof value.savedText === 'string'
      )
        return value as Saved & { savedText: string };
    } catch {
      /* 손상된 임시 사본이 저장된 작업을 덮어쓰지 않도록 새 화면으로 시작합니다. */
    }
    return null;
  });
  const [draft, setDraft] = useState(() => recovered?.draft ?? fresh());
  const current = useRef(draft);
  current.current = draft;
  const [past, setPast] = useState<CharacterProduction[]>([]);
  const [future, setFuture] = useState<CharacterProduction[]>([]);
  const [revision, setRevision] = useState(recovered?.revision ?? 0);
  const [latestRevision, setLatestRevision] = useState(recovered?.latestRevision ?? 0);
  const historical = revision > 0 && revision < latestRevision;
  const [savedText, setSavedText] = useState(() => recovered?.savedText ?? JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== savedText;
  const [pendingCandidates, setPendingCandidates] = useState<string[]>([]);
  const hasPendingCandidate = pendingCandidates.length > 0;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  useEffect(() => {
    try {
      sessionStorage.setItem(
        'assetprompter:character-session',
        JSON.stringify({ draft, revision, latestRevision, savedText }),
      );
    } catch {
      setMessage(
        '현재 작업의 새로고침 복구 사본을 보관하지 못했습니다. 저장 버튼으로 작업을 저장하세요.',
      );
    }
  }, [draft, revision, latestRevision, savedText]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewPending, setPreviewPending] = useState(true);
  const [previewInput, setPreviewInput] = useState('');
  const [help, setHelp] = useState<{ label: string; tooltip: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [showRuns, setShowRuns] = useState(false);
  const [latestRun, setLatestRun] = useState<CharacterRun | null>(null);
  const [runLoadError, setRunLoadError] = useState('');
  const [replacement, setReplacement] = useState<Saved | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [activeField, setActiveField] = useState<string | null>(null);
  const change = (edit: (next: CharacterProduction) => void) => {
    const previous = current.current;
    const next = structuredClone(previous);
    edit(next);
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    setPast((p) => [...p.slice(-99), previous]);
    setFuture([]);
    current.current = next;
    setDraft(next);
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    setFuture((f) => [current.current, ...f]);
    setPast((p) => p.slice(0, -1));
    setDraft(previous);
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setPast((p) => [...p, current.current]);
    setFuture((f) => f.slice(1));
    setDraft(next);
  };
  useEffect(() => {
    if (!dirty && !hasPendingCandidate) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, hasPendingCandidate]);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setPreviewPending(true);
      request<Preview>('/characters/preview', {
        method: 'POST',
        body: JSON.stringify({ draft }),
      })
        .then((result) => {
          if (alive) {
            setPreview(result);
            setPreviewInput(JSON.stringify(draft));
            setPreviewPending(false);
          }
        })
        .catch((error) => {
          if (alive) {
            setPreview({
              ok: false,
              prompt: '',
              errors: [error.message],
              warnings: [],
              images: [],
              report: [],
              characters: 0,
              bytes: 0,
              repeatedCharacters: 0,
            });
            setPreviewInput(JSON.stringify(draft));
            setPreviewPending(false);
          }
        });
    }, 180);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [draft]);
  // 편집 직후 이전 미리보기를 복사하지 못하게 입력 스냅숏을 함께 확인합니다.
  const previewCurrent = previewInput === JSON.stringify(draft) && !previewPending;
  const copyPrompt = () => {
    if (!previewCurrent || !preview?.ok) return;
    navigator.clipboard
      .writeText(preview.prompt)
      .then(() => setMessage('요청문을 복사했습니다. 원본 이미지도 함께 첨부하세요.'))
      .catch(() => setFailure('클립보드에 접근하지 못했습니다. 요청문을 직접 선택해 복사하세요.'));
  };
  useEffect(() => {
    if (flowStep !== 4 || showRuns || revision === 0) return;
    let alive = true;
    request<CharacterRun[]>(`/characters/${draft.character.id}/runs`)
      .then((runs) => {
        if (alive) {
          setLatestRun(runs[0] ?? null);
          setRunLoadError('');
        }
      })
      .catch((error: Error) => {
        if (alive) setRunLoadError(error.message);
      });
    return () => {
      alive = false;
    };
  }, [flowStep, showRuns, revision, draft.character.id]);
  async function save(copy = false) {
    if (historical && !copy) {
      setFailure('과거 버전은 사본으로 저장하세요. 최신 작업은 그대로 유지합니다.');
      return false;
    }
    if (hasPendingCandidate) {
      setFailure('작성 중인 후보를 먼저 보관하거나 취소하세요.');
      return false;
    }
    setBusy(true);
    setFailure('');
    const snapshot = structuredClone(current.current);
    if (copy) {
      if (revision > 0) snapshot.basedOn = { characterId: snapshot.character.id, revision };
      snapshot.character.id = crypto.randomUUID();
      snapshot.character.name += ' 사본';
    }
    try {
      const result = await request<Saved>('/characters', {
        method: 'POST',
        body: JSON.stringify({ draft: snapshot, revision: copy ? 0 : revision }),
      });
      setDraft(result.draft);
      if (copy) {
        setPast([]);
        setFuture([]);
      }
      setRevision(result.revision);
      setLatestRevision(result.revision);
      setSavedText(JSON.stringify(result.draft));
      setMessage(`버전 ${result.revision} 저장됨`);
      return true;
    } catch (error) {
      setFailure((error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const applySaved = (saved: Saved) => {
    setDraft(saved.draft);
    setRevision(saved.revision);
    setLatestRevision(saved.latestRevision ?? saved.revision);
    setSavedText(saved.revision > 0 ? JSON.stringify(saved.draft) : '');
    setPast([]);
    setFuture([]);
    setOpening(false);
    setReplacement(null);
    setFailure('');
    setMessage(saved.revision ? `버전 ${saved.revision} 불러옴` : '새 작업');
  };
  const replace = (saved: Saved) => {
    if (hasPendingCandidate) {
      setFailure('작성 중인 후보를 먼저 보관하거나 취소하세요.');
      return;
    }
    if (dirty) setReplacement(saved);
    else applySaved(saved);
  };
  async function upload(files: FileList | File[] | null) {
    if (!files?.length) return;
    setBusy(true);
    setFailure('');
    try {
      for (const file of Array.from(files)) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
          throw new Error('PNG·JPEG·WebP 이미지를 넣으세요.');
        const image = await api.upload(file);
        change((next) => {
          next.character.images.push({
            id: image.id,
            fileId: image.fileId,
            role: '',
            ignore: '',
          });
        });
      }
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }
  const updateField = (id: string, edit: (f: CharacterField) => void) =>
    change((next) => {
      const f = next.character.fields.find((item) => item.id === id);
      if (f) edit(f);
    });
  const addField = (unseen = false) =>
    change((next) => {
      next.character.fields.push({
        id: crypto.randomUUID(),
        section: unseen ? '미확정' : '고유 특징',
        label: unseen ? '안 보이는 부분 처리' : '새 특징',
        scope: unseen ? '' : '공통',
        unit: '',
        original: unseen ? { state: 'unknown', reason: '' } : { state: 'empty' },
        ...(unseen ? { naturalCompletion: true } : {}),
        evidence: [],
        candidates: [],
        acceptedId: null,
        included: true,
        required: false,
        critical: false,
        delivery: 'text',
        rangeMode: 'range',
        chosenValue: null,
        unresolvedAction: '',
        derived: null,
      });
    });
  const addQuickBody = () => {
    const value = quickBodyValue.trim();
    const region = quickBodyRegion.trim();
    const imageId = draft.character.images.some((image) => image.id === quickBodyImageId)
      ? quickBodyImageId
      : (draft.character.images[0]?.id ?? '');
    if (!value || !region || !imageId) return;
    const id = crypto.randomUUID();
    change((next) => {
      next.character.fields.push({
        id,
        section: '체형',
        label: '원본 체형의 외곽 관계',
        scope: '공통',
        unit: '',
        original: { state: 'value', value },
        evidence: [{ imageId, region }],
        candidates: [],
        acceptedId: null,
        included: true,
        required: true,
        critical: false,
        delivery: 'text',
        rangeMode: 'range',
        chosenValue: null,
        unresolvedAction: '',
        derived: null,
      });
    });
    setCollapsed((ids) => [...ids, id]);
    setQuickBodyValue('');
    setQuickBodyRegion('');
    setMessage('원본 체형 기준을 추가했습니다. 아래 목록에서 자세히 수정할 수 있습니다.');
  };
  const moveField = (id: string, target: number) =>
    change((n) => {
      const index = n.character.fields.findIndex((f) => f.id === id);
      if (index < 0 || target < 0 || target >= n.character.fields.length) return;
      n.character.fields.splice(target, 0, n.character.fields.splice(index, 1)[0]);
    });
  const moveFieldInGroup = (id: string, direction: number) =>
    change((next) => {
      const fields = next.character.fields;
      const sourceIndex = fields.findIndex((field) => field.id === id);
      if (sourceIndex < 0) return;
      const source = fields[sourceIndex];
      const peers = fields.filter((field) => isBodyCondition(field) === isBodyCondition(source));
      const position = peers.findIndex((field) => field.id === id);
      const target = peers[position + direction];
      if (!target) return;
      const targetIndex = fields.findIndex((field) => field.id === target.id);
      [fields[sourceIndex], fields[targetIndex]] = [fields[targetIndex], fields[sourceIndex]];
    });
  const hasFieldNeighbor = (field: CharacterField, direction: number) => {
    const peers = draft.character.fields.filter(
      (item) => isBodyCondition(item) === isBodyCondition(field),
    );
    const position = peers.findIndex((item) => item.id === field.id);
    return !!peers[position + direction];
  };
  const duplicateField = (field: CharacterField) =>
    change((n) => {
      const copy = structuredClone(field);
      copy.id = crypto.randomUUID();
      copy.label += ' 사본';
      n.character.fields.splice(
        n.character.fields.findIndex((f) => f.id === field.id) + 1,
        0,
        copy,
      );
      setActiveField(copy.id);
    });
  const fieldText = (field: CharacterField) =>
    JSON.stringify({
      format: 'assetprompter-character-field-v1',
      owner: draft.character.id,
      field,
    });
  const pasteField = (text: string) => {
    try {
      const data = JSON.parse(text);
      if (data.format !== 'assetprompter-character-field-v1')
        throw new Error('캐릭터 조건을 먼저 복사하세요.');
      if (data.owner !== current.current.character.id)
        throw new Error(
          '근거 이미지와 계산 연결을 보존하기 위해 같은 캐릭터 작업 안에서 붙여넣으세요.',
        );
      const parsed = characterFieldSchema.safeParse(data.field);
      if (!parsed.success)
        throw new Error(
          '복사한 조건의 형식이 올바르지 않습니다. 미완성 값을 확인한 뒤 다시 복사하세요.',
        );
      duplicateField(parsed.data);
      setFailure('');
      setMessage('조건을 붙여넣었습니다.');
    } catch (error) {
      setFailure(
        error instanceof SyntaxError ? '캐릭터 조건을 먼저 복사하세요.' : (error as Error).message,
      );
    }
  };
  const copyField = async (field: CharacterField) => {
    try {
      await navigator.clipboard.writeText(fieldText(field));
      setMessage('조건을 복사했습니다.');
    } catch {
      setFailure('클립보드에 접근하지 못했습니다. 항목 손잡이를 선택하고 Ctrl+C를 누르세요.');
    }
  };
  const pasteFromClipboard = async () => {
    try {
      pasteField(await navigator.clipboard.readText());
    } catch {
      setFailure('클립보드에 접근하지 못했습니다. 조건 영역에서 Ctrl+V를 누르세요.');
    }
  };
  useSaveShortcut(() => void save(), !busy && dirty && !historical && !hasPendingCandidate);
  const fieldControls = (
    <>
      <button disabled={busy} onClick={() => void pasteFromClipboard()}>
        복사한 조건 붙여넣기
      </button>
      <button onClick={() => setCollapsed(draft.character.fields.map((f) => f.id))}>
        모두 접기
      </button>
      <button onClick={() => setCollapsed([])}>모두 펼치기</button>
      <button disabled={busy} onClick={() => addField()}>
        항목 추가
      </button>
      <button disabled={busy} onClick={() => addField(true)}>
        안 보이는 부분 처리
      </button>
    </>
  );
  return (
    <main
      className="character-app character-flow-app workspace-shell"
      onKeyDown={(e) => {
        if (
          busy ||
          hasPendingCandidate ||
          isTextEditing(e.target) ||
          document.querySelector('dialog[open]')
        )
          return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redo();
        }
      }}
    >
      <CharacterFlowSidebar active={flowStep} onSelect={setFlowStep} />
      <WorkspaceHeader path="/" title="캐릭터" />
      <WorkspaceToolbar
        label="캐릭터 작업 관리"
        nameLabel="작업 이름"
        name={draft.character.name}
        onName={(value) =>
          change((n) => {
            n.character.name = value;
          })
        }
        busy={busy}
        onNew={() => replace({ draft: fresh(), revision: 0 })}
        onOpen={() => setOpening(true)}
        onSave={() => void save()}
        canSave={dirty && !historical}
        onSaveCopy={() => void save(true)}
        undo={{ disabled: hasPendingCandidate || !past.length, onClick: undo, shortcut: 'Ctrl+Z' }}
        redo={{
          disabled: hasPendingCandidate || !future.length,
          onClick: redo,
          shortcut: 'Ctrl+Shift+Z',
        }}
        status={saveState({ busy, dirty, revision })}
      />
      {historical && (
        <div className="character-history-notice">
          과거 버전 {revision}을 열었습니다. 최신 버전은 {latestRevision}입니다. 변경 내용은
          사본으로 저장하세요.
        </div>
      )}
      {failure && (
        <div className="character-error" role="alert">
          {failure}
        </div>
      )}
      <CustomScrollArea className="character-flow-scroll" resetKey={flowStep}>
        <StepHeading
          heading={characterFlowSteps[flowStep].heading}
          description={characterFlowSteps[flowStep].description}
          tip={characterFlowSteps[flowStep].help}
        />
        <div className={`character-layout ${flowStep === 2 ? 'flow-settings-layout' : ''}`}>
          <section
            className="character-panel references-column"
            hidden={flowStep !== 0}
            aria-label="기준 이미지 패널"
            tabIndex={0}
            onDragOver={(e) => {
              if (!busy && e.dataTransfer.types.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              if (e.dataTransfer.files.length) {
                e.preventDefault();
                if (!busy) void upload(e.dataTransfer.files);
              }
            }}
            onPaste={(e) => {
              if (!busy && !isTextEditing(e.target) && e.clipboardData.files.length) {
                e.preventDefault();
                void upload(e.clipboardData.files);
              }
            }}
          >
            <div className="character-panel-head">
              <div>
                <h2>기준 이미지</h2>
              </div>
              {draft.character.images.length > 0 && (
                <button disabled={busy} onClick={() => fileInput.current?.click()}>
                  <ImageAddIcon size={16} />
                  추가
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              hidden
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              aria-label="캐릭터 참조 파일"
              onChange={(e) => void upload(e.target.files)}
            />
            {!draft.character.images.length && (
              <div className="image-dropzone">
                <ImageAddIcon />
                <h3>기준이 될 이미지를 넣으세요</h3>
                <p>원본과 체형 가이드의 역할을 나누어 같은 인물을 네 시점으로 제작합니다.</p>
                <p>이미지를 끌어 놓거나 이 영역에서 Ctrl+V로 붙여넣어도 됩니다.</p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => fileInput.current?.click()}
                >
                  이미지 선택
                </button>
              </div>
            )}
            {draft.character.images.map((img, index) => (
              <article className="character-reference" key={img.id}>
                <div className="reference-action-bar">
                  <strong>참조 {index + 1}</strong>
                  <div className="reference-actions">
                    <button
                      type="button"
                      disabled={busy || index === 0}
                      aria-label={`참조 ${index + 1} 위로 이동`}
                      title="위로 이동"
                      onClick={() =>
                        change((n) => {
                          [n.character.images[index - 1], n.character.images[index]] = [
                            n.character.images[index],
                            n.character.images[index - 1],
                          ];
                        })
                      }
                    >
                      <ChevronUp size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy || index === draft.character.images.length - 1}
                      aria-label={`참조 ${index + 1} 아래로 이동`}
                      title="아래로 이동"
                      onClick={() =>
                        change((n) => {
                          [n.character.images[index + 1], n.character.images[index]] = [
                            n.character.images[index],
                            n.character.images[index + 1],
                          ];
                        })
                      }
                    >
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="reference-remove"
                      disabled={busy}
                      aria-label={`참조 ${index + 1} 목록에서 제외`}
                      title="목록에서 제외"
                      onClick={() =>
                        change((n) => {
                          n.character.images.splice(index, 1);
                        })
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <img src={`/api/images/${img.fileId}`} alt={img.role} draggable={false} />
                <div className="reference-fields">
                  <strong>참조 {index + 1}</strong>
                  <label>
                    가져올 특징
                    <input
                      aria-label={`참조 ${index + 1} 역할`}
                      value={img.role}
                      placeholder="예: 얼굴·머리색·체형"
                      disabled={busy}
                      onChange={(e) =>
                        change((n) => {
                          n.character.images[index].role = e.target.value;
                        })
                      }
                    />
                    <small className="reference-field-help">
                      파일 이름 대신 이 이미지에서 가져올 특징을 적으세요.
                    </small>
                  </label>
                  <label>
                    가져오지 않을 특징
                    <input
                      value={img.ignore}
                      disabled={busy}
                      onChange={(e) =>
                        change((n) => {
                          n.character.images[index].ignore = e.target.value;
                        })
                      }
                    />
                  </label>
                  <label>
                    인물을 보여 주는 방향
                    <select
                      aria-label={`참조 ${index + 1} 방향`}
                      value={img.direction ?? ''}
                      disabled={busy}
                      onChange={(e) =>
                        change((n) => {
                          const image = n.character.images[index];
                          if (e.target.value) image.direction = e.target.value as OriginalDirection;
                          else delete image.direction;
                        })
                      }
                    >
                      <option value="">적지 않음</option>
                      {ORIGINAL_DIRECTIONS.map((direction) => (
                        <option key={direction}>{direction}</option>
                      ))}
                    </select>
                    <small className="reference-field-help">
                      적어 두면 원본에 없는 시점은 원본 일치가 아니라 다른 시점과 이어지는지로
                      검수합니다.
                    </small>
                  </label>
                </div>
              </article>
            ))}
          </section>
          <section
            className="character-panel settings-column flow-tabbed-settings"
            hidden={flowStep !== 2}
            aria-label="제작 설정 패널"
            tabIndex={0}
          >
            <div className="character-panel-head">
              <div>
                <h2>제작 설정</h2>
              </div>
              <span className="character-count">{draft.views.length}개 시점</span>
            </div>
            <nav className="flow-settings-tabs" aria-label="제작 설정 분류">
              {settingsTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={settingsTab === tab.key}
                  onClick={() => setSettingsTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
            <fieldset
              disabled={busy}
              className="character-settings"
              hidden={settingsTab !== 'views' && settingsTab !== 'garment'}
            >
              <legend>{settingsTab === 'views' ? '시점 배치' : '이번 제작의 기준복'}</legend>
              <div className="settings-view-fields" hidden={settingsTab !== 'views'}>
                <p className="flow-settings-intro">
                  네 시점의 순서를 정하세요. 번호 순서대로 한 장에 배치합니다.
                </p>
                <div className="view-order">
                  {draft.views.map((v, i) => (
                    <ItemActions
                      key={v}
                      id={v}
                      group="views"
                      label={viewLabels[v]}
                      caption={`${i + 1} · ${viewLabels[v]}`}
                      disabled={busy}
                      move={(direction) =>
                        change((n) => {
                          const target = i + direction;
                          if (target >= 0 && target < n.views.length)
                            [n.views[i], n.views[target]] = [n.views[target], n.views[i]];
                        })
                      }
                      drop={(source) =>
                        change((n) => {
                          const from = n.views.indexOf(source as typeof v);
                          if (from >= 0) n.views.splice(i, 0, n.views.splice(from, 1)[0]);
                        })
                      }
                      actions={[
                        {
                          label: '앞으로 이동',
                          disabled: i === 0,
                          run: () =>
                            change((n) => {
                              [n.views[i - 1], n.views[i]] = [n.views[i], n.views[i - 1]];
                            }),
                        },
                        {
                          label: '뒤로 이동',
                          disabled: i === draft.views.length - 1,
                          run: () =>
                            change((n) => {
                              [n.views[i + 1], n.views[i]] = [n.views[i], n.views[i + 1]];
                            }),
                        },
                      ]}
                    >
                      <div className="view-art" aria-hidden="true">
                        <span>
                          {v === 'front'
                            ? '0°'
                            : v === 'back'
                              ? '180°'
                              : v === 'quarter'
                                ? `${draft.quarterDegrees ?? 45}°`
                                : '90°'}
                        </span>
                      </div>
                    </ItemActions>
                  ))}
                </div>
                {usesLegacyViews(draft) ? (
                  <div className="guide-flow-issues" role="alert">
                    <p>
                      이전 구성(측면 1개 + 사선)으로 저장된 작업입니다. 지금은 3D 도구에 따로 넣을
                      수 있게 정면·좌측면·후면·우측면으로 만듭니다.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        change((n) => {
                          n.views = [...CHARACTER_VIEWS];
                          delete n.side;
                          delete n.quarterSide;
                          delete n.quarterDegrees;
                        })
                      }
                    >
                      정면·좌측면·후면·우측면 구성으로 바꾸기
                    </button>
                  </div>
                ) : (
                  <p className="muted">
                    좌측면은 인물의 왼쪽면이 보이는 시점(코끝이 화면 왼쪽), 우측면은 오른쪽면이
                    보이는 시점(코끝이 화면 오른쪽)입니다. 결과를 받은 뒤 시점별로 잘라 저장할 수
                    있습니다.
                  </p>
                )}
              </div>
              <div className="settings-garment-fields" hidden={settingsTab !== 'garment'}>
                <div className="flow-garment-summary" aria-label="이번 제작의 기준복">
                  {draft.garment.trim() ? (
                    draft.garment.split('\n').map((line, index) => <p key={index}>{line}</p>)
                  ) : (
                    <p>체형 기준복을 적용하세요.</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      draft.garment.trim() &&
                      !window.confirm('이 작업의 복장 설정을 체형 기준복으로 교체할까요?')
                    )
                      return;
                    change((n) => {
                      n.garment = BODY_REFERENCE_GARMENT.text;
                      n.garmentProfile = BODY_REFERENCE_GARMENT.id;
                    });
                  }}
                >
                  체형 기준복 적용
                </button>
                <p>
                  원본 복장을 가져오지 않습니다. 체형 기준복의 경계와 신체 변형 여부를 모든 시점에서
                  검수합니다. 과거 작업은 기준복을 적용한 새 버전으로 제출하세요.
                </p>
              </div>
            </fieldset>
            <details
              className="character-details body-adjustment-panel"
              open
              hidden={settingsTab !== 'character'}
            >
              <summary>부위별 체형 조절</summary>
              <p>
                1.0은 원본 크기, 1.0 미만은 작게, 초과는 크게 요청합니다. 원본 관찰값은 보존하고
                지정한 부위만 변경합니다.
              </p>
              <p className="muted">
                생성 요청에 쓰는 상대 조절값이며 정확한 치수 배율이나 모델 내부 가중치를 보장하지
                않습니다. 요청문에는 1.0에서 멀어진 정도에 따라 약함(1.15배 이내)·중간(1.5배
                이내)·강함 세 단계로 나갑니다. 작게 조절한 값은 역수로 셉니다(0.7 → 약 1.43배,
                중간).
              </p>
              <fieldset disabled={busy}>
                {Object.entries(BODY_PART_LABELS).map(([part, label]) => {
                  const key = part as keyof typeof BODY_PART_LABELS;
                  const current = draft.character.bodyAdjustments?.find((a) => a.part === key);
                  return (
                    <div key={key} className="body-adjustment-row">
                      <label
                        htmlFor={`body-weight-${key}`}
                        title="1.0은 원본 기준입니다. 낮추면 해당 부위를 작게, 높이면 크게 요청합니다. 다른 부위를 함께 바꾸지 않도록 출력하며 원본값은 덮어쓰지 않습니다."
                      >
                        {label}
                      </label>
                      <input
                        id={`body-weight-${key}`}
                        type="range"
                        step="0.1"
                        min="0.1"
                        max={Math.max(3, current?.weight ?? 1)}
                        aria-label={`${label} 크기 가중치`}
                        value={current?.weight ?? 1}
                        onChange={(e) =>
                          change((n) => {
                            n.character.bodyAdjustments = [
                              ...(n.character.bodyAdjustments ?? []).filter((a) => a.part !== key),
                              {
                                part: key,
                                weight: Number(e.target.value),
                              },
                            ];
                          })
                        }
                      />
                      <output htmlFor={`body-weight-${key}`}>
                        {(current?.weight ?? 1).toFixed(1)}
                      </output>
                      <button
                        type="button"
                        className="icon-button body-adjustment-reset"
                        aria-label={`${label} 가중치 초기화`}
                        title={`${label} 가중치를 원본 기준 1.0으로 초기화`}
                        disabled={!current}
                        onClick={() =>
                          change((n) => {
                            n.character.bodyAdjustments = n.character.bodyAdjustments?.filter(
                              (a) => a.part !== key,
                            );
                          })
                        }
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </fieldset>
            </details>
            <details className="character-details" hidden={settingsTab !== 'other'}>
              <summary>공통 촬영·자세 조건</summary>
              <fieldset disabled={busy}>
                {Object.entries(conditionLabels).map(([key, label]) => {
                  const k = key as keyof typeof conditionLabels;
                  return (
                    <div key={key}>
                      <label className="check-label">
                        <input
                          type="checkbox"
                          checked={draft.conditions[k].enabled}
                          onChange={(e) =>
                            change((n) => {
                              n.conditions[k].enabled = e.target.checked;
                            })
                          }
                        />
                        {label}
                      </label>
                      {!draft.conditions[k].enabled && (
                        <input
                          aria-label={`${label} 대체 조건`}
                          placeholder="필요하면 대체 조건을 적으세요"
                          value={draft.conditions[k].alternative}
                          onChange={(e) =>
                            change((n) => {
                              n.conditions[k].alternative = e.target.value;
                            })
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </fieldset>
            </details>
            <details className="character-details" hidden={settingsTab !== 'other'}>
              <summary>체형 가이드</summary>
              <fieldset disabled={busy}>
                <details>
                  <summary>수치로 가이드 작도</summary>
                  <CharacterGuide draft={draft} change={change} onBusy={setBusy} />
                </details>
                <label>
                  가이드 이미지
                  <select
                    aria-label="가이드 이미지"
                    value={draft.guide.imageId ?? ''}
                    onChange={(e) =>
                      change((n) => {
                        n.guide.imageId = e.target.value || null;
                      })
                    }
                  >
                    <option value="">선택 안 함</option>
                    {draft.character.images.map((img, i) => (
                      <option key={img.id} value={img.id}>
                        {i + 1}. {img.role}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={draft.guide.attachToRequest}
                    onChange={(e) =>
                      change((n) => {
                        n.guide.attachToRequest = e.target.checked;
                      })
                    }
                  />
                  생성 요청에 가이드 첨부
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={draft.guide.assembleWithResult}
                    onChange={(e) =>
                      change((n) => {
                        n.guide.assembleWithResult = e.target.checked;
                      })
                    }
                  />
                  완성된 4면도와 가이드 조립
                </label>
                <p className="muted">
                  제출·결과 기록에서 선택한 후보와 가이드를 조립해 PNG로 내려받을 수 있습니다.
                </p>
              </fieldset>
            </details>
            <div
              className="settings-character-fields"
              hidden={settingsTab !== 'character' && settingsTab !== 'other'}
            >
              {settingsTab === 'character' &&
                !draft.character.fields.some((field) => field.section === '체형') && (
                  <div className="flow-quick-baseline">
                    <div className="flow-quick-heading">
                      <span>먼저 채울 조건</span>
                      <h3>원본에서 보이는 체형</h3>
                      <p>
                        사진에서 확인한 외곽이나 비율만 적으세요. 이미지와 보이는 영역을 함께 남기면
                        제출 전 검사를 통과할 수 있습니다.
                      </p>
                    </div>
                    <div className="flow-quick-fields">
                      <label className="flow-quick-observation">
                        관찰한 체형
                        <textarea
                          rows={3}
                          value={quickBodyValue}
                          placeholder="예: 사선에서 허리와 골반의 외곽 차이가 보임. 가려진 후면 치수는 알 수 없음"
                          onChange={(e) => setQuickBodyValue(e.target.value)}
                        />
                      </label>
                      <label>
                        근거 이미지
                        <select
                          value={
                            draft.character.images.some((image) => image.id === quickBodyImageId)
                              ? quickBodyImageId
                              : (draft.character.images[0]?.id ?? '')
                          }
                          onChange={(e) => setQuickBodyImageId(e.target.value)}
                        >
                          {!draft.character.images.length && (
                            <option value="">원본을 먼저 등록하세요</option>
                          )}
                          {draft.character.images.map((image, index) => (
                            <option value={image.id} key={image.id}>
                              이미지 {index + 1}
                              {image.role ? ` · ${image.role}` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        사진에서 보이는 영역
                        <input
                          value={quickBodyRegion}
                          placeholder="예: 허리·골반 외곽"
                          onChange={(e) => setQuickBodyRegion(e.target.value)}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      className="primary"
                      disabled={
                        busy ||
                        !quickBodyValue.trim() ||
                        !quickBodyRegion.trim() ||
                        !draft.character.images.length
                      }
                      onClick={addQuickBody}
                    >
                      체형 기준 추가
                    </button>
                  </div>
                )}
              <div className="character-section-title">
                <h3>
                  {settingsTab === 'character'
                    ? `체형 기준 ${draft.character.fields.filter(isBodyCondition).length}개`
                    : `부가 요소 ${draft.character.fields.filter((field) => !isBodyCondition(field)).length}개`}
                </h3>
                {settingsTab === 'other' && (
                  <details className="flow-field-tools">
                    <summary>부가 요소 추가·관리</summary>
                    <div>{fieldControls}</div>
                  </details>
                )}
              </div>
              <details className="character-details" hidden={settingsTab !== 'other'}>
                <summary>이번 입력에 포함할 구역</summary>
                <fieldset disabled={busy} className="character-flags">
                  {CHARACTER_SECTIONS.map((section) => (
                    <label className="check-label" key={section}>
                      <input
                        type="checkbox"
                        checked={draft.character.sections.includes(section)}
                        onChange={(e) =>
                          change((n) => {
                            n.character.sections = e.target.checked
                              ? CHARACTER_SECTIONS.filter(
                                  (s) => s === section || n.character.sections.includes(s),
                                )
                              : n.character.sections.filter((s) => s !== section);
                          })
                        }
                      />
                      {section} 구역 포함
                    </label>
                  ))}
                </fieldset>
              </details>
              <details
                className={`flow-condition-list ${settingsTab === 'other' ? '' : 'is-main-list'}`}
                open={settingsTab === 'character'}
              >
                <summary>
                  {settingsTab === 'other'
                    ? `부가 요소 ${draft.character.fields.filter((field) => !isBodyCondition(field)).length}개 보기·편집`
                    : '캐릭터 조건 보기·편집'}
                </summary>
                <fieldset
                  disabled={busy}
                  className="character-fields"
                  tabIndex={0}
                  aria-label="캐릭터 조건 목록"
                  onCopy={(e) => {
                    const field = draft.character.fields.find((f) => f.id === activeField);
                    if (field && !isTextEditing(e.target) && !window.getSelection()?.toString()) {
                      e.preventDefault();
                      e.clipboardData.setData('text/plain', fieldText(field));
                      setMessage('조건을 복사했습니다.');
                    }
                  }}
                  onPaste={(e) => {
                    if (!busy && !isTextEditing(e.target)) {
                      const text = e.clipboardData.getData('text/plain');
                      if (text.includes('assetprompter-character-field-v1')) {
                        e.preventDefault();
                        pasteField(text);
                      }
                    }
                  }}
                >
                  {draft.character.fields.map(
                    (f, index) =>
                      (settingsTab === 'character' ? isBodyCondition(f) : !isBodyCondition(f)) && (
                        <div key={f.id} onFocus={() => setActiveField(f.id)}>
                          <ItemActions
                            id={f.id}
                            group="fields"
                            label={f.label}
                            direct
                            disabled={busy || hasPendingCandidate}
                            move={(direction) => moveFieldInGroup(f.id, direction)}
                            drop={(source) => moveField(source, index)}
                            actions={[
                              { label: '복사', run: () => void copyField(f) },
                              { label: '붙여넣기', run: () => void pasteFromClipboard() },
                              { label: '복제', run: () => duplicateField(f) },
                              {
                                label: '위로 이동',
                                disabled: !hasFieldNeighbor(f, -1),
                                run: () => moveFieldInGroup(f.id, -1),
                              },
                              {
                                label: '아래로 이동',
                                disabled: !hasFieldNeighbor(f, 1),
                                run: () => moveFieldInGroup(f.id, 1),
                              },
                              {
                                label: '삭제',
                                run: () =>
                                  change((n) => {
                                    n.character.fields = n.character.fields.filter(
                                      (x) => x.id !== f.id,
                                    );
                                  }),
                              },
                            ]}
                          >
                            <CharacterFieldEditor
                              expanded={!collapsed.includes(f.id)}
                              onExpanded={(open) =>
                                setCollapsed((ids) =>
                                  open
                                    ? ids.filter((id) => id !== f.id)
                                    : ids.includes(f.id)
                                      ? ids
                                      : [...ids, f.id],
                                )
                              }
                              field={f}
                              document={draft.character}
                              update={(edit) => updateField(f.id, edit)}
                              onPending={(value) =>
                                setPendingCandidates((ids) =>
                                  value
                                    ? ids.includes(f.id)
                                      ? ids
                                      : [...ids, f.id]
                                    : ids.filter((id) => id !== f.id),
                                )
                              }
                              remove={() =>
                                change((n) => {
                                  n.character.fields = n.character.fields.filter(
                                    (x) => x.id !== f.id,
                                  );
                                })
                              }
                            />
                          </ItemActions>
                        </div>
                      ),
                  )}
                </fieldset>
              </details>
            </div>
            <details className="character-details" hidden={settingsTab !== 'other'}>
              <summary>출력과 추정 옵션</summary>
              <fieldset disabled={busy}>
                {CHARACTER_OPTION_LABELS.map((o) => (
                  <div className="character-option" key={o.key}>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.character.options[o.key]}
                        onChange={(e) =>
                          change((n) => {
                            n.character.options[o.key] = e.target.checked;
                          })
                        }
                      />
                      {o.label}
                    </label>
                    <button
                      className="character-help"
                      aria-label={`${o.label} 도움말`}
                      title={o.tooltip}
                      onClick={() => setHelp(o)}
                    >
                      <HelpCircle size={16} />
                    </button>
                  </div>
                ))}
                <p className="muted">
                  각 항목에서 추정 요청문을 만들고 후보를 보관·채택하세요. 옵션만 켜도 값을 자동
                  생성하거나 채택하지 않습니다.
                </p>
              </fieldset>
            </details>
          </section>
          <section
            className="character-panel preview-column"
            hidden={flowStep !== 3}
            aria-label="제출문 미리보기 패널"
            tabIndex={0}
          >
            <div className="character-panel-head">
              <div>
                <h2>이미지 도구에 보낼 요청문</h2>
              </div>
            </div>
            <div className="character-preview-content">
              {(!previewCurrent || !preview?.ok) && (
                <div className="flow-submit-path">
                  <div>
                    <h3>
                      {!draft.character.images.length
                        ? '원본을 먼저 넣으세요'
                        : !previewCurrent
                          ? '요청문 확인 중'
                          : '조건을 마저 채우세요'}
                    </h3>
                    <p>
                      {!draft.character.images.length
                        ? '기준 이미지를 등록하세요.'
                        : !previewCurrent
                          ? '방금 바꾼 조건을 확인하고 있습니다.'
                          : '아래 경고를 해결하세요.'}
                    </p>
                  </div>
                  {!draft.character.images.length ? (
                    <button type="button" onClick={() => setFlowStep(0)}>
                      원본 등록으로
                    </button>
                  ) : !previewCurrent ? (
                    <button type="button" disabled>
                      확인 중…
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setFlowStep(2);
                        setSettingsTab('character');
                      }}
                    >
                      조건 채우기로
                    </button>
                  )}
                </div>
              )}
              <div className="character-metrics" aria-live="polite">
                {previewCurrent
                  ? `${preview?.characters ?? 0}자 · ${preview?.bytes ?? 0}바이트`
                  : '입력 확인 중…'}
              </div>
              {preview?.errors?.length ? (
                <div className="character-issues" role="alert">
                  <strong>제출 전에 확인하세요</strong>
                  <ul>
                    {preview.errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {preview?.warnings?.map((w, i) => (
                <p className="warning-text" key={i}>
                  {w}
                </p>
              ))}
              <div className="flow-prompt-code">
                <button
                  type="button"
                  className="flow-prompt-copy"
                  aria-label="요청문 복사"
                  title="요청문 복사"
                  disabled={!previewCurrent || !preview?.ok}
                  onClick={copyPrompt}
                >
                  <Copy size={16} aria-hidden="true" />
                </button>
                <pre aria-label="캐릭터 제출문" aria-busy={!previewCurrent}>
                  {preview?.prompt || '이미지와 제작 조건을 선택하면 제출문을 보여 줍니다.'}
                </pre>
              </div>

              <h3>함께 첨부할 원본 이미지</h3>
              <div className="flow-submit-images">
                {preview?.images.map((img, index) => (
                  <div key={img.id} className="flow-submit-image">
                    <img src={`/api/images/${img.fileId}`} alt={img.role} />
                    <div>
                      <strong>
                        {index + 1}. {img.role}
                      </strong>
                      <a
                        href={`/api/images/${img.fileId}`}
                        download={`원본-${index + 1}.${img.fileId.split('.').pop() ?? 'png'}`}
                      >
                        이미지 내려받기
                      </a>
                    </div>
                  </div>
                ))}
              </div>
              {previewCurrent && preview?.ok && (
                <div className="flow-submit-next">
                  <p>
                    요청문과 원본을 이미지 도구에 넣어 생성하세요. 결과 이미지가 나오면 다음으로
                    갑니다.
                  </p>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || hasPendingCandidate}
                    onClick={async () => {
                      if ((dirty || revision === 0) && !(await save())) return;
                      setFlowStep(4);
                    }}
                  >
                    결과 이미지를 받았어요 →
                  </button>
                </div>
              )}
              <details className="character-details">
                <summary>포함·제외 내역</summary>
                <ul>
                  {preview?.report.map((r, i) => (
                    <li key={i}>
                      {draft.character.fields.find((f) => f.id === r.id)?.label ??
                        (r.id.startsWith('section:')
                          ? r.id.slice(8)
                          : r.id === '__production'
                            ? '4면도 제작'
                            : '추정값')}{' '}
                      · {r.reason}
                    </li>
                  ))}
                </ul>
              </details>
              {!!preview?.repeatedCharacters && (
                <p className="muted">핵심 조건 반복으로 {preview.repeatedCharacters}자 추가</p>
              )}
            </div>
          </section>
          {flowStep === 1 && (
            <section
              className="character-panel flow-special-panel"
              aria-label="기준 정보 추출·검토"
            >
              <div className="character-panel-head">
                <div>
                  <h2>기준 정보 추출·검토</h2>
                </div>
              </div>
              <div className="flow-special-body">
                <p>
                  원본을 읽는 AI에서 체형 비례를 정리합니다. 꼭 필요한 표식만 부가 요소로 받습니다.
                  앱은 이미지를 자동으로 보내지 않습니다.
                </p>
                <button
                  className="primary"
                  disabled={busy || !draft.character.images.length || hasPendingCandidate}
                  onClick={() => setExtracting(true)}
                >
                  요청문·이미지·응답 열기
                </button>
                <ol className="flow-stage-list">
                  <li>
                    <strong>요청문 복사</strong>
                    <span>앱이 원본에 맞춘 요청문을 준비합니다.</span>
                  </li>
                  <li>
                    <strong>원본 첨부</strong>
                    <span>사용할 판독 서비스에 직접 이미지를 넣습니다.</span>
                  </li>
                  <li>
                    <strong>응답 확인</strong>
                    <span>받은 JSON을 붙여넣고 원본과 대조합니다.</span>
                  </li>
                </ol>
                {!draft.character.images.length && (
                  <p className="muted">원본 이미지를 먼저 등록하세요.</p>
                )}
                <p className="muted">
                  확인한 조건 {draft.character.fields.length}개 · 추출 서비스를 쓰지 않아도 다음
                  단계에서 체형을 직접 적을 수 있습니다.
                </p>
              </div>
            </section>
          )}
          {flowStep === 4 && (
            <section className="character-panel flow-special-panel" aria-label="결과 검수·판정">
              <div className="character-panel-head">
                <div>
                  <h2>결과 검수·판정</h2>
                </div>
              </div>
              <div className="flow-special-body">
                <p>
                  이미지 도구에서 받은 결과를 붙여넣어 저장하세요. 저장한 뒤 원본과 비교할 수
                  있습니다.
                </p>
                {latestRun?.revision === revision && latestRun.outcome?.status === 'images' ? (
                  <div className="flow-review-result">
                    <img
                      src={`/api/images/${latestRun.outcome.fileIds[0]}`}
                      alt="가장 최근에 등록한 결과 후보"
                    />
                    <div>
                      <small>등록된 결과 · 버전 {latestRun.revision}</small>
                      <h3>후보 이미지가 준비됐어요</h3>
                      <p>원본과 같은 시점을 찾아 얼굴·체형·기준복을 대조하세요.</p>
                    </div>
                  </div>
                ) : (
                  <div className="flow-review-empty">
                    <strong>
                      {latestRun?.revision === revision && latestRun.submission
                        ? '받은 결과를 등록하세요'
                        : '결과 이미지를 넣으세요'}
                    </strong>
                    <p>
                      {latestRun?.revision === revision && latestRun.submission
                        ? '결과 이미지를 넣으면 이 단계에 바로 표시됩니다.'
                        : '4단계에서 요청문을 복사해 이미지를 생성했다면, 여기에서 결과를 붙여넣으세요.'}
                    </p>
                  </div>
                )}
                <button
                  className="primary"
                  disabled={busy || revision === 0 || hasPendingCandidate}
                  onClick={() => setShowRuns(true)}
                >
                  {latestRun?.revision === revision && latestRun.outcome?.status === 'images'
                    ? '저장한 결과 검수하기'
                    : '결과 이미지 붙여넣기'}
                </button>
                {runLoadError && <p role="alert">제출 기록을 읽지 못했습니다: {runLoadError}</p>}
                {revision === 0 && (
                  <p className="muted">작업을 저장하면 제출·결과를 기록할 수 있습니다.</p>
                )}
              </div>
            </section>
          )}
        </div>
        <StepActions
          onBack={flowStep > 0 ? () => setFlowStep(flowStep - 1) : undefined}
          next={
            flowStep < characterFlowSteps.length - 1
              ? {
                  label: `다음: ${characterFlowSteps[flowStep + 1].title}`,
                  onClick: () => setFlowStep(flowStep + 1),
                }
              : undefined
          }
        />
      </CustomScrollArea>
      <div className="character-notice" role="status">
        {message}
      </div>
      {help && (
        <Dialog title={help.label} onClose={() => setHelp(null)}>
          <p className="character-tooltip-text">{help.tooltip}</p>
        </Dialog>
      )}
      {extracting && (
        <CharacterExtraction
          document={draft.character}
          onClose={() => setExtracting(false)}
          onApply={(fields, request, raw) => {
            // 판독 응답이 적은 관찰 방향을, 방향을 아직 적지 않은 원본에만 옮깁니다.
            const directions = extractionDirections(raw, draft.character);
            change((n) => {
              for (const image of n.character.images)
                if (!image.direction && directions[image.id])
                  image.direction = directions[image.id];
              n.character.fields.push(
                ...fields.map((field) => ({ ...field, id: crypto.randomUUID() })),
              );
              n.character.extractionHistory = [
                ...(n.character.extractionHistory ?? []),
                {
                  request,
                  raw,
                  reviewedAt: new Date().toISOString(),
                  imageIds: n.character.images.map((i) => i.id),
                },
              ];
            });
            setExtracting(false);
            setMessage(
              `검토한 조건을 추가했습니다. 추출 원문과 요청문을 작업에 보관합니다.${
                Object.keys(directions).length
                  ? ' 응답이 적은 관찰 방향을 원본의 ‘인물을 보여 주는 방향’에 옮겼습니다. 1단계에서 확인하세요.'
                  : ''
              }`,
            );
          }}
        />
      )}
      {showRuns && (
        <CharacterRuns
          characterId={draft.character.id}
          revision={revision}
          canPrepare={!dirty && !hasPendingCandidate && previewCurrent && !!preview?.ok}
          onClose={() => setShowRuns(false)}
          onRetry={(next) => {
            setShowRuns(false);
            replace({ draft: next, revision: 0, latestRevision: 0 });
            // 미저장 변경이 있으면 확인 창이 먼저 뜨므로, 바로 바뀐 때에만 조건 정리 단계로 옮깁니다.
            if (!dirty && !hasPendingCandidate) {
              setFlowStep(2);
              setMessage(
                '제출 당시 설정을 새 작업으로 복사했습니다. 결과 후보는 자동 첨부하지 않았습니다.',
              );
            }
          }}
        />
      )}
      {opening && (
        <WorkPicker
          base="/characters"
          adoption="character"
          busy={busy}
          onOpen={(id, version) =>
            request<Saved>(
              `/characters/${encodeURIComponent(id)}${version ? `?revision=${version}` : ''}`,
            )
              .then(replace)
              .catch((e) => setFailure((e as Error).message))
          }
          onClose={() => setOpening(false)}
        />
      )}
      {replacement && (
        <Dialog title="저장하지 않은 변경이 있습니다" onClose={() => setReplacement(null)}>
          <p>현재 변경을 저장하려면 닫고 저장하세요. 계속하면 현재 편집 내용을 바꿉니다.</p>
          <button
            onClick={() => {
              applySaved(replacement);
            }}
          >
            저장하지 않고 계속
          </button>
          <button onClick={() => setReplacement(null)}>돌아가기</button>
        </Dialog>
      )}
    </main>
  );
}
