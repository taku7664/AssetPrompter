import { CopyPromptButton } from './CopyPromptButton.tsx';
import { WorkspaceHeader } from './WorkspaceHeader.tsx';
import { useSaveShortcut } from './useSaveShortcut.ts';
import { useEffect, useState } from 'react';
import { Plus, Save, Upload, Undo2 } from 'lucide-react';
import { type Costume, compileCostume } from '../core/costume.ts';
import { api, request } from './api.ts';
import './costume-workspace.css';
import { CostumeRuns } from './CostumeRuns.tsx';
import { CostumeExclusions } from './CostumeExclusions.tsx';
import { CostumeBodyUse } from './CostumeBodyUse.tsx';

type Saved = { revision: number; latestRevision?: number; draft: Costume };
type Preview = ReturnType<typeof compileCostume>;
const panelNames = [
  '상체 앞면',
  '상체 뒷면',
  '허리·장비',
  '팔·장갑',
  '하의·다리·신발',
  '분리 구성품',
];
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
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: '새 의상',
    references: [],
    components: [],
    constraints: [],
    exclusions: [],
    unknowns: [],
    panels: panelNames.map((title) => ({ title, componentIds: [], unknownIds: [] })),
  };
}

/** 의상 원본·구성품·조건·여섯 패널을 편집하고 서버가 검증한 입력만 내보냅니다. */
export function CostumeWorkspace() {
  const [draft, setDraft] = useState(fresh);
  const [revision, setRevision] = useState(0);
  const [latestRevision, setLatestRevision] = useState(0);
  const [versions, setVersions] = useState<{ revision: number; name: string }[]>([]);
  const historical = revision > 0 && revision < latestRevision;
  const [savedText, setSavedText] = useState(() => JSON.stringify(draft));
  const [past, setPast] = useState<Costume[]>([]);
  const [works, setWorks] = useState<{ id: string; name: string; revision: number }[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewText, setPreviewText] = useState('');
  const [limit, setLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showRuns, setShowRuns] = useState(false);
  const [error, setError] = useState('');
  const dirty = JSON.stringify(draft) !== savedText;
  const currentPreview = previewText === JSON.stringify([draft, limit]);
  const change = (edit: (next: Costume) => void) => {
    const next = structuredClone(draft);
    edit(next);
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
    void request<typeof works>('/costumes')
      .then(setWorks)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!revision) {
      setVersions([]);
      return;
    }
    let cancelled = false;
    void request<typeof versions>(`/costumes/${encodeURIComponent(draft.id)}/versions`)
      .then((items) => {
        if (!cancelled) {
          setVersions(items);
          setLatestRevision(items[0]?.revision ?? revision);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [draft.id, revision]);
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
    setPreview(null);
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
      setMessage(`버전 ${saved.revision} 저장됨`);
    });
  const download = () => {
    if (!preview?.ok || !currentPreview) return;
    const url = URL.createObjectURL(
      new Blob([preview.prompt], { type: 'text/plain;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = '의상-제작-요청.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  const componentOptions = draft.components.map((c) => (
    <option key={c.id} value={c.id}>
      {c.name}
    </option>
  ));
  useSaveShortcut(() => void save(false), !busy && dirty && !historical);
  return (
    <div className="costume-app">
      <WorkspaceHeader path="/costume" title="의상 작업실" description="원본에서 디테일 시트까지" />
      <nav className="costume-toolbar" aria-label="의상 작업">
        <button disabled={busy || dirty || !revision} onClick={() => setShowRuns(true)}>
          의상 제출·결과 기록
        </button>
        <button
          disabled={busy}
          onClick={() => {
            if (dirty && !confirm('저장하지 않은 변경을 버리고 새 작업을 만들까요?')) return;
            const next = fresh();
            setDraft(next);
            setRevision(0);
            setLatestRevision(0);
            setSavedText(JSON.stringify(next));
            setPast([]);
            setPreview(null);
          }}
        >
          <Plus size={16} />새 의상
        </button>
        <button disabled={busy || historical} onClick={() => void save()}>
          <Save size={16} />
          저장
        </button>
        <button disabled={busy} onClick={() => void save(true)}>
          사본 저장
        </button>
        <button
          aria-label="의상 되돌리기"
          disabled={busy || !past.length}
          onClick={() => {
            setDraft(past.at(-1)!);
            setPast(past.slice(0, -1));
          }}
        >
          <Undo2 size={16} />
        </button>
        <select
          aria-label="저장한 의상 열기"
          value=""
          disabled={busy}
          onChange={(e) => {
            const id = e.target.value;
            if (!id || (dirty && !confirm('저장하지 않은 변경을 버리고 다른 의상을 열까요?')))
              return;
            void run(async () => {
              apply(await request<Saved>(`/costumes/${encodeURIComponent(id)}`));
              setMessage('저장한 의상을 열었습니다.');
            });
          }}
        >
          <option value="">저장한 의상 열기</option>
          {works.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} · v{w.revision}
            </option>
          ))}
        </select>
        {!!revision && (
          <select
            aria-label="의상 저장 버전"
            value={revision}
            disabled={busy}
            onChange={(e) => {
              const selected = Number(e.target.value);
              if (dirty && !confirm('저장하지 않은 변경을 버리고 선택한 버전을 열까요?')) return;
              void run(async () => {
                apply(
                  await request<Saved>(
                    `/costumes/${encodeURIComponent(draft.id)}?revision=${selected}`,
                  ),
                );
                setMessage(`버전 ${selected}을 열었습니다.`);
              });
            }}
          >
            {versions.map((v) => (
              <option value={v.revision} key={v.revision}>
                v{v.revision} · {v.name}
                {v.revision === latestRevision ? ' · 최신' : ''}
              </option>
            ))}
          </select>
        )}
        <span role="status">
          {busy
            ? '처리 중…'
            : dirty
              ? '저장하지 않은 변경'
              : revision
                ? `버전 ${revision} 저장됨`
                : '새 작업'}{' '}
          {message}
        </span>
      </nav>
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
      <fieldset disabled={busy} className="costume-body">
        <legend className="sr-only">의상 설정</legend>
        <main>
          <section className="costume-card">
            <h2>1. 원본과 구성품</h2>
            <label>
              의상 이름
              <input
                value={draft.name}
                onChange={(e) =>
                  change((d) => {
                    d.name = e.target.value;
                  })
                }
              />
            </label>
            <label className="costume-upload">
              <Upload size={16} />
              원본 이미지 등록
              <input
                aria-label="의상 원본 이미지"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file)
                    void run(async () => {
                      const image = await api.upload(file);
                      change((d) => {
                        d.references.push({
                          id: crypto.randomUUID(),
                          fileId: image.fileId,
                          useFor: '의상 전체',
                        });
                      });
                    });
                }}
              />
            </label>
            <div className="costume-references">
              {draft.references.map((r, index) => (
                <article key={r.id}>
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
                  <button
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
                    앞으로
                  </button>
                  <button
                    onClick={() =>
                      change((d) => {
                        d.references.splice(index, 1);
                      })
                    }
                  >
                    참조 제외
                  </button>
                  <a href={`/api/images/${r.fileId}`} download={`${index + 1}-의상-참조`}>
                    원본 내려받기
                  </a>
                </article>
              ))}
            </div>
            <p className="costume-hint">
              이름과 실제 참고 영역을 지정하세요. 얼굴·체형·헤어는 의상 조건에 포함하지 않습니다.
            </p>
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
                <button
                  onClick={() =>
                    change((d) => {
                      d.components.splice(i, 1);
                    })
                  }
                >
                  구성품 삭제
                </button>
              </div>
            ))}
            <button
              onClick={() =>
                change((d) => {
                  d.components.push({ id: crypto.randomUUID(), name: '새 구성품' });
                })
              }
            >
              구성품 추가
            </button>
          </section>
          <section className="costume-card">
            <h2>2. 보완할 조건</h2>
            <p className="costume-hint">
              수량·좌우·결합처럼 이미지에서 잘못 읽기 쉬운 조건만 적으세요. 삭제한 구성품을 가리키는
              조건은 미리보기에서 알려 줍니다.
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
                          d.constraints[i].value = { kind: 'count', count: Number(e.target.value) };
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
                          d.constraints[i].value = { kind: 'side', side: e.target.value as 'left' };
                        })
                      }
                    >
                      {Object.entries({
                        unknown: '미확정',
                        left: '왼쪽',
                        right: '오른쪽',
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
                    특징은 근거 이미지와 영역을 연결하세요. 체형에 맞춘 크기 조정과 새 디자인 추가를
                    구분하세요. 필수 표시는 출력 누락을 막으며 생성기의 준수를 보장하지 않습니다.
                    여러 문장의 의미 충돌은 직접 확인해야 합니다.
                  </p>
                )}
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
                <button
                  onClick={() =>
                    change((d) => {
                      d.constraints.splice(i, 1);
                    })
                  }
                >
                  조건 삭제
                </button>
              </fieldset>
            ))}
            <button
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
          </section>
          <CostumeExclusions draft={draft} works={works} onChange={change} />
          <section className="costume-card">
            <h2>3. 미확정 부위</h2>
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
                <button
                  onClick={() =>
                    change((d) => {
                      d.unknowns.splice(i, 1);
                    })
                  }
                >
                  미확정 삭제
                </button>
              </fieldset>
            ))}
            <button
              disabled={!draft.components.length}
              onClick={() =>
                change((d) => {
                  d.unknowns.push({
                    id: crypto.randomUUID(),
                    targetId: d.components[0].id,
                    reason: '확인할 수 없는 부위와 이유를 입력하세요',
                    action: 'block',
                  });
                })
              }
            >
              미확정 추가
            </button>
          </section>
          <section className="costume-card">
            <h2>4. 여섯 패널</h2>
            <p className="costume-hint">없는 부위는 실제 있는 구성품의 상세 화면으로 바꾸세요.</p>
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
          </section>
        </main>
        <aside
          className="costume-card costume-preview workspace-preview"
          aria-label="의상 제출 확인"
          tabIndex={0}
        >
          <h2>제출 전 확인</h2>
          <CopyPromptButton
            text={preview?.prompt ?? ''}
            disabled={busy || !currentPreview || !preview?.ok}
          />
          <label>
            문자 수 상한 (선택)
            <input type="number" min="1" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
          <button
            onClick={() =>
              void run(async () => {
                const result = await request<Preview>('/costume-preview', {
                  method: 'POST',
                  body: JSON.stringify({
                    draft,
                    ...(limit ? { maxCharacters: Number(limit) } : {}),
                  }),
                });
                setPreview(result);
                setPreviewText(JSON.stringify([draft, limit]));
              })
            }
          >
            제출문 확인
          </button>
          {!currentPreview && <p>설정을 바꾼 뒤 제출문을 다시 확인하세요.</p>}
          {preview && (
            <>
              <p role="status">
                {preview.ok ? '입력 검사 통과 · 이미지 품질 판정 아님' : '제출 전 수정 필요'}
              </p>
              <p>
                {preview.characters}자 · {preview.bytes}바이트
              </p>
              {preview.errors.map((e, i) => (
                <p className="costume-error" key={i}>
                  {e}
                </p>
              ))}
              <pre aria-label="의상 제출문">{preview.prompt}</pre>
              {preview.excluded.map((e) => (
                <p key={e.id}>
                  제외: {e.id} · {e.reason}
                </p>
              ))}
            </>
          )}
          <button disabled={!preview?.ok || !currentPreview} onClick={download}>
            요청문 내려받기
          </button>
          <p className="costume-hint">
            원본은 위 목록 순서대로 첨부하세요. 이 버튼은 외부 생성 요청을 보내지 않습니다.
          </p>
        </aside>
      </fieldset>
      {showRuns && (
        <CostumeRuns
          costumeId={draft.id}
          revision={revision}
          maxCharacters={limit ? Number(limit) : undefined}
          onClose={() => setShowRuns(false)}
          onRetry={(next) => {
            setShowRuns(false);
            setDraft(next);
            setRevision(0);
            setSavedText('');
            setLatestRevision(0);
            setPast([]);
            setPreview(null);
            setMessage(
              '제출 당시 설정을 새 의상 작업으로 복사했습니다. 후보는 자동 첨부하지 않았습니다.',
            );
          }}
        />
      )}
    </div>
  );
}
