import { CopyPromptButton } from './CopyPromptButton.tsx';
import { WorkspaceHeader } from './WorkspaceHeader.tsx';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { useEffect, useRef, useState } from 'react';
import { WorkspaceToolbar, saveState } from './WorkspaceToolbar.tsx';
import { WorkPicker } from './WorkPicker.tsx';
import { usePreview } from './usePreview.ts';
import {
  compileWeightedGuide,
  inspectWeights,
  type WeightedGuide,
} from '../core/weighted-guide.ts';
import { api, request } from './api.ts';
import './costume-workspace.css';
import './weighted-guide.css';

const labels = { pose_composition: '포즈·구도', style: '스타일', expression: '표정' };
type Saved = { draft: WeightedGuide; revision: number; latestRevision?: number };
type Preview = ReturnType<typeof compileWeightedGuide>;
function fresh(): WeightedGuide {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '새 가이드',
    kind: 'pose_composition',
    text: '',
    target: '',
    supplement: '',
    references: [],
  };
}
function position(text: string, offset: number) {
  const lines = text.slice(0, offset).split('\n');
  return `${lines.length}행 ${[...lines.at(-1)!].length + 1}열`;
}

/** 원문을 직접 편집하고 제출 검사와 버전 저장을 구분합니다. */
export function WeightedGuideWorkspace() {
  const [draft, setDraft] = useState(fresh);
  const [revision, setRevision] = useState(0);
  const [latest, setLatest] = useState(0);
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const [past, setPast] = useState<WeightedGuide[]>([]);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [limit, setLimit] = useState('');
  const editor = useRef<HTMLTextAreaElement>(null);
  const dirty = savedText !== JSON.stringify(draft);
  const historical = revision > 0 && revision < latest;
  const analysis = inspectWeights(draft.text);
  const { preview, current } = usePreview<Preview>({
    path: '/guide-preview',
    key: JSON.stringify([draft, limit]),
    body: () => ({ draft, ...(limit ? { maxCharacters: Number(limit) } : {}) }),
    fallback: (text) =>
      ({ ok: false, errors: [text], prompt: '', characters: 0, bytes: 0 }) as unknown as Preview,
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const change = (edit: (next: WeightedGuide) => void) => {
    const next = structuredClone(draft);
    edit(next);
    setPast((p) => [...p.slice(-49), draft]);
    setDraft(next);
  };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const apply = (value: Saved) => {
    setDraft(value.draft);
    setRevision(value.revision);
    setLatest(value.latestRevision ?? value.revision);
    setSavedText(JSON.stringify(value.draft));
    setPast([]);
  };
  const open = (id: string, version?: number) => {
    if (dirty && !confirm('저장하지 않은 변경을 버리고 가이드를 열까요?')) return;
    setOpening(false);
    void run(async () => {
      const value = await request<Saved>(
        `/guides/${encodeURIComponent(id)}${version ? `?revision=${version}` : ''}`,
      );
      apply(value);
      setMessage(version ? `버전 ${value.revision}을 열었습니다.` : '저장한 가이드를 열었습니다.');
    });
  };
  const save = (copy: boolean) =>
    void run(async () => {
      if (historical && !copy) throw new Error('과거 버전은 사본으로 저장하세요.');
      const payload = copy
        ? {
            ...draft,
            id: crypto.randomUUID(),
            name: `${draft.name} · 사본`,
            ...(revision ? { basedOn: { guideId: draft.id, revision } } : {}),
          }
        : draft;
      const value = await request<Saved>('/guides', {
        method: 'POST',
        body: JSON.stringify({ draft: payload, revision: copy ? 0 : revision }),
      });
      apply(value);
      setMessage(copy ? '사본으로 저장했습니다.' : '');
    });
  const selectRange = (start: number, end: number) => {
    editor.current?.focus();
    editor.current?.setSelectionRange(start, end);
  };
  const download = () => {
    if (!current || !preview?.ok) return;
    const url = URL.createObjectURL(
      new Blob([preview.prompt], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${labels[draft.kind]}-가이드.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };
  useSaveShortcut(() => void save(false), !busy && dirty && !historical);
  return (
    <div className="costume-app guide-app">
      <WorkspaceHeader
        path="/guides"
        title="가중치 가이드"
        description="원문과 적용 범위를 함께 보관"
      />
      <fieldset disabled={busy} className="guide-controls">
        <WorkspaceToolbar
          label="가이드 작업 관리"
          nameLabel="가이드 이름"
          name={draft.name}
          onName={(value) =>
            change((d) => {
              d.name = value;
            })
          }
          busy={busy}
          onNew={() => {
            if (dirty && !confirm('저장하지 않은 변경을 버리고 새 가이드를 만들까요?')) return;
            apply({ draft: fresh(), revision: 0 });
            setError('');
            setMessage('');
          }}
          onOpen={() => setOpening(true)}
          onSave={() => save(false)}
          canSave={dirty && !historical}
          onSaveCopy={() => save(true)}
          undo={{
            disabled: !past.length,
            onClick: () => {
              setDraft(past.at(-1)!);
              setPast((p) => p.slice(0, -1));
            },
          }}
          status={saveState({ busy, dirty, revision }, message)}
        />
        {error && <p role="alert">{error}</p>}
        {historical && (
          <p className="guide-notice">과거 버전입니다. 수정한 내용은 사본으로 저장하세요.</p>
        )}
        {draft.basedOn && (
          <p>
            출발한 가이드: {draft.basedOn.guideId} · v{draft.basedOn.revision}
          </p>
        )}
        <main className="guide-layout">
          <div>
            <section className="costume-card">
              <h2>1. 가이드와 적용 대상</h2>
              <label>
                종류
                <select
                  aria-label="종류"
                  value={draft.kind}
                  onChange={(e) =>
                    change((d) => {
                      d.kind = e.target.value as WeightedGuide['kind'];
                    })
                  }
                >
                  {Object.entries(labels).map(([key, label]) => (
                    <option value={key} key={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                적용 대상
                <input
                  value={draft.target}
                  placeholder="인물 A와 인물 B / 장면 전체"
                  title="이 가이드를 적용할 인물이나 장면을 직접 지정하세요. 다른 대상의 외형까지 가져오지 않습니다."
                  onChange={(e) =>
                    change((d) => {
                      d.target = e.target.value;
                    })
                  }
                />
              </label>
              <label>
                가중치 원문
                <textarea
                  ref={editor}
                  aria-label="가중치 원문"
                  spellCheck={false}
                  rows={9}
                  value={draft.text}
                  onChange={(e) =>
                    change((d) => {
                      d.text = e.target.value;
                    })
                  }
                  aria-describedby="weight-help"
                />
              </label>
              <p id="weight-help" className="costume-hint">
                {
                  '{내용} 강조 · [내용] 약화 · 1.3::내용:: 수치 구간. 약화는 제외가 아닙니다. ::는 열린 괄호도 닫습니다.'
                }
              </p>
              <label>
                관계·범위 보완
                <textarea
                  rows={3}
                  aria-label="관계·범위 보완"
                  value={draft.supplement}
                  title="태그만으로 빠지는 인물의 좌우, 접지, 상호작용과 적용 범위를 짧게 적으세요. 이 칸은 가중치 문법으로 해석하지 않습니다."
                  onChange={(e) =>
                    change((d) => {
                      d.supplement = e.target.value;
                    })
                  }
                />
              </label>
              <details>
                <summary>문법 검사와 오류 위치</summary>
                {!analysis.errors.length && <p>문법 오류 없음 · 생성 준수 판정 아님</p>}
                {analysis.errors.map((e, i) => (
                  <p key={i}>
                    <button
                      className="guide-diagnostic"
                      onClick={() => selectRange(e.offset, e.offset + 1)}
                    >
                      {position(draft.text, e.offset)}: {e.message}
                    </button>
                  </p>
                ))}
                {analysis.warnings.map((e, i) => (
                  <p key={i}>
                    {position(draft.text, e.offset)}: {e.message}
                  </p>
                ))}
                <ul>
                  {analysis.scopes.map((s, i) => (
                    <li key={i}>
                      <button
                        className="guide-diagnostic"
                        onClick={() => selectRange(s.contentStart, s.contentEnd)}
                      >
                        {position(draft.text, s.start)} ·{' '}
                        {s.kind === 'numeric'
                          ? `수치 ${s.value}`
                          : s.kind === 'strengthen'
                            ? '강조'
                            : '약화'}
                        : {draft.text.slice(s.contentStart, s.contentEnd)}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            </section>
            <section className="costume-card">
              <h2>2. 작성 근거</h2>
              <p className="costume-hint">
                선택 사항입니다. 작성과 대조에만 사용하며 최종 입력에 자동 첨부하지 않습니다.
              </p>
              <label>
                근거 이미지 등록
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file)
                      void run(async () => {
                        const uploaded = await api.upload(file);
                        change((d) => {
                          d.references.push({
                            id: crypto.randomUUID(),
                            fileId: uploaded.fileId,
                            region: '',
                          });
                        });
                      });
                  }}
                />
              </label>
              {draft.references.map((r, i) => (
                <div className="guide-reference" key={r.id}>
                  <a href={`/api/images/${r.fileId}`} target="_blank" rel="noreferrer">
                    <img src={`/api/images/${r.fileId}`} alt={`근거 이미지 ${i + 1}`} />
                  </a>
                  <label>
                    근거 {i + 1}의 참고 영역
                    <input
                      value={r.region}
                      onChange={(e) =>
                        change((d) => {
                          d.references[i].region = e.target.value;
                        })
                      }
                    />
                  </label>
                  <button
                    onClick={() =>
                      change((d) => {
                        d.references.splice(i, 1);
                      })
                    }
                  >
                    근거 {i + 1} 제외
                  </button>
                </div>
              ))}
            </section>
          </div>
          <aside
            className="costume-card guide-preview workspace-preview"
            aria-label="가이드 제출 확인"
            tabIndex={0}
          >
            <h2>3. 제출 전 확인</h2>
            <p>작성 원문과 문법 설명을 함께 전달합니다. GPT의 수치 해석은 검증되지 않았습니다.</p>
            <label>
              문자 수 상한 (선택)
              <input
                type="number"
                min="1"
                step="1"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </label>
            <p className="workspace-metrics" aria-live="polite">
              {current && preview
                ? `${preview.characters}자 · ${preview.bytes}바이트`
                : '입력 확인 중…'}
            </p>
            {preview?.errors.length ? (
              <div className="workspace-issues" role="alert">
                <strong>제출 전에 확인하세요</strong>
                <ul>
                  {preview.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            ) : (
              preview && (
                <p className="costume-hint">
                  입력 형식 검사만 통과했습니다. 생성 품질 판정이 아닙니다.
                </p>
              )
            )}
            <pre aria-label="가이드 제출문" aria-busy={!current}>
              {preview?.prompt ?? ''}
            </pre>
            <div className="costume-row">
              <CopyPromptButton
                text={preview?.prompt ?? ''}
                disabled={busy || !current || !preview?.ok}
              />
              <button disabled={!current || !preview?.ok} onClick={download}>
                제출문 내려받기
              </button>
            </div>
          </aside>
        </main>
      </fieldset>
      {opening && (
        <WorkPicker
          base="/guides"
          busy={busy}
          describe={(w) => labels[w.kind as keyof typeof labels] ?? ''}
          onOpen={open}
          onClose={() => setOpening(false)}
        />
      )}
    </div>
  );
}
