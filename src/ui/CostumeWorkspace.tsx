import { WorkspaceHeader } from './shared/WorkspaceHeader.tsx';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import { StepHeading } from './shared/StepHeading.tsx';
import { StepActions } from './shared/StepActions.tsx';
import { ImageAddIcon, ImageDropzone } from './shared/ImageDropzone.tsx';
import { WorkspaceToolbar, saveState } from './shared/WorkspaceToolbar.tsx';
import { WorkPicker } from './shared/WorkPicker.tsx';
import { usePreview } from './usePreview.ts';
import {
  type Costume,
  compileCostume,
  costumeSheetCapacity,
  costumeSheetPosition,
  costumeBackUnavailable,
  costumeOmitLayout,
  syncCostumePanels,
} from '../core/costume.ts';
import { api, request } from './api.ts';
import './costume-workspace.css';
import './costume-flow.css';
import { CostumeRuns } from './CostumeRuns.tsx';
import { CostumeExclusions } from './CostumeExclusions.tsx';
import { CostumeBodyUse } from './CostumeBodyUse.tsx';
import { CostumeFlow, costumeSteps } from './CostumeFlow.tsx';
import { CostumeExtraction } from './CostumeExtraction.tsx';
import { CustomScrollArea } from './shared/CustomScrollArea.tsx';
import { PlacementSelect } from './shared/PlacementSelect.tsx';
import type { Placement } from '../core/placement.ts';
import type { CostumeRun } from '../core/costume-runs.ts';
import './character-flow.css';

type Saved = { revision: number; latestRevision?: number; draft: Costume };
type Preview = ReturnType<typeof compileCostume>;
const positions = ['위 왼쪽', '위 가운데', '위 오른쪽', '아래 왼쪽', '아래 가운데', '아래 오른쪽'];
const kinds = {
  count: '수량',
  side: '해부학적 좌우',
  layer: '레이어',
  attachment: '숨은 결합',
  use: '소품 사용 관계',
  body_use: '신체 부위와 소품 관계',
  color: '색',
  material: '재질',
  design: '구조·디자인 유지',
};
function fresh(): Costume {
  return {
    schemaVersion: 2,
    sheetCapacity: 6,
    emptyBack: 'omit',
    id: crypto.randomUUID(),
    name: '새 의상',
    references: [],
    components: [],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: [],
  };
}

const sideNames = {
  left: '왼쪽',
  right: '오른쪽',
  bilateral: '양쪽',
  center: '중앙',
  none: '좌우 없음',
  unknown: '미확정',
};
/** 구성품의 좌우 조건을 위치 선택 칸의 값으로 읽습니다. 이 칸으로 못 나타내는 값은 이름만 보여 줍니다. */
function componentPlacement(
  draft: Costume,
  componentId: string,
): { value: Placement | undefined; custom?: string } {
  const found = draft.constraints.find(
    (c) => c.targetId === componentId && c.value.kind === 'side',
  );
  if (!found || found.value.kind !== 'side') return { value: undefined };
  const { side, opposite } = found.value;
  if (side === 'center') return { value: { side } };
  if ((side === 'left' || side === 'right') && opposite) return { value: { side, opposite } };
  return { value: undefined, custom: `보완 조건에서 지정함: ${sideNames[side]}` };
}
/** 위치를 고르면 좌우 조건 하나를 만들거나 고치고, 양쪽(기본)으로 되돌리면 그 조건을 지웁니다. */
function setComponentPlacement(draft: Costume, componentId: string, placement?: Placement) {
  const index = draft.constraints.findIndex(
    (c) => c.targetId === componentId && c.value.kind === 'side',
  );
  if (!placement) {
    if (index >= 0) draft.constraints.splice(index, 1);
    return;
  }
  if (placement.side === 'bilateral') return;
  const value = {
    kind: 'side' as const,
    side: placement.side,
    ...(placement.opposite ? { opposite: placement.opposite } : {}),
  };
  if (index >= 0) draft.constraints[index].value = value;
  else
    draft.constraints.push({
      id: crypto.randomUUID(),
      targetId: componentId,
      value,
      source: 'specified',
      evidence: [],
      accepted: false,
      included: true,
      required: false,
    });
}

