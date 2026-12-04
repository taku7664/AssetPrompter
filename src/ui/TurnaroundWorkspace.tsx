import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SHORT_VIEW_LABELS } from '../core/character-production.ts';
import type { ViewCropArea } from '../core/character-view-crops.ts';
import { newTurnaround, TURNAROUND_POSES, type Turnaround } from '../core/turnaround.ts';
import { api, request } from './api.ts';
import { CopyIconButton } from './shared/CopyIconButton.tsx';
import { CustomScrollArea } from './shared/CustomScrollArea.tsx';
import { FlowSidebar } from './shared/FlowSidebar.tsx';
import { ImageDropzone } from './shared/ImageDropzone.tsx';
import { ImageRegionPicker } from './shared/ImageRegionPicker.tsx';
import { StepActions } from './shared/StepActions.tsx';
import { StepHeading } from './shared/StepHeading.tsx';
import { WorkPicker } from './shared/WorkPicker.tsx';
import { WorkspaceHeader } from './shared/WorkspaceHeader.tsx';
import { WorkspaceToolbar, saveState } from './shared/WorkspaceToolbar.tsx';
import { usePreview } from './usePreview.ts';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { PlacementSelect } from './shared/PlacementSelect.tsx';
import './guide-flow.css';
import './turnaround.css';

type Saved = { draft: Turnaround; revision: number; latestRevision?: number };
type Preview = { ok: boolean; errors: string[]; prompt: string; characters: number; bytes: number };
type View = Turnaround['views'][number];

function CropPreview({ piece, label }: { piece: Turnaround['crops'][number]; label: string }) {
  const [size, setSize] = useState('');
  const url = `/api/images/${piece.fileId}`;
  return (
    <>
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={`${label} 조각`}
          onLoad={({ currentTarget }) =>
            setSize(`${currentTarget.naturalWidth} × ${currentTarget.naturalHeight}px`)
          }
        />
      </a>
      {size && <small>저장 파일 {size}</small>}
      <small>원본 영역 {piece.area.width} × {piece.area.height}px</small>
    </>
  );
}

const steps = [
  {
    title: '원본 등록',
    detail: '캐릭터 이미지 필수',
    heading: '4면도로 만들 원본을 등록하세요',
    description:
      '입은 옷과 장비 그대로 네 시점을 만듭니다. 체형 기준은 캐릭터 작업실에서 만드세요.',
  },
  {
    title: '조건 정하기',
    detail: '자세, 시점 순서',
    heading: '자세와 시점 순서를 정하세요',
    description: '정면·좌측면·후면·우측면을 한 장에 나란히 만듭니다.',
  },
  {
    title: '요청문 복사',
    detail: '원본 첨부, 요청문',
    heading: '원본과 요청문을 이미지 도구에 넣으세요',
    description: '아래 순서대로 원본을 첨부하고 요청문을 복사해 생성하세요.',
  },
  {
    title: '결과 자르기',
    detail: '결과 등록, 시점별 파일',
    heading: '받은 결과를 시점별로 자르세요',
    description: '3D 도구에 따로 넣을 수 있게 네 시점을 각각 파일로 저장합니다.',
  },
] as const;

