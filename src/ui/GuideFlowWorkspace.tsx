import { Check, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  guideDefinitionKey,
  inspectWeights,
  supplementLabel,
  type WeightedGuide,
} from '../core/weighted-guide.ts';
import { api, request } from './api.ts';
import { guideFlows, type GuideKind } from './guide-flow.ts';
import { CopyIconButton } from './shared/CopyIconButton.tsx';
import { ImageInput } from './shared/ImageInput.tsx';
import { StepHeading } from './shared/StepHeading.tsx';
import { StepActions } from './shared/StepActions.tsx';
import { ImageDropzone } from './shared/ImageDropzone.tsx';
import { ImageRegionPicker } from './shared/ImageRegionPicker.tsx';
import { PropAxisEditor } from './shared/PropAxisEditor.tsx';
import { PoseBodyCorrectionDialog } from './shared/PoseBodyCorrectionDialog.tsx';
import { PosePropRemovalDialog } from './shared/PosePropRemovalDialog.tsx';
import { FlowSidebar } from './shared/FlowSidebar.tsx';
import { GuideTagExtraction } from './GuideTagExtraction.tsx';
import { CustomScrollArea } from './shared/CustomScrollArea.tsx';
import { usePreview } from './usePreview.ts';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { WorkPicker } from './shared/WorkPicker.tsx';
import { WorkspaceHeader } from './shared/WorkspaceHeader.tsx';
import { WorkspaceToolbar, saveState } from './shared/WorkspaceToolbar.tsx';
import './guide-flow.css';

type Saved = { draft: WeightedGuide; revision: number; latestRevision?: number };
type Preview = { ok: boolean; errors: string[]; prompt: string; characters: number; bytes: number };

function fresh(kind: GuideKind): WeightedGuide {
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: `새 ${guideFlows[kind].shortTitle} 가이드`,
    kind,
    text: '',
    target: '',
    supplement: '',
    references: [],
    candidates: [],
  };
}

function position(text: string, offset: number) {
  const lines = text.slice(0, offset).split('\n');
  return `${lines.length}행 ${[...lines.at(-1)!].length + 1}열`;
}