/** 의상 원본·구성품·조건·여섯 패널을 편집하고 서버가 검증한 입력만 내보냅니다. */
export function CostumeWorkspace() {
  const [flowStep, setFlowStep] = useState(0);
  const [conditionTab, setConditionTab] = useState<'conditions' | 'unknowns' | 'exclusions'>(
    'conditions',
  );
  const [resultFiles, setResultFiles] = useState<File[]>([]);
  const [addingResult, setAddingResult] = useState(false);
  const [sentAsShown, setSentAsShown] = useState(false);
  const [imageService, setImageService] = useState('');
  const [latestRun, setLatestRun] = useState<CostumeRun | null>(null);
  const [draft, setDraft] = useState(fresh);
  const [revision, setRevision] = useState(0);
  const [latestRevision, setLatestRevision] = useState(0);
  const historical = revision > 0 && revision < latestRevision;
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const [past, setPast] = useState<Costume[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showRuns, setShowRuns] = useState(false);
  const [opening, setOpening] = useState(false);
  const [works, setWorks] = useState<{ id: string; name: string; revision: number }[]>([]);
  const [error, setError] = useState('');
  const dirty = JSON.stringify(draft) !== savedText;
  const { preview, current: currentPreview } = usePreview<Preview>({
    path: '/costume-preview',
    key: JSON.stringify(draft),
    body: () => ({ draft }),
    fallback: (text) =>
      ({
        ok: false,
        errors: [text],
        prompt: '',
        sheetPrompts: [],
        images: [],
        excluded: [],
        conditions: [],
        characters: 0,
        bytes: 0,
      }) as unknown as Preview,
  });
  const change = (edit: (next: Costume) => void) => {
    const next = structuredClone(draft);
    edit(next);
    syncCostumePanels(next);
    setPast((old) => [...old.slice(-49), draft]);
    setDraft(next);
  };
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const refresh = async () => setWorks(await request('/costumes'));
  useEffect(() => {
    void refresh().catch((e) => setError((e as Error).message));
  }, []);
  useEffect(() => {
    if (!revision) return;
    let cancelled = false;
    void request<{ revision: number }[]>(`/costumes/${encodeURIComponent(draft.id)}/versions`)
      .then((items) => {
        if (!cancelled) setLatestRevision(items[0]?.revision ?? revision);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [draft.id, revision]);
  useEffect(() => {
    if (flowStep !== 5 || !revision) return;
    let active = true;
    request<CostumeRun[]>(`/costumes/${encodeURIComponent(draft.id)}/runs`)
      .then((runs) => {
        if (active)
          setLatestRun(
            runs.find((item) => item.revision === revision && item.outcome?.status === 'images') ??
              null,
          );
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [flowStep, showRuns, draft.id, revision]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const apply = (saved: Saved) => {
    setDraft(saved.draft);
    setRevision(saved.revision);
    setLatestRevision(saved.latestRevision ?? saved.revision);
    setSavedText(JSON.stringify(saved.draft));
    setPast([]);
  };
  const open = (id: string, version?: number) => {
    if (dirty && !confirm('저장하지 않은 변경을 버리고 다른 의상을 열까요?')) return;
    setOpening(false);
    void run(async () => {
      apply(
        await request<Saved>(
          `/costumes/${encodeURIComponent(id)}${version ? `?revision=${version}` : ''}`,
        ),
      );
      setMessage(version ? `버전 ${version}을 열었습니다.` : '저장한 의상을 열었습니다.');
    });
  };
  const save = (copy = false) =>
    run(async () => {
      if (historical && !copy) throw new Error('과거 버전은 사본으로 저장하세요.');
      const payload = copy
        ? {
            ...draft,
            id: crypto.randomUUID(),
            name: `${draft.name} · 사본`,
            ...(revision ? { basedOn: { costumeId: draft.id, revision } } : {}),
          }
        : draft;
      const saved = await request<Saved>('/costumes', {
        method: 'POST',
        body: JSON.stringify({ draft: payload, revision: copy ? 0 : revision }),
      });
      apply(saved);
      await refresh();
      setMessage(copy ? '사본으로 저장했습니다.' : '');
    });
  const copyCostumePrompt = (value: string, label: string) =>
    void navigator.clipboard
      .writeText(value)
      .then(() => setMessage(`${label}을 복사했습니다. 원본 이미지도 함께 첨부하세요.`))
      .catch(() => setError('복사하지 못했습니다. 요청문을 직접 선택해 복사하세요.'));
  const componentOptions = draft.components.map((c) => (
    <option key={c.id} value={c.id}>
      {c.name}
    </option>
  ));
  const saveQuickResult = () =>
    run(async () => {
      const expected =
        draft.schemaVersion === 2
          ? Math.ceil(draft.components.length / costumeSheetCapacity(draft))
          : 1;
      if (
        !revision ||
        dirty ||
        !currentPreview ||
        !preview?.ok ||
        resultFiles.length !== expected ||
        !sentAsShown
      )
        throw new Error('작업을 저장하고 5단계의 요청문·원본을 그대로 사용했는지 확인하세요.');
      const uploaded = await Promise.all(resultFiles.map((file) => api.upload(file)));
      const prepared = await request<CostumeRun>(`/costumes/${encodeURIComponent(draft.id)}/runs`, {
        method: 'POST',
        body: JSON.stringify({ revision }),
      });
      await request(`/costume-runs/${prepared.id}/submission`, {
        method: 'POST',
        body: JSON.stringify({
          prompt:
            draft.schemaVersion === 2
              ? (preview.sheetPrompts ?? []).join('\n\n[다음 시트]\n\n')
              : prepared.prompt,
          fileIds: prepared.images.map((image) => image.fileId),
          service: imageService.trim() || '미기록',
          model: '',
          note:
            draft.schemaVersion === 2
              ? '화면의 시트별 요청문을 각각 원본과 함께 사용; 결과 파일은 시트 순서'
              : '화면에 표시된 요청문과 원본을 그대로 사용',
        }),
      });
      const saved = await request<CostumeRun>(`/costume-runs/${prepared.id}/outcome`, {
        method: 'POST',
        body: JSON.stringify({
          status: 'images',
          fileIds: uploaded.map((item) => item.fileId),
          note: '',
        }),
      });
      setLatestRun(saved);
      setResultFiles([]);
      setAddingResult(false);
      setSentAsShown(false);
      setMessage('결과 이미지를 저장했습니다.');
    });
  useSaveShortcut(() => void save(false), !busy && dirty && !historical);
  const addReferences = (files: File[]) =>
    void run(async () => {
      for (const file of files) {
        const image = await api.upload(file);
        change((d) => {
          d.references.push({ id: crypto.randomUUID(), fileId: image.fileId, useFor: '의상 전체' });
        });
      }
    });
  return (
    <div className="costume-app costume-flow-app workspace-shell">
      <CostumeFlow active={flowStep} onSelect={setFlowStep} />
      <WorkspaceHeader path="/costume" title="의상" />
      <WorkspaceToolbar
        label="의상 작업 관리"
        nameLabel="의상 이름"
        name={draft.name}
        onName={(value) =>
          change((d) => {
            d.name = value;
          })
        }
        busy={busy}
        onNew={() => {
          if (dirty && !confirm('저장하지 않은 변경을 버리고 새 작업을 만들까요?')) return;
          const next = fresh();
          setDraft(next);
          setRevision(0);
          setLatestRevision(0);
          setSavedText(JSON.stringify(next));
          setPast([]);
          setMessage('');
        }}
        onOpen={() => setOpening(true)}
        onSave={() => void save()}
        canSave={dirty && !historical}
        onSaveCopy={() => void save(true)}
        undo={{
          disabled: !past.length,
          onClick: () => {
            setDraft(past.at(-1)!);
            setPast(past.slice(0, -1));
          },
        }}
        status={saveState({ busy, dirty, revision }, message)}
      />
      {historical && (
        <p role="status" className="costume-history">
          과거 버전 {revision}을 열었습니다. 최신 버전은 {latestRevision}입니다. 수정한 내용은
          사본으로 저장하세요. 제출 기록은 선택한 버전을 기준으로 엽니다.
        </p>
      )}
      {error && (
        <p role="alert" className="costume-error">
          {error}
        </p>
      )}
      <CustomScrollArea className="costume-flow-scroll" resetKey={flowStep} label="의상 작업 내용">
        <StepHeading
          heading={costumeSteps[flowStep].heading}
          description={costumeSteps[flowStep].description}
        />
        <fieldset disabled={busy} className="costume-body">
          <legend className="sr-only">의상 설정</legend>
          <main>
            <section className="costume-card costume-reference-stage" hidden={flowStep !== 0}>
              <div className="flow-card-head">
                <h2>기준 이미지</h2>
                {draft.references.length > 0 && (
                  <ImageDropzone
                    compact
                    title=""
                    buttonLabel="추가"
                    inputLabel="의상 원본 이미지"
                    disabled={busy}
                    onFiles={addReferences}
                  />
                )}
              </div>
              {!draft.references.length && (
                <ImageDropzone
                  title="의상 원본 이미지를 넣으세요"
                  buttonLabel="이미지 선택"
                  inputLabel="의상 원본 이미지"
                  disabled={busy}
                  onFiles={addReferences}
                />
              )}
              <div className="costume-references">
                {draft.references.map((r, index) => (
                  <article key={r.id}>
                    <div className="costume-reference-bar">
                      <strong>참조 {index + 1}</strong>
                      <div>
                        <button
                          type="button"
                          aria-label={`참조 ${index + 1} 위로 이동`}
                          title="위로 이동"
                          disabled={!index}
                          onClick={() =>
                            change((d) => {
                              [d.references[index - 1], d.references[index]] = [
                                d.references[index],
                                d.references[index - 1],
                              ];
                            })
                          }
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          type="button"
                          aria-label={`참조 ${index + 1} 아래로 이동`}
                          title="아래로 이동"
                          disabled={index === draft.references.length - 1}
                          onClick={() =>
                            change((d) => {
                              [d.references[index + 1], d.references[index]] = [
                                d.references[index],
                                d.references[index + 1],
                              ];
                            })
                          }
                        >
                          <ArrowDown size={15} />
                        </button>
                        <button
                          type="button"
                          aria-label={`참조 ${index + 1} 제외`}
                          title="목록에서 제외"
                          onClick={() =>
                            change((d) => {
                              d.references.splice(index, 1);
                            })
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                    <img src={`/api/images/${r.fileId}`} alt={`${index + 1}번째 의상 참조`} />
                    <label>
                      {index + 1}번째 이미지 참고 영역
                      <input
                        value={r.useFor}
                        onChange={(e) =>
                          change((d) => {
                            d.references[index].useFor = e.target.value;
                          })
                        }
                      />
                    </label>
                    <a href={`/api/images/${r.fileId}`} download={`${index + 1}-의상-참조`}>
                      원본 내려받기
                    </a>
                  </article>
                ))}
              </div>
              <p className="costume-hint">
                이름과 실제 참고 영역을 지정하세요. 얼굴·체형·헤어는 의상 조건에 포함하지 않습니다.
              </p>
            </section>
            <section className="costume-card costume-components-stage" hidden={flowStep !== 1}>
              <h2>이번 세트의 구성품</h2>
              <p className="costume-hint">
                함께 사용할 의상·장비·소품을 하나씩 적으세요. 다른 디자인의 변형은 별도 의상으로
                저장합니다. 귀걸이·한쪽 장갑·칼집처럼 한쪽에만 있는 것만 위치를 고르세요. 좌우는
                인물 자신의 몸 기준입니다.
              </p>
              <CostumeExtraction
                key={draft.id}
                draft={draft}
                onApply={(next, text) => {
                  change((d) => {
                    Object.assign(d, next);
                  });
                  setMessage(text);
                }}
              />
              {draft.components.map((c, i) => (
                <div className="costume-row" key={c.id}>
                  <label>
                    구성품 {i + 1}
                    <input
                      value={c.name}
                      onChange={(e) =>
                        change((d) => {
                          d.components[i].name = e.target.value;
                        })
                      }
                    />
                  </label>
                  <PlacementSelect
                    label={`${c.name} 위치`}
                    showViews={false}
                    {...componentPlacement(draft, c.id)}
                    onChange={(placement) =>
                      change((d) => {
                        setComponentPlacement(d, c.id, placement);
                      })
                    }
                  />
                  <button
                    className="costume-icon-button"
                    aria-label={`${c.name} 구성품 삭제`}
                    title="구성품 삭제"
                    onClick={() =>
                      change((d) => {
                        d.components.splice(i, 1);
                      })
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <button
                className="costume-add-button"
                onClick={() =>
                  change((d) => {
                    d.components.push({ id: crypto.randomUUID(), name: '새 구성품' });
                  })
                }
              >
                구성품 추가
              </button>
            </section>
            {flowStep === 2 && (
              <nav className="costume-condition-tabs" aria-label="보완 조건 분류">
                {(
                  [
                    ['conditions', '보완 조건'],
                    ['unknowns', '미확정 부위'],
                    ['exclusions', '함께 쓰지 않는 변형'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={conditionTab === key}
                    onClick={() => setConditionTab(key)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}
            <section
              className="costume-card"
              hidden={flowStep !== 2 || conditionTab !== 'conditions'}
            >
              <h2>보완 조건</h2>
              <p className="costume-hint">
                수량·좌우·결합처럼 이미지에서 잘못 읽기 쉬운 조건만 적으세요. 삭제한 구성품을
                가리키는 조건은 미리보기에서 알려 줍니다.
              </p>
              {draft.constraints.map((c, i) => (
                <fieldset className="costume-condition" key={c.id}>
                  <legend>조건 {i + 1}</legend>
                  <label>
                    대상 구성품
                    <select
                      value={c.targetId}
                      onChange={(e) =>
                        change((d) => {
                          d.constraints[i].targetId = e.target.value;
                        })
                      }
                    >
                      {componentOptions}
                    </select>
                  </label>
                  <label>
                    조건 종류
                    <select
                      value={c.value.kind}
                      onChange={(e) =>
                        change((d) => {
                          const kind = e.target.value as keyof typeof kinds;
                          d.constraints[i].value =
                            kind === 'count'
                              ? { kind, count: 1 }
                              : kind === 'side'
                                ? { kind, side: 'unknown' }
                                : kind === 'layer'
                                  ? {
                                      kind,
                                      otherId: d.components[0]?.id ?? c.targetId,
                                      relation: 'outside',
                                    }
                                  : kind === 'attachment' || kind === 'use'
                                    ? {
                                        kind,
                                        otherId: d.components[0]?.id ?? c.targetId,
                                        relation: '',
                                      }
                                    : kind === 'body_use'
                                      ? {
                                          kind,
                                          wearer: '',
                                          bodyPart: '',
                                          side: 'unknown',
                                          relation: '',
                                        }
                                      : { kind, value: '' };
                        })
                      }
                    >
                      {Object.entries(kinds).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {c.value.kind === 'count' && (
                    <label>
                      총개수
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={c.value.count}
                        onChange={(e) =>
                          change((d) => {
                            d.constraints[i].value = {
                              kind: 'count',
                              count: Number(e.target.value),
                            };
                          })
                        }
                      />
                    </label>
                  )}
                  {c.value.kind === 'side' && (
                    <label>
                      인물 자신의 좌우
                      <select
                        value={c.value.side}
                        onChange={(e) =>
                          change((d) => {
                            const side = e.target.value as 'left';
                            const previous = d.constraints[i].value;
                            const oneSided = side === 'left' || side === 'right';
                            // 한쪽이 아닌 위치로 바꾸면 반대쪽 설정을 함께 지웁니다.
                            d.constraints[i].value = {
                              kind: 'side',
                              side,
                              ...(oneSided && previous.kind === 'side' && previous.opposite
                                ? { opposite: previous.opposite }
                                : {}),
                            };
                          })
                        }
                      >
                        {Object.entries({
                          unknown: '미확정',
                          left: '왼쪽 (정면에서 화면 오른쪽)',
                          right: '오른쪽 (정면에서 화면 왼쪽)',
                          bilateral: '양쪽',
                          center: '중앙',
                          none: '좌우 없음',
                        }).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {c.value.kind === 'side' &&
                    (c.value.side === 'left' || c.value.side === 'right') && (
                      <label>
                        반대쪽
                        <select
                          value={c.value.opposite ?? ''}
                          onChange={(e) =>
                            change((d) => {
                              const v = d.constraints[i].value;
                              if (v.kind !== 'side') return;
                              const opposite = e.target.value as '' | 'absent' | 'unknown';
                              d.constraints[i].value = {
                                kind: 'side',
                                side: v.side,
                                ...(opposite ? { opposite } : {}),
                              };
                            })
                          }
                        >
                          <option value="">적지 않음 (좌우만 전달)</option>
                          <option value="absent">반대쪽에는 없음</option>
                          <option value="unknown">
                            원본에서 볼 수 없었음 (없다고 단정하지 않음)
                          </option>
                        </select>
                      </label>
                    )}
                  {'otherId' in c.value && (
                    <label>
                      관계 대상
                      <select
                        value={c.value.otherId}
                        onChange={(e) =>
                          change((d) => {
                            const v = d.constraints[i].value;
                            if ('otherId' in v) v.otherId = e.target.value;
                          })
                        }
                      >
                        {componentOptions}
                      </select>
                    </label>
                  )}
                  {c.value.kind === 'layer' && (
                    <label>
                      배치
                      <select
                        value={c.value.relation}
                        onChange={(e) =>
                          change((d) => {
                            const v = d.constraints[i].value;
                            if (v.kind === 'layer') v.relation = e.target.value as 'over';
                          })
                        }
                      >
                        {Object.entries({
                          over: '위',
                          under: '아래',
                          inside: '안',
                          outside: '밖',
                        }).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {(c.value.kind === 'attachment' || c.value.kind === 'use') && (
                    <label>
                      결합·사용 관계
                      <input
                        value={c.value.relation}
                        onChange={(e) =>
                          change((d) => {
                            const v = d.constraints[i].value;
                            if (v.kind === 'attachment' || v.kind === 'use')
                              v.relation = e.target.value;
                          })
                        }
                      />
                    </label>
                  )}
                  {c.value.kind === 'body_use' && (
                    <CostumeBodyUse
                      value={c.value}
                      onChange={(value) =>
                        change((d) => {
                          d.constraints[i].value = value;
                        })
                      }
                    />
                  )}
                  {'value' in c.value && (
                    <label>
                      {c.value.kind === 'design' ? '유지할 구조·디자인' : '값'}
                      <input
                        aria-describedby={
                          c.value.kind === 'design' ? `design-help-${c.id}` : undefined
                        }
                        value={c.value.value}
                        onChange={(e) =>
                          change((d) => {
                            const v = d.constraints[i].value;
                            if ('value' in v) v.value = e.target.value;
                          })
                        }
                      />
                    </label>
                  )}
                  {c.value.kind === 'design' && (
                    <p id={`design-help-${c.id}`} className="costume-hint">
                      목선·절개·여밈·매듭 위치처럼 바뀌면 안 되는 특징을 하나씩 적으세요. 관찰한
                      특징은 근거 이미지와 영역을 연결하세요. 체형에 맞춘 크기 조정과 새 디자인
                      추가를 구분하세요. 필수 표시는 출력 누락을 막으며 생성기의 준수를 보장하지
                      않습니다. 여러 문장의 의미 충돌은 직접 확인해야 합니다.
                    </p>
                  )}
                  <details className="costume-condition-meta">
                    <summary>근거·제출 설정</summary>
                    <label>
                      출처
                      <select
                        value={c.source}
                        onChange={(e) =>
                          change((d) => {
                            d.constraints[i].source = e.target.value as typeof c.source;
                            d.constraints[i].accepted = false;
                          })
                        }
                      >
                        <option value="specified">사용자 지정</option>
                        <option value="observed">원본에서 관찰</option>
                        <option value="inferred">추정</option>
                      </select>
                    </label>
                    <label>
                      근거 이미지
                      <select
                        value={c.evidence[0]?.referenceId ?? ''}
                        onChange={(e) =>
                          change((d) => {
                            d.constraints[i].evidence = e.target.value
                              ? [
                                  {
                                    referenceId: e.target.value,
                                    region: c.evidence[0]?.region ?? '근거 영역을 입력하세요',
                                  },
                                ]
                              : [];
                          })
                        }
                      >
                        <option value="">근거 이미지 없음</option>
                        {draft.references.map((r, n) => (
                          <option key={r.id} value={r.id}>
                            {n + 1}번째 · {r.useFor}
                          </option>
                        ))}
                      </select>
                    </label>
                    {c.evidence[0] && (
                      <label>
                        근거 영역
                        <input
                          value={c.evidence[0].region}
                          onChange={(e) =>
                            change((d) => {
                              d.constraints[i].evidence[0].region = e.target.value;
                            })
                          }
                        />
                      </label>
                    )}
                    <label>
                      <input
                        type="checkbox"
                        checked={c.included}
                        onChange={(e) =>
                          change((d) => {
                            d.constraints[i].included = e.target.checked;
                          })
                        }
                      />
                      제출문에 포함
                    </label>
                    <label title="입력에서 빠지면 제출을 막습니다. 생성기의 준수를 보장하지 않습니다.">
                      <input
                        type="checkbox"
                        checked={c.required}
                        onChange={(e) =>
                          change((d) => {
                            d.constraints[i].required = e.target.checked;
                          })
                        }
                      />
                      필수 조건
                    </label>
                    {c.source === 'inferred' && (
                      <label>
                        <input
                          type="checkbox"
                          checked={c.accepted}
                          onChange={(e) =>
                            change((d) => {
                              d.constraints[i].accepted = e.target.checked;
                            })
                          }
                        />
                        이 추정값 채택
                      </label>
                    )}
                  </details>
                  <button
                    className="costume-icon-button"
                    aria-label={`조건 ${i + 1} 삭제`}
                    title="조건 삭제"
                    onClick={() =>
                      change((d) => {
                        d.constraints.splice(i, 1);
                      })
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </fieldset>
              ))}
              <button
                className="costume-add-button"
                disabled={!draft.components.length}
                onClick={() =>
                  change((d) => {
                    d.constraints.push({
                      id: crypto.randomUUID(),
                      targetId: d.components[0].id,
                      value: { kind: 'count', count: 1 },
                      source: 'specified',
                      evidence: [],
                      accepted: false,
                      included: true,
                      required: false,
                    });
                  })
                }
              >
                조건 추가
              </button>
              {!draft.components.length && (
                <p className="costume-hint">먼저 구성품을 추가하세요.</p>
              )}
            </section>
            <div hidden={flowStep !== 2 || conditionTab !== 'exclusions'}>
              <CostumeExclusions draft={draft} works={works} onChange={change} />
            </div>
            <section
              className="costume-card"
              hidden={flowStep !== 2 || conditionTab !== 'unknowns'}
            >
              <h2>미확정 부위</h2>
              {draft.unknowns.map((u, i) => (
                <fieldset key={u.id}>
                  <legend>미확정 {i + 1}</legend>
                  <label>
                    대상
                    <select
                      value={u.targetId}
                      onChange={(e) =>
                        change((d) => {
                          d.unknowns[i].targetId = e.target.value;
                        })
                      }
                    >
                      {componentOptions}
                    </select>
                  </label>
                  <label>
                    확인할 수 없는 이유
                    <input
                      value={u.reason}
                      onChange={(e) =>
                        change((d) => {
                          d.unknowns[i].reason = e.target.value;
                        })
                      }
                    />
                  </label>
                  <label
                    className="check-label"
                    title="원본에 없는 부분만 생성기가 자연스럽게 보완합니다. 생성한 모습은 원본에서 확인한 사실이 아닙니다."
                  >
                    <input
                      type="checkbox"
                      checked={u.naturalCompletion ?? false}
                      onChange={(e) =>
                        change((d) => {
                          d.unknowns[i].naturalCompletion = e.target.checked;
                          if (e.target.checked) d.unknowns[i].action = 'do-not-infer';
                        })
                      }
                    />
                    보이지 않는 부분을 생성기가 자연스럽게 보완
                  </label>
                  {!u.naturalCompletion && (
                    <label>
                      처리
                      <select
                        value={u.action}
                        onChange={(e) =>
                          change((d) => {
                            d.unknowns[i].action = e.target.value as typeof u.action;
                          })
                        }
                      >
                        <option value="block">결정하기 전 제출 차단</option>
                        <option value="do-not-infer">추정하지 않고 미확정 유지</option>
                      </select>
                    </label>
                  )}
                  <button
                    className="costume-icon-button"
                    aria-label={`미확정 ${i + 1} 삭제`}
                    title="미확정 삭제"
                    onClick={() =>
                      change((d) => {
                        d.unknowns.splice(i, 1);
                      })
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </fieldset>
              ))}
              <button
                className="costume-add-button"
                disabled={!draft.components.length}
                onClick={() =>
                  change((d) => {
                    d.unknowns.push({
                      id: crypto.randomUUID(),
                      targetId: d.components[0].id,
                      reason: '확인할 수 없는 부위와 이유를 입력하세요',
                      action: 'do-not-infer',
                      naturalCompletion: true,
                    });
                  })
                }
              >
                미확정 추가
              </button>
              {!draft.components.length && (
                <p className="costume-hint">먼저 구성품을 추가하세요.</p>
              )}
            </section>
            <section className="costume-card costume-sheet-stage" hidden={flowStep !== 3}>
              <h2>{draft.schemaVersion === 2 ? '구성품별 앞뒤' : '5. 여섯 패널'}</h2>
              {draft.schemaVersion === 2 ? (
                <>
                  <p className="costume-hint">
                    구성품마다 앞뒤 한 쌍을 만듭니다. 서로 다른 구성품을 합치지 마세요. 한 장에 최대
                    여섯 구성품을 담고, 더 많을 때만 다음 장을 씁니다.
                  </p>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={draft.emptyBack === 'omit'}
                      onChange={(event) =>
                        change((next) => {
                          if (event.target.checked) next.emptyBack = 'omit';
                          else delete next.emptyBack;
                        })
                      }
                    />
                    뒷면 자료가 없는 구성품은 앞면 한 칸만 그리기
                  </label>
                  <p className="costume-hint">
                    {draft.emptyBack === 'omit'
                      ? '미확정 부위에 뒷면을 확인할 수 없다고 적고 보완을 맡기지 않은 구성품은 뒷면 칸을 만들지 않습니다. 시트에 ‘자료 없음’ 칸이 생기지 않습니다.'
                      : '꺼 두면 뒷면 자료가 없는 구성품에도 뒷면 칸을 두고 ‘자료 없음’ 글자만 넣습니다. 이전에 저장한 의상은 이 방식입니다. 바꾸면 검수 목표도 함께 바뀝니다.'}
                  </p>
                  <div className="costume-item-views">
                    {draft.components.map((component, index) => (
                      <article className="costume-item-view" key={component.id}>
                        <div className="costume-item-view-heading">
                          <strong>{component.name}</strong>
                          <span>
                            {(() => {
                              const capacity = costumeSheetCapacity(draft);
                              if (draft.emptyBack === 'omit') {
                                const sheet = Math.floor(index / capacity);
                                const at = costumeOmitLayout(draft, sheet).placed[index % capacity];
                                return `${sheet + 1}번째 시트 · ${at.row}행 ${at.back ? `${at.column}~${at.column + 1}열` : `${at.column}열`}`;
                              }
                              const position = costumeSheetPosition(
                                index,
                                draft.components.length,
                                capacity,
                              );
                              return `${position.sheet}번째 시트 · ${position.row}행${position.pair ? ` ${position.pair}` : ''}`;
                            })()}
                          </span>
                        </div>
                        <div className="costume-item-view-pair">
                          {(draft.emptyBack === 'omit' &&
                          costumeBackUnavailable(draft, component.id)
                            ? (['앞면'] as const)
                            : (['앞면', '뒷면'] as const)
                          ).map((side, sideIndex) => (
                            <label key={side}>
                              {side}에서 보여 줄 면
                              <input
                                value={draft.panels[index * 2 + sideIndex]?.title ?? side}
                                onChange={(event) =>
                                  change((next) => {
                                    next.panels[index * 2 + sideIndex].title = event.target.value;
                                  })
                                }
                              />
                            </label>
                          ))}
                          {draft.emptyBack === 'omit' &&
                            costumeBackUnavailable(draft, component.id) && (
                              <p className="costume-hint">
                                뒷면 자료 없음 · 뒷면 칸을 만들지 않습니다. 미확정 부위에서 바꿀 수
                                있습니다.
                              </p>
                            )}
                        </div>
                      </article>
                    ))}
                  </div>
                  {!draft.components.length && (
                    <p className="costume-hint">먼저 구성품을 추가하세요.</p>
                  )}
                </>
              ) : (
                <>
                  <p className="costume-hint">
                    윗줄은 앞면, 아랫줄은 뒷면입니다. 같은 열에는 같은 구성품을 넣으세요. 없는
                    부위는 실제 있는 구성품의 상세 화면으로 바꾸세요.
                  </p>
                  <div className="costume-panels">
                    {draft.panels.map((p, i) => (
                      <fieldset key={i}>
                        <legend>{positions[i]}</legend>
                        <label>
                          패널 내용
                          <input
                            value={p.title}
                            onChange={(e) =>
                              change((d) => {
                                d.panels[i].title = e.target.value;
                              })
                            }
                          />
                        </label>
                        {draft.components.map((c) => (
                          <label key={c.id}>
                            <input
                              type="checkbox"
                              checked={p.componentIds.includes(c.id)}
                              onChange={(e) =>
                                change((d) => {
                                  d.panels[i].componentIds = e.target.checked
                                    ? [...p.componentIds, c.id]
                                    : p.componentIds.filter((id) => id !== c.id);
                                })
                              }
                            />
                            {c.name}
                          </label>
                        ))}
                        {draft.unknowns.map((u) => (
                          <label key={u.id}>
                            <input
                              type="checkbox"
                              checked={p.unknownIds.includes(u.id)}
                              onChange={(e) =>
                                change((d) => {
                                  d.panels[i].unknownIds = e.target.checked
                                    ? [...p.unknownIds, u.id]
                                    : p.unknownIds.filter((id) => id !== u.id);
                                })
                              }
                            />
                            미확정 포함: {u.reason}
                          </label>
                        ))}
                      </fieldset>
                    ))}
                  </div>
                </>
              )}
            </section>
          </main>
          <aside
            className="costume-card costume-preview workspace-preview"
            aria-label="의상 제출 확인"
            tabIndex={0}
            hidden={flowStep !== 4}
          >
            <h2>이미지 도구에 보낼 요청문</h2>
            <p className="workspace-metrics" aria-live="polite">
              {currentPreview && preview
                ? draft.schemaVersion === 2
                  ? `${preview.sheetPrompts?.length ?? 0}개 요청문`
                  : `${preview.characters}자 · ${preview.bytes}바이트`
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
                  입력 형식 검사만 통과했습니다. 이미지 품질 판정이 아닙니다.
                </p>
              )
            )}
            {draft.schemaVersion === 2 ? (
              <div className="costume-sheet-prompts">
                <p className="costume-hint">
                  시트마다 요청문을 하나씩 복사해 원본과 함께 생성하세요. 결과도 시트 순서대로
                  저장합니다.
                </p>
                {preview?.sheetPrompts?.map((sheetPrompt, index) => (
                  <section key={index}>
                    <h3>
                      {index + 1}번째 시트 · 구성품 {index * costumeSheetCapacity(draft) + 1}~
                      {Math.min(draft.components.length, (index + 1) * costumeSheetCapacity(draft))}
                    </h3>
                    <div className="costume-prompt-box">
                      <pre aria-label={`${index + 1}번째 시트 요청문`}>{sheetPrompt}</pre>
                      <button
                        className="costume-prompt-copy"
                        type="button"
                        aria-label={`${index + 1}번째 시트 요청문 복사`}
                        title="요청문 복사"
                        disabled={busy || !currentPreview || !preview?.ok}
                        onClick={() =>
                          copyCostumePrompt(sheetPrompt, `${index + 1}번째 시트 요청문`)
                        }
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="costume-prompt-box">
                <pre aria-label="의상 제출문" aria-busy={!currentPreview}>
                  {preview?.prompt ?? ''}
                </pre>
                <button
                  className="costume-prompt-copy"
                  type="button"
                  aria-label="요청문 복사"
                  title="요청문 복사"
                  disabled={busy || !currentPreview || !preview?.ok}
                  onClick={() => copyCostumePrompt(preview?.prompt ?? '', '요청문')}
                >
                  <Copy size={16} />
                </button>
              </div>
            )}
            {preview?.excluded.map((e) => (
              <p key={e.id} className="costume-hint">
                제외: {e.id} · {e.reason}
              </p>
            ))}
            <p className="costume-hint">원본은 아래 목록 순서대로 함께 첨부하세요.</p>
            <div className="costume-submit-references">
              {draft.references.map((reference, i) => (
                <div key={reference.id}>
                  <img src={`/api/images/${reference.fileId}`} alt={`${i + 1}번째 첨부 원본`} />
                  <span>
                    {i + 1}. {reference.useFor}
                  </span>
                  <a href={`/api/images/${reference.fileId}`} download={`${i + 1}-의상-원본`}>
                    내려받기
                  </a>
                </div>
              ))}
            </div>
            {(dirty || !revision) && (
              <p className="costume-hint">작업을 저장하면 제출·결과를 기록할 수 있습니다.</p>
            )}
          </aside>
          {flowStep === 5 && (
            <section className="costume-card costume-result-stage" aria-label="결과 이미지 저장">
              <h2>받은 이미지</h2>
              {draft.schemaVersion === 2 && (
                <p className="costume-hint">
                  {Math.ceil(draft.components.length / costumeSheetCapacity(draft))}장의 시트를
                  순서대로 선택하세요. 시트마다 이미지 한 장입니다.
                </p>
              )}
              {latestRun?.revision === revision &&
                latestRun.costumeId === draft.id &&
                latestRun.outcome?.status === 'images' && (
                  <div className="costume-saved-result">
                    {latestRun.outcome.fileIds.map((fileId, index) => (
                      <img
                        key={fileId}
                        src={`/api/images/${fileId}`}
                        alt={`최근 저장한 의상 결과 ${index + 1}`}
                      />
                    ))}
                    <p>
                      버전 {revision} 결과 {latestRun.outcome.fileIds.length}장을 저장했습니다.
                      원본과 각 구성품을 비교하세요.
                    </p>
                  </div>
                )}
              {(!latestRun ||
                latestRun.revision !== revision ||
                latestRun.costumeId !== draft.id ||
                addingResult) && (
                <>
                  <div
                    className="costume-drop-target"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      setResultFiles(Array.from(event.dataTransfer.files));
                    }}
                    onPaste={(event) => {
                      const files = Array.from(event.clipboardData.files);
                      if (files.length) {
                        event.preventDefault();
                        setResultFiles(files);
                      }
                    }}
                    tabIndex={0}
                  >
                    <ImageAddIcon size={32} />
                    <strong>
                      {resultFiles.length
                        ? `${resultFiles.length}장 선택됨`
                        : '결과 이미지를 넣으세요'}
                    </strong>
                    <p>
                      여기에 끌어 놓거나 클릭해 선택하세요. 이 영역을 선택한 뒤 Ctrl+V로 붙여넣을
                      수도 있습니다.
                    </p>
                    <label className="costume-result-file">
                      이미지 선택
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(event) => {
                          setResultFiles(Array.from(event.target.files ?? []));
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {resultFiles.length > 0 && (
                    <p className="costume-hint">
                      {resultFiles.map((file) => file.name).join(', ')}
                    </p>
                  )}
                  <label className="costume-sent-confirm">
                    <input
                      type="checkbox"
                      checked={sentAsShown}
                      onChange={(event) => setSentAsShown(event.target.checked)}
                    />
                    {draft.schemaVersion === 2
                      ? '5단계의 각 시트 요청문과 원본을 그대로 보냈어요'
                      : '5단계 요청문과 원본 이미지를 그대로 보냈어요'}
                  </label>
                  <label className="costume-service">
                    사용한 이미지 도구{' '}
                    <input
                      value={imageService}
                      onChange={(event) => setImageService(event.target.value)}
                      placeholder="선택 입력"
                    />
                  </label>
                  <button
                    className="primary"
                    disabled={
                      resultFiles.length !==
                        (draft.schemaVersion === 2
                          ? Math.ceil(draft.components.length / costumeSheetCapacity(draft))
                          : 1) ||
                      !sentAsShown ||
                      dirty ||
                      !revision ||
                      busy ||
                      !currentPreview ||
                      !preview?.ok
                    }
                    onClick={() => void saveQuickResult()}
                  >
                    결과 이미지 저장
                  </button>
                  {(dirty || !revision) && <p className="costume-hint">먼저 작업을 저장하세요.</p>}
                </>
              )}
              {latestRun?.revision === revision &&
                latestRun.costumeId === draft.id &&
                latestRun.outcome?.status === 'images' &&
                !addingResult && (
                  <button type="button" onClick={() => setAddingResult(true)}>
                    다른 결과 이미지 등록
                  </button>
                )}
              <button
                type="button"
                className="costume-detail-link"
                disabled={!revision || dirty}
                onClick={() => setShowRuns(true)}
              >
                결과 비교·검수 열기
              </button>
            </section>
          )}
        </fieldset>
        <StepActions
          onBack={flowStep > 0 ? () => setFlowStep(flowStep - 1) : undefined}
          next={
            flowStep < costumeSteps.length - 1
              ? {
                  label: `다음: ${costumeSteps[flowStep + 1].title}`,
                  onClick: () => setFlowStep(flowStep + 1),
                }
              : undefined
          }
        />
      </CustomScrollArea>
      {showRuns && (
        <CostumeRuns
          costumeId={draft.id}
          revision={revision}
          onClose={() => setShowRuns(false)}
          onRetry={(next) => {
            setShowRuns(false);
            setDraft(next);
            setRevision(0);
            setSavedText('');
            setLatestRevision(0);
            setPast([]);
            setMessage(
              '제출 당시 설정을 새 의상 작업으로 복사했습니다. 후보는 자동 첨부하지 않았습니다.',
            );
          }}
        />
      )}
      {opening && (
        <WorkPicker
          base="/costumes"
          adoption="costume"
          busy={busy}
          onOpen={open}
          onClose={() => setOpening(false)}
        />
      )}
    </div>
  );
}