/** 원본 복장 그대로 4면도를 만들고 시점별로 자르는 작업실입니다. 검수·채택은 다루지 않습니다. */
export function TurnaroundWorkspace() {
  const [draft, setDraft] = useState(newTurnaround);
  const [revision, setRevision] = useState(0);
  const [latest, setLatest] = useState(0);
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const [past, setPast] = useState<Turnaround[]>([]);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [source, setSource] = useState('');
  const [picking, setPicking] = useState<View | null>(null);
  const dirty = savedText !== JSON.stringify(draft);
  const historical = revision > 0 && revision < latest;
  const { preview, current } = usePreview<Preview>({
    path: '/turnaround-preview',
    key: JSON.stringify(draft),
    body: () => ({ draft }),
    fallback: (text) => ({ ok: false, errors: [text], prompt: '', characters: 0, bytes: 0 }),
  });
  const activeSource = draft.results.some((r) => r.fileId === source)
    ? source
    : (draft.results.at(-1)?.fileId ?? '');

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // 업로드·자르기처럼 기다린 뒤 이어지는 변경도 최신 초안 위에 쌓이도록 참조로 들고 있습니다.
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  const change = (edit: (next: Turnaround) => void) => {
    const before = latestDraft.current;
    const next = structuredClone(before);
    edit(next);
    latestDraft.current = next;
    setPast((p) => [...p.slice(-49), before]);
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
    setSource('');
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
            ...(revision ? { basedOn: { turnaroundId: draft.id, revision } } : {}),
          }
        : draft;
      const value = await request<Saved>('/turnarounds', {
        method: 'POST',
        body: JSON.stringify({ draft: payload, revision: copy ? 0 : revision }),
      });
      apply(value, false);
      setMessage(copy ? '사본으로 저장했습니다.' : '저장했습니다.');
    });
  const open = (id: string, version?: number) => {
    if (dirty && !confirm('저장하지 않은 변경을 버리고 작업을 열까요?')) return;
    void run(async () => {
      apply(
        await request<Saved>(
          `/turnarounds/${encodeURIComponent(id)}${version ? `?revision=${version}` : ''}`,
        ),
      );
      setOpening(false);
      setMessage('저장한 작업을 열었습니다.');
    });
  };
  useSaveShortcut(() => save(false), !busy && dirty && !historical);

  const addReferences = (files: File[]) =>
    void run(async () => {
      const uploaded = await Promise.all(files.map((file) => api.upload(file)));
      change((d) => {
        for (const file of uploaded)
          d.references.push({ id: crypto.randomUUID(), fileId: file.fileId, note: '' });
      });
    });
  const addResults = (files: File[]) =>
    void run(async () => {
      const uploaded = await Promise.all(files.map((file) => api.upload(file)));
      change((d) => {
        for (const file of uploaded)
          d.results.push({ id: crypto.randomUUID(), fileId: file.fileId });
      });
      setSource(uploaded.at(-1)!.fileId);
    });
  const crop = async (parts: { view: View; area: ViewCropArea }[]) => {
    const made: Turnaround['crops'] = [];
    for (const part of parts) {
      const result = await request<{ fileId: string }>('/guide-crop', {
        method: 'POST',
        body: JSON.stringify({ fileId: activeSource, area: part.area }),
      });
      made.push({ ...part, sourceFileId: activeSource, fileId: result.fileId });
    }
    change((d) => {
      d.crops = [...d.crops.filter((c) => !made.some((m) => m.view === c.view)), ...made];
    });
    setMessage('잘라 낸 조각을 넣었습니다. 저장해야 보관됩니다.');
  };

  return (
    <div className="guide-flow-app workspace-shell">
      <FlowSidebar
        title="기본 4면도"
        description="원본 복장 그대로 네 시점을 만들고 시점별로 자르세요."
        steps={steps}
        active={step}
        onSelect={setStep}
      />
      <WorkspaceHeader path="/turnaround" title="기본 4면도" />
      <WorkspaceToolbar
        label="기본 4면도 작업 관리"
        nameLabel="작업 이름"
        name={draft.name}
        onName={(value) =>
          change((d) => {
            d.name = value;
          })
        }
        busy={busy}
        onNew={() => {
          if (dirty && !confirm('저장하지 않은 변경을 버리고 새 작업을 만들까요?')) return;
          apply({ draft: newTurnaround(), revision: 0 });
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
      <CustomScrollArea className="guide-flow-scroll" label="기본 4면도 내용" resetKey={step}>
        <div className="guide-flow-content">
          <StepHeading heading={steps[step].heading} description={steps[step].description} />
          {error && (
            <p className="guide-flow-error" role="alert">
              {error}
            </p>
          )}
          {historical && (
            <p className="guide-flow-note">과거 버전입니다. 수정한 내용은 사본으로 저장하세요.</p>
          )}
          {step === 0 && (
            <section className="guide-flow-panel" aria-label="캐릭터 원본">
              <div className="flow-card-head">
                <h3>캐릭터 원본</h3>
                {draft.references.length > 0 && (
                  <ImageDropzone
                    compact
                    title=""
                    buttonLabel="추가"
                    inputLabel="원본 이미지 파일 선택"
                    disabled={busy}
                    onFiles={addReferences}
                  />
                )}
              </div>
              <p>
                전신이 보이는 이미지를 넣으세요. 보이지 않는 뒷면과 옆면은 생성 도구가 정면 구조에
                이어지게 채웁니다. 그 부분은 원본에서 확인한 모습이 아닙니다.
              </p>
              {draft.references.length ? (
                <div className="guide-source-grid">
                  {draft.references.map((reference, index) => (
                    <div className="guide-source-card" key={reference.id}>
                      <a href={`/api/images/${reference.fileId}`} target="_blank" rel="noreferrer">
                        <img src={`/api/images/${reference.fileId}`} alt={`원본 ${index + 1}`} />
                      </a>
                      <label>
                        이 이미지의 역할 <span className="guide-optional">선택</span>
                        <input
                          value={reference.note}
                          placeholder="예: 정면 전신. 뒷모습 참고 자료"
                          onChange={(e) =>
                            change((d) => {
                              d.references[index].note = e.target.value;
                            })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="guide-source-remove"
                        aria-label={`원본 ${index + 1} 제외`}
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
                  title="캐릭터 원본 이미지를 넣으세요"
                  buttonLabel="이미지 선택"
                  inputLabel="원본 이미지 파일 선택"
                  disabled={busy}
                  onFiles={addReferences}
                />
              )}
            </section>
          )}
          {step === 1 && (
            <section className="guide-flow-panel" aria-label="자세와 시점 순서">
              <h3>자세와 시점 순서</h3>
              <label>
                자세
                <select
                  value={draft.pose}
                  onChange={(e) =>
                    change((d) => {
                      d.pose = e.target.value as Turnaround['pose'];
                    })
                  }
                >
                  {Object.entries(TURNAROUND_POSES).map(([key, pose]) => (
                    <option key={key} value={key}>
                      {pose.label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="muted">
                자세를 바꾸면 갑옷이나 옷의 모양이 원본과 달라질 수 있습니다. 원본 자세 그대로가
                정면을 가장 원본에 가깝게 유지합니다.
              </p>
              <div className="turnaround-views" role="group" aria-label="시점 순서">
                {draft.views.map((view, index) => (
                  <div key={view} className="turnaround-view">
                    <strong>
                      {index + 1} · {SHORT_VIEW_LABELS[view]}
                    </strong>
                    <span>
                      <button
                        type="button"
                        aria-label={`${SHORT_VIEW_LABELS[view]} 왼쪽으로`}
                        disabled={index === 0}
                        onClick={() =>
                          change((d) => {
                            [d.views[index - 1], d.views[index]] = [
                              d.views[index],
                              d.views[index - 1],
                            ];
                          })
                        }
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={`${SHORT_VIEW_LABELS[view]} 오른쪽으로`}
                        disabled={index === draft.views.length - 1}
                        onClick={() =>
                          change((d) => {
                            [d.views[index + 1], d.views[index]] = [
                              d.views[index],
                              d.views[index + 1],
                            ];
                          })
                        }
                      >
                        <ChevronRight size={16} />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
              <p className="muted">
                좌측면은 인물의 왼쪽면이 보이는 시점(코끝이 화면 왼쪽), 우측면은 오른쪽면이 보이는
                시점(코끝이 화면 오른쪽)입니다. 번호 순서대로 한 장에 배치합니다.
              </p>
              <div className="turnaround-placements">
                <strong>
                  한쪽에만 있는 것 <span className="guide-optional">선택</span>
                </strong>
                <p className="muted">
                  귀걸이·눈밑점·한쪽 장갑·칼집처럼 한쪽에만 있는 것만 적으세요. 좌우는 인물 자신의
                  몸 기준이고, 시점마다 화면 어느 쪽에 놓이는지는 요청문에 자동으로 풀어 적습니다.
                </p>
                {(draft.placements ?? []).map((item, index) => (
                  <div className="turnaround-placement" key={item.id}>
                    <label>
                      이름
                      <input
                        value={item.name}
                        placeholder="예: 귀걸이"
                        onChange={(e) =>
                          change((d) => {
                            d.placements![index].name = e.target.value;
                          })
                        }
                      />
                    </label>
                    <PlacementSelect
                      label="인물 기준 위치"
                      allowUnset={false}
                      value={item.placement}
                      onChange={(placement) =>
                        change((d) => {
                          if (placement) d.placements![index].placement = placement;
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        change((d) => {
                          d.placements!.splice(index, 1);
                          if (!d.placements!.length) delete d.placements;
                        })
                      }
                    >
                      이 항목 삭제
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    change((d) => {
                      (d.placements ??= []).push({
                        id: crypto.randomUUID(),
                        name: '',
                        placement: { side: 'right', opposite: 'absent' },
                      });
                    })
                  }
                >
                  위치 항목 추가
                </button>
              </div>
              <label>
                추가 지시 <span className="guide-optional">선택</span>
                <textarea
                  rows={3}
                  value={draft.note}
                  placeholder="예: 등에는 정면 어깨 갑옷과 같은 비늘 무늬가 이어짐"
                  onChange={(e) =>
                    change((d) => {
                      d.note = e.target.value;
                    })
                  }
                />
              </label>
            </section>
          )}
          {step === 2 && (
            <section className="guide-flow-panel" aria-label="이미지 제작 요청">
              <h3>이미지 제작 요청</h3>
              <p>아래 원본을 번호 순서대로 외부 이미지 도구에 첨부하고 요청문을 복사하세요.</p>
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
                      alt={`첨부할 원본 이미지 ${index + 1}`}
                    />
                    <span>이미지 {index + 1}</span>
                  </a>
                ))}
              </div>
              {!current || !preview ? (
                <p className="guide-flow-pending" role="status">
                  요청문을 확인하고 있습니다.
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
                  요청문을 확인했습니다. 외부 도구에서 이미지를 만든 뒤 다음 단계에 등록하세요.
                </p>
              )}
              <div className="guide-prompt-box">
                <CopyIconButton
                  text={preview?.prompt ?? ''}
                  disabled={busy || !current || !preview?.ok}
                  label="요청문 복사"
                />
                <pre aria-label="4면도 요청문" aria-busy={!current || !preview}>
                  {preview?.prompt ?? ''}
                </pre>
              </div>
              <div className="guide-prompt-tools">
                <span aria-live="polite">
                  {current && preview
                    ? `${preview.characters}자 · ${preview.bytes}바이트`
                    : '입력 확인 중…'}
                </span>
              </div>
            </section>
          )}
          {step === 3 && (
            <section className="guide-flow-panel" aria-label="결과와 시점별 조각">
              <div className="flow-card-head">
                <h3>결과와 시점별 조각</h3>
                {draft.results.length > 0 && (
                  <ImageDropzone
                    compact
                    title=""
                    buttonLabel="결과 추가"
                    inputLabel="결과 이미지 파일 선택"
                    disabled={busy}
                    onFiles={addResults}
                  />
                )}
              </div>
              <p>
                결과 이미지의 픽셀을 그대로 자릅니다. 다시 그리거나 보정하지 않습니다. 뒷면과 옆면은
                생성 도구가 채운 모습이므로 공식 설정으로 쓰기 전에 직접 확인하세요.
              </p>
              {!draft.results.length ? (
                <ImageDropzone
                  title="받은 4면도 결과를 넣으세요"
                  buttonLabel="이미지 선택"
                  inputLabel="결과 이미지 파일 선택"
                  disabled={busy}
                  onFiles={addResults}
                />
              ) : (
                <>
                  {draft.results.length > 1 && (
                    <label>
                      자를 결과 이미지
                      <select value={activeSource} onChange={(e) => setSource(e.target.value)}>
                        {draft.results.map((result, index) => (
                          <option key={result.id} value={result.fileId}>
                            결과 {index + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <a
                    className="turnaround-result"
                    href={`/api/images/${activeSource}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img src={`/api/images/${activeSource}`} alt="자를 4면도 결과" />
                  </a>
                  <div className="guide-prompt-tools">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const { crops } = await request<{ crops: Turnaround['crops'] }>(
                            '/view-split',
                            {
                              method: 'POST',
                              body: JSON.stringify({ fileId: activeSource, views: draft.views }),
                            },
                          );
                          change((d) => {
                            d.crops = crops;
                          });
                          setMessage('잘라 낸 조각을 넣었습니다. 저장해야 보관됩니다.');
                        })
                      }
                    >
                      인물별로 같은 크기로 자르기
                    </button>
                  </div>
                  <p className="muted">
                    인물 사이의 빈 구간을 찾아 자르고, 네 조각을 같은 크기의 정사각형으로 맞춥니다.
                    모자란 부분은 배경색 여백으로 채웁니다. 인물끼리 붙어 있으면 아래에서 영역을
                    직접 고르세요.
                  </p>
                  <ul className="turnaround-crops">
                    {draft.views.map((view) => {
                      const piece = draft.crops.find((c) => c.view === view);
                      return (
                        <li key={view}>
                          <strong>{SHORT_VIEW_LABELS[view]}</strong>
                          {piece ? (
                            <CropPreview key={piece.fileId} piece={piece} label={SHORT_VIEW_LABELS[view]} />
                          ) : (
                            <span className="turnaround-empty">아직 자르지 않음</span>
                          )}
                          {piece && piece.sourceFileId !== activeSource && <small>다른 결과에서 자름</small>}
                          <button type="button" disabled={busy} onClick={() => setPicking(view)}>
                            {piece ? '영역 다시 고르기' : '영역 직접 고르기'}
                          </button>
                          {piece && (
                            <a
                              href={`/api/images/${piece.fileId}`}
                              download={`${draft.name}-${SHORT_VIEW_LABELS[view]}.png`}
                            >
                              파일 저장
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          )}
          <StepActions
            onBack={step > 0 ? () => setStep(step - 1) : undefined}
            next={
              step < steps.length - 1
                ? {
                    label: `다음: ${steps[step + 1].title}`,
                    disabled: step === 0 && !draft.references.length,
                    onClick: () => setStep(step + 1),
                  }
                : undefined
            }
          />
        </div>
      </CustomScrollArea>
      {picking && activeSource && (
        <ImageRegionPicker
          src={`/api/images/${activeSource}`}
          busy={busy}
          error={error}
          title={`${SHORT_VIEW_LABELS[picking]} 영역 선택`}
          useLabel="선택 영역으로 자르기"
          onClose={() => setPicking(null)}
          onUse={(area) => {
            const view = picking;
            void run(async () => {
              await crop([{ view, area }]);
              setPicking(null);
            });
          }}
        />
      )}
      {opening && (
        <WorkPicker
          base="/turnarounds"
          busy={busy}
          onOpen={open}
          onClose={() => setOpening(false)}
        />
      )}
    </div>
  );
}