/** 세 종류의 자료·작성·복사 흐름을 같은 편집 기능으로 구성합니다. */
export function GuideFlowWorkspace({ kind }: { kind: GuideKind }) {
  const config = guideFlows[kind];
  const [draft, setDraft] = useState(() => fresh(kind));
  const [revision, setRevision] = useState(0);
  const [latest, setLatest] = useState(0);
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const [past, setPast] = useState<WeightedGuide[]>([]);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [limit, setLimit] = useState('');
  const [comparedCandidate, setComparedCandidate] = useState('');
  const [comparedReference, setComparedReference] = useState(0);
  const [cropReference, setCropReference] = useState<number | null>(null);
  const [axisCandidate, setAxisCandidate] = useState<string | null>(null);
  const [bodyCandidate, setBodyCandidate] = useState<string | null>(null);
  const [removePropCandidate, setRemovePropCandidate] = useState<string | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const dirty = savedText !== JSON.stringify(draft);
  const historical = revision > 0 && revision < latest;
  const analysis = inspectWeights(draft.text);
  const { preview, current } = usePreview<Preview>({
    path: '/guide-preview',
    key: JSON.stringify([draft, limit]),
    body: () => ({ draft, ...(limit ? { maxCharacters: Number(limit) } : {}) }),
    fallback: (text) => ({ ok: false, errors: [text], prompt: '', characters: 0, bytes: 0 }),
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
    if (guideDefinitionKey(next) !== guideDefinitionKey(draft)) delete next.acceptedCandidateId;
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
  const apply = (value: Saved, resetStep = true) => {
    setDraft(value.draft);
    setRevision(value.revision);
    setLatest(value.latestRevision ?? value.revision);
    setSavedText(JSON.stringify(value.draft));
    setPast([]);
    setComparedCandidate(value.draft.acceptedCandidateId ?? '');
    setComparedReference(0);
    if (resetStep) setStep(0);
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
      apply(value, false);
      setMessage(copy ? '사본으로 저장했습니다.' : '저장했습니다.');
    });
  const open = (id: string, version?: number) => {
    if (dirty && !confirm('저장하지 않은 변경을 버리고 가이드를 열까요?')) return;
    void run(async () => {
      const value = await request<Saved>(
        `/guides/${encodeURIComponent(id)}${version ? `?revision=${version}` : ''}`,
      );
      if (value.draft.kind !== kind)
        throw new Error('다른 종류의 가이드는 해당 작업실에서 여세요.');
      apply(value);
      setOpening(false);
      setMessage('저장한 가이드를 열었습니다.');
    });
  };
  const download = () => {
    if (!current || !preview?.ok) return;
    const url = URL.createObjectURL(
      new Blob([preview.prompt], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${config.shortTitle}-가이드.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };
  useSaveShortcut(() => save(false), !busy && dirty && !historical);

  const addReferences = (files: File[]) =>
    void run(async () => {
      for (const file of files) {
        const uploaded = await api.upload(file);
        change((d) => {
          d.references.push({ id: crypto.randomUUID(), fileId: uploaded.fileId, region: '' });
        });
      }
    });
  return (
    <div className="guide-flow-app workspace-shell">
      <FlowSidebar
        title={config.title}
        description="레퍼런스에서 기준 이미지를 만들고 결과를 보관하세요."
        steps={config.steps}
        active={step}
        onSelect={setStep}
      />
      <WorkspaceHeader path={config.path} title={config.shortTitle} />
      <WorkspaceToolbar
        label={`${config.shortTitle} 작업 관리`}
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
          apply({ draft: fresh(kind), revision: 0 });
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
      <CustomScrollArea
        className="guide-flow-scroll"
        label={`${config.title} 내용`}
        resetKey={step}
      >
        <div className="guide-flow-content">
          <StepHeading
            heading={config.steps[step].heading}
            description={config.steps[step].description}
          />
          {error && (
            <p className="guide-flow-error" role="alert">
              {error}
            </p>
          )}
          {historical && (
            <p className="guide-flow-note">과거 버전입니다. 수정한 내용은 사본으로 저장하세요.</p>
          )}
          {step === 0 && (
            <section className="guide-flow-panel" aria-label={config.sourceTitle}>
              <div className="flow-card-head">
                <h3>{config.sourceTitle}</h3>
                {draft.references.length > 0 && (
                  <ImageDropzone
                    compact
                    title=""
                    buttonLabel="추가"
                    inputLabel="근거 이미지 파일 선택"
                    disabled={busy}
                    onFiles={addReferences}
                  />
                )}
              </div>
              <p>{config.sourceHelp}</p>
              <p className="guide-source-boundary">{config.sourceBoundary}</p>
              {draft.references.length ? (
                <div className="guide-source-grid">
                  {draft.references.map((reference, index) => (
                    <div className="guide-source-card" key={reference.id}>
                      <a href={`/api/images/${reference.fileId}`} target="_blank" rel="noreferrer">
                        <img
                          src={`/api/images/${reference.fileId}`}
                          alt={`${config.sourceTitle} ${index + 1}`}
                        />
                      </a>
                      <label>
                        참고할 부분
                        <input
                          value={reference.region}
                          placeholder="예: 카메라 시점과 손의 위치"
                          onChange={(e) =>
                            change((d) => {
                              d.references[index].region = e.target.value;
                            })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="guide-source-remove"
                        aria-label={`이미지 ${index + 1} 제외`}
                        title="이미지 제외"
                        onClick={() =>
                          change((d) => {
                            d.references.splice(index, 1);
                          })
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <ImageDropzone
                  title="레퍼런스 이미지를 넣으세요"
                  buttonLabel="이미지 선택"
                  inputLabel="근거 이미지 파일 선택"
                  disabled={busy}
                  onFiles={addReferences}
                />
              )}
            </section>
          )}
          {step === 1 && (
            <section className="guide-flow-panel" aria-label={config.editorTitle}>
              <h3>{config.editorTitle}</h3>
              <p>{config.editorHelp}</p>
              <label>
                적용 대상
                <input
                  value={draft.target}
                  placeholder={config.targetPlaceholder}
                  onChange={(e) =>
                    change((d) => {
                      d.target = e.target.value;
                    })
                  }
                />
              </label>
              {kind === 'pose_composition' && (
                <label>
                  손에 든 소품
                  <select
                    value={draft.propHandling ?? ''}
                    onChange={(e) =>
                      change((d) => {
                        if (e.target.value)
                          d.propHandling = e.target.value as NonNullable<
                            WeightedGuide['propHandling']
                          >;
                        else delete d.propHandling;
                      })
                    }
                  >
                    <option value="">고르세요</option>
                    <option value="none">소품 없음</option>
                    <option value="remove">소품을 지우고 손 모양만 유지</option>
                    <option value="keep">소품을 남김 (색·장식만 제거)</option>
                  </select>
                </label>
              )}
              <GuideTagExtraction
                key={draft.id}
                guide={draft}
                onApply={(text, supplement) => {
                  change((d) => {
                    d.text = text;
                    if (supplement) d.supplement = supplement;
                  });
                  setMessage(
                    supplement
                      ? `판독 응답의 태그와 ‘${supplementLabel(kind)}’을 넣었습니다. 아래에서 고칠 수 있습니다.`
                      : '판독 응답의 태그를 넣었습니다. 아래에서 고칠 수 있습니다.',
                  );
                }}
              />
              <label>
                기준 이미지에서 확인한 태그·가중치
                <textarea
                  ref={editor}
                  spellCheck={false}
                  rows={6}
                  value={draft.text}
                  placeholder="기준 이미지에서 확인한 특징을 태그로 적으세요. 필요할 때만 {강조}나 1.3::가중치::를 쓰세요."
                  onChange={(e) =>
                    change((d) => {
                      d.text = e.target.value;
                    })
                  }
                />
              </label>
              <p className="guide-syntax-hint">
                {'{내용} 강조 · [내용] 약화 · 1.3::내용:: 수치 구간'}
              </p>
              <label>
                {supplementLabel(kind)}{' '}
                <span className="guide-optional">{kind === 'style' ? '권장' : '선택'}</span>
                <textarea
                  rows={3}
                  value={draft.supplement}
                  placeholder={config.supplementHelp}
                  onChange={(e) =>
                    change((d) => {
                      d.supplement = e.target.value;
                    })
                  }
                />
              </label>
              {kind === 'style' && !draft.supplement.trim() && (
                <p className="guide-syntax-hint">
                  그림체 설명이 비어 있습니다. 설명 없이 태그와 기준 이미지만 보내면 선의 결과 채색
                  방식이 결과에 잘 옮겨지지 않습니다.
                </p>
              )}
              <details className="guide-syntax-details">
                <summary>
                  문법 검사 상세{' '}
                  {analysis.errors.length ? `· 오류 ${analysis.errors.length}개` : ''}
                </summary>
                {!analysis.errors.length && <p>문법 오류가 없습니다. 생성 품질 판정은 아닙니다.</p>}
                {analysis.errors.map((item, index) => (
                  <button
                    type="button"
                    key={index}
                    onClick={() => {
                      editor.current?.focus();
                      editor.current?.setSelectionRange(item.offset, item.offset + 1);
                    }}
                  >
                    {position(draft.text, item.offset)} · {item.message}
                  </button>
                ))}
                {analysis.warnings.map((item, index) => (
                  <p key={index}>
                    {position(draft.text, item.offset)} · {item.message}
                  </p>
                ))}
                {analysis.scopes.length > 0 && (
                  <div className="guide-scope-list">
                    <strong>가중치 구간</strong>
                    {analysis.scopes.map((scope, index) => (
                      <button
                        type="button"
                        key={index}
                        onClick={() => {
                          editor.current?.focus();
                          editor.current?.setSelectionRange(scope.contentStart, scope.contentEnd);
                        }}
                      >
                        {position(draft.text, scope.start)} ·{' '}
                        {scope.kind === 'numeric'
                          ? `수치 ${scope.value}`
                          : scope.kind === 'strengthen'
                            ? '강조'
                            : '약화'}
                        : {draft.text.slice(scope.contentStart, scope.contentEnd)}
                      </button>
                    ))}
                  </div>
                )}
              </details>
            </section>
          )}
          {step === 2 && (
            <section
              className={`guide-flow-panel${kind === 'style' ? ' guide-style-choice' : ''}`}
              aria-label={kind === 'style' ? '스타일 기준 이미지 선택' : '이미지 제작 요청'}
            >
              <h3>{kind === 'style' ? '스타일 기준 이미지 선택' : '이미지 제작 요청'}</h3>
              <p>
                {kind === 'style'
                  ? '선·채색·명암·질감이 잘 보이는 원본 전체나 필요한 영역을 고르세요. 이 이미지가 나중에 첨부할 기준 이미지입니다.'
                  : '아래 레퍼런스 이미지를 번호 순서대로 외부 이미지 도구에 첨부하고 요청문을 복사하세요.'}
              </p>
              <div className="guide-submit-references">
                {draft.references.map((reference, index) => (
                  <a
                    key={reference.id}
                    href={`/api/images/${reference.fileId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={`/api/images/${reference.fileId}`}
                      alt={`첨부할 레퍼런스 이미지 ${index + 1}`}
                    />
                    <span>
                      이미지 {index + 1} · {reference.region || '참고 영역 미지정'}
                    </span>
                  </a>
                ))}
              </div>
              {kind !== 'style' && (
                <p>
                  원본 자체가 기준으로 적합하면 다시 그리지 않고 결과 후보로 가져올 수 있습니다.
                </p>
              )}
              <div className="guide-prompt-tools">
                {draft.references.map((reference, index) => (
                  <button key={reference.id} type="button" onClick={() => setCropReference(index)}>
                    이미지 {index + 1} 영역 선택
                  </button>
                ))}
              </div>
              <div className="guide-prompt-tools">
                {draft.references.map((reference, index) => (
                  <button
                    key={reference.id}
                    type="button"
                    onClick={() => {
                      const candidateId = crypto.randomUUID();
                      change((d) => {
                        d.candidates = [
                          ...(d.candidates ?? []),
                          {
                            id: candidateId,
                            fileId: reference.fileId,
                            note: '',
                            sourceReferenceId: reference.id,
                            definitionKey: guideDefinitionKey(d),
                          },
                        ];
                      });
                      setComparedCandidate(candidateId);
                      setComparedReference(index);
                      setStep(3);
                    }}
                  >
                    이미지 {index + 1}을 기준 후보로 사용
                  </button>
                ))}
              </div>
              {kind !== 'style' &&
                (!current || !preview ? (
                  <p className="guide-flow-pending" role="status">
                    요청문과 레퍼런스 순서를 확인하고 있습니다.
                  </p>
                ) : preview.errors.length ? (
                  <div className="guide-flow-issues" role="alert">
                    <strong>복사하기 전에 확인하세요</strong>
                    <ul>
                      {preview.errors.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="guide-flow-ok">
                    요청문과 레퍼런스 순서를 확인했습니다. 외부 도구에서 이미지를 만든 뒤 다음
                    단계에 등록하세요.
                  </p>
                ))}
              {kind !== 'style' && (
                <>
                  <div className="guide-prompt-box">
                    <CopyIconButton
                      text={preview?.prompt ?? ''}
                      disabled={busy || !current || !preview?.ok}
                      label="요청문 복사"
                    />
                    <pre aria-label="가이드 제출문" aria-busy={!current || !preview}>
                      {preview?.prompt ?? ''}
                    </pre>
                  </div>
                  <div className="guide-prompt-tools">
                    <span aria-live="polite">
                      {current && preview
                        ? `${preview.characters}자 · ${preview.bytes}바이트`
                        : '입력 확인 중…'}
                    </span>
                    <button type="button" disabled={!current || !preview?.ok} onClick={download}>
                      요청문 파일 저장
                    </button>
                  </div>
                  <details className="guide-syntax-details">
                    <summary>문자 수 상한 설정</summary>
                    <label>
                      상한 문자 수
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={limit}
                        onChange={(e) => setLimit(e.target.value)}
                      />
                    </label>
                  </details>
                </>
              )}
            </section>
          )}
          {step === 3 && (
            <section className="guide-flow-panel" aria-label="결과 비교·보관">
              <h3>{kind === 'style' ? '선택한 기준 이미지' : '결과 이미지'}</h3>
              <p>
                {kind === 'style'
                  ? '고른 원본 전체나 영역을 레퍼런스와 비교하세요. 새로 그린 시험 이미지는 스타일 확인에만 쓰며 기준으로 채택하지 않습니다.'
                  : '원본에서 가져온 후보나 외부 도구에서 받은 이미지를 레퍼런스와 나란히 보세요. 맞는 결과만 채택하세요.'}
              </p>
              {kind !== 'style' && (
                <ImageInput
                  disabled={busy}
                  onFiles={(files) =>
                    void run(async () => {
                      const uploaded = await Promise.all(files.map((file) => api.upload(file)));
                      const candidates = uploaded.map((file) => ({
                        id: crypto.randomUUID(),
                        fileId: file.fileId,
                        note: '',
                        definitionKey: guideDefinitionKey(draft),
                      }));
                      change((d) => {
                        d.candidates = [...(d.candidates ?? []), ...candidates];
                      });
                      setComparedCandidate(candidates.at(-1)!.id);
                    })
                  }
                />
              )}
              {(draft.candidates?.length ?? 0) > 0 && (
                <div className="guide-result-compare">
                  <div>
                    <label>
                      비교할 레퍼런스
                      <select
                        value={comparedReference}
                        onChange={(e) => setComparedReference(Number(e.target.value))}
                      >
                        {draft.references.map((ref, index) => (
                          <option key={ref.id} value={index}>
                            이미지 {index + 1} · {ref.region}
                          </option>
                        ))}
                      </select>
                    </label>
                    <img
                      src={`/api/images/${draft.references[comparedReference]?.fileId ?? draft.references[0]?.fileId}`}
                      alt="비교할 레퍼런스 이미지"
                    />
                  </div>
                  <div>
                    <label>
                      비교할 결과
                      <select
                        value={comparedCandidate || draft.candidates?.at(-1)?.id}
                        onChange={(e) => setComparedCandidate(e.target.value)}
                      >
                        {draft.candidates?.map((candidate, index) => (
                          <option key={candidate.id} value={candidate.id}>
                            결과 {index + 1}
                            {candidate.id === draft.acceptedCandidateId ? ' · 채택됨' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    {kind === 'pose_composition' && (
                      <div className="guide-result-corrections">
                        <button
                          type="button"
                          className="guide-result-axis-action"
                          onClick={() =>
                            setAxisCandidate(
                              comparedCandidate || draft.candidates?.at(-1)?.id || null,
                            )
                          }
                        >
                          소품 축 보정
                        </button>
                        <button
                          type="button"
                          className="guide-result-axis-action"
                          onClick={() =>
                            setBodyCandidate(
                              comparedCandidate || draft.candidates?.at(-1)?.id || null,
                            )
                          }
                        >
                          체형만 보정
                        </button>
                        <button
                          type="button"
                          className="guide-result-axis-action"
                          onClick={() =>
                            setRemovePropCandidate(
                              comparedCandidate || draft.candidates?.at(-1)?.id || null,
                            )
                          }
                        >
                          소품만 지우기
                        </button>
                      </div>
                    )}
                    <img
                      src={`/api/images/${(draft.candidates?.find((c) => c.id === comparedCandidate) ?? draft.candidates?.at(-1))?.fileId}`}
                      alt="비교할 결과 이미지"
                    />
                  </div>
                </div>
              )}
              {draft.candidates?.map((candidate, index) => (
                <div className="guide-result-row" key={candidate.id}>
                  <span>
                    {candidate.crop
                      ? '원본 영역'
                      : candidate.sourceReferenceId
                        ? '원본 전체'
                        : '등록한 결과'}
                  </span>
                  <a href={`/api/images/${candidate.fileId}`} target="_blank" rel="noreferrer">
                    결과 {index + 1} 크게 보기
                  </a>
                  <a
                    href={`/api/images/${candidate.fileId}`}
                    download={`${draft.name}-${index + 1}.${candidate.fileId.split('.').at(-1)}`}
                  >
                    이미지 저장
                  </a>
                  <input
                    aria-label={`결과 ${index + 1} 비교 메모`}
                    placeholder="일치하는 특징과 다른 점을 적으세요"
                    value={candidate.note}
                    onChange={(e) =>
                      change((d) => {
                        d.candidates![index].note = e.target.value;
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label={`결과 ${index + 1} ${draft.acceptedCandidateId === candidate.id ? '채택 취소' : '채택'}`}
                    aria-pressed={draft.acceptedCandidateId === candidate.id}
                    disabled={
                      !candidate.note.trim() ||
                      !draft.references.length ||
                      (kind === 'style' && !candidate.sourceReferenceId)
                    }
                    onClick={() =>
                      change((d) => {
                        if (d.acceptedCandidateId === candidate.id) {
                          delete d.acceptedCandidateId;
                          return;
                        }
                        d.candidates![index].definitionKey = guideDefinitionKey(d);
                        d.acceptedCandidateId = candidate.id;
                      })
                    }
                  >
                    {draft.acceptedCandidateId === candidate.id && (
                      <Check size={16} aria-hidden="true" />
                    )}
                    {kind === 'style' && !candidate.sourceReferenceId
                      ? '시험 이미지는 채택할 수 없음'
                      : draft.acceptedCandidateId === candidate.id
                        ? '채택 취소'
                        : '이 결과 채택'}
                  </button>
                </div>
              ))}
              {draft.acceptedCandidateId && (
                <p className="guide-flow-ok">
                  채택한 이미지를 저장하면 나중에 기준으로 다시 열 수 있습니다.
                </p>
              )}
              {!!draft.candidates?.length && !draft.acceptedCandidateId && (
                <p className="guide-flow-note">
                  아직 채택한 결과가 없습니다. 후보와 비교 메모는 그대로 저장할 수 있습니다.
                </p>
              )}
            </section>
          )}
          <StepActions
            onBack={step > 0 ? () => setStep(step - 1) : undefined}
            next={
              step < config.steps.length - 1
                ? {
                    label: `다음: ${config.steps[step + 1].title}`,
                    disabled:
                      step === 0 &&
                      (!draft.references.length || draft.references.some((r) => !r.region.trim())),
                    onClick: () => setStep(step + 1),
                  }
                : undefined
            }
          />
        </div>
      </CustomScrollArea>
      {cropReference !== null && draft.references[cropReference] && (
        <ImageRegionPicker
          src={`/api/images/${draft.references[cropReference].fileId}`}
          busy={busy}
          error={error}
          onClose={() => {
            if (!busy) setCropReference(null);
          }}
          onUse={(area) =>
            void run(async () => {
              const reference = draft.references[cropReference];
              const result = await request<{ fileId: string }>('/guide-crop', {
                method: 'POST',
                body: JSON.stringify({ fileId: reference.fileId, area }),
              });
              const id = crypto.randomUUID();
              change((d) => {
                d.candidates = [
                  ...(d.candidates ?? []),
                  {
                    id,
                    fileId: result.fileId,
                    note: '',
                    sourceReferenceId: reference.id,
                    crop: area,
                    definitionKey: guideDefinitionKey(d),
                  },
                ];
              });
              setComparedReference(cropReference);
              setComparedCandidate(id);
              setCropReference(null);
              setStep(3);
            })
          }
        />
      )}
      {axisCandidate && draft.candidates?.some((candidate) => candidate.id === axisCandidate) && (
        <PropAxisEditor
          candidateFileId={
            draft.candidates.find((candidate) => candidate.id === axisCandidate)!.fileId
          }
          otherCandidates={(draft.candidates ?? [])
            .map((candidate, index) => ({
              fileId: candidate.fileId,
              label: `결과 ${index + 1}${candidate.note.trim() ? ` · ${candidate.note.trim().slice(0, 32)}` : ''}`,
            }))
            .filter(
              (candidate) =>
                candidate.fileId !==
                draft.candidates?.find((entry) => entry.id === axisCandidate)?.fileId,
            )}
          busy={busy}
          onClose={() => {
            if (!busy) setAxisCandidate(null);
          }}
          onUse={(file) =>
            void run(async () => {
              const uploaded = await api.upload(file);
              const id = crypto.randomUUID();
              change((d) => {
                d.candidates = [
                  ...(d.candidates ?? []),
                  {
                    id,
                    fileId: uploaded.fileId,
                    note: '소품 축을 수동으로 보정한 결과. 원본 자세와 손 접촉을 비교해 확인하세요.',
                    definitionKey: guideDefinitionKey(d),
                  },
                ];
              });
              setComparedCandidate(id);
              setAxisCandidate(null);
              setMessage('보정 이미지를 새 결과로 등록했습니다. 비교한 뒤 저장하세요.');
            })
          }
        />
      )}
      {bodyCandidate && draft.candidates?.some((candidate) => candidate.id === bodyCandidate) && (
        <PoseBodyCorrectionDialog
          candidateFileId={
            draft.candidates.find((candidate) => candidate.id === bodyCandidate)!.fileId
          }
          onClose={() => setBodyCandidate(null)}
        />
      )}
      {removePropCandidate &&
        draft.candidates?.some((candidate) => candidate.id === removePropCandidate) && (
          <PosePropRemovalDialog
            candidateFileId={
              draft.candidates.find((candidate) => candidate.id === removePropCandidate)!.fileId
            }
            onClose={() => setRemovePropCandidate(null)}
          />
        )}
      {opening && (
        <WorkPicker
          base="/guides"
          adoption="guide"
          busy={busy}
          filter={(work) => work.kind === kind}
          onOpen={open}
          onClose={() => setOpening(false)}
        />
      )}
    </div>
  );
}
