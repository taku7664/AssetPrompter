import { useState } from 'react';
import type { Scene } from '../core/scene.ts';
import type { SceneSources, SceneAssetSource } from '../core/scene-sources.ts';

const refs = (source: SceneAssetSource) =>
  source.kind === 'character'
    ? source.draft.character.images.map((r) => ({
        imageId: r.id,
        fileId: r.fileId,
        role: r.role,
        ignore: r.ignore,
      }))
    : source.draft.references.map((r) => ({
        imageId: r.id,
        fileId: r.fileId,
        role: r.useFor,
        ignore: '',
      }));
const key = (a: { kind: string; assetId: string; revision: number }) =>
  JSON.stringify([a.kind, a.assetId, a.revision]);

/** 저장 버전의 참조와 적용 범위를 직접 확인한 원본 시험 선택을 편집합니다. */
export function SceneOriginals({
  draft,
  sources,
  change,
}: {
  draft: Scene;
  sources: SceneSources;
  change: (edit: (next: Scene) => void) => void;
}) {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const target = draft.subjects.some((s) => s.id === subject)
    ? subject
    : (draft.subjects[0]?.id ?? '');
  const catalog = [...new Map(sources.assets.map((a) => [key(a), a])).values()];
  const normalize = (s: string) => s.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');
  const picks = draft.originalAssets ?? [];
  const order = draft.imageOrder ?? picks.map((p) => p.id);
  return (
    <section className="costume-card" aria-label="원본 시험 선택">
      <h2>원본 시험 · 자료와 적용 범위</h2>
      <p>
        기준 제작·검수를 마친 작업이 아닙니다. 제출할 원본 이미지를 선택하고 적용 범위를 확인하세요.
        생성 결과로 기록한 파일은 사용할 수 없으며 최종 제출 전에 서버가 다시 검사합니다.
      </p>
      <label>
        원본을 적용할 대상
        <select value={target} onChange={(e) => setSubject(e.target.value)}>
          {!draft.subjects.length && <option value="">먼저 대상을 추가하세요</option>}
          {draft.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        원본 자료 검색
        <input
          aria-label="원본 자료 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="자료 이름, 캐릭터·의상, 참조 역할"
        />
      </label>
      <details>
        <summary>저장한 원본 자료 목록</summary>
        {!catalog.length && <p>캐릭터·의상 작업실에서 참조와 조건을 먼저 저장하세요.</p>}
        {catalog
          .filter((a) =>
            normalize(
              [
                a.name,
                a.kind === 'character' ? '캐릭터' : '의상',
                ...refs(a).map((r) => r.role),
              ].join(' '),
            ).includes(normalize(query)),
          )
          .map((a) => (
            <article className="scene-source" key={key(a)}>
              <strong>
                {a.name} · {a.kind === 'character' ? '캐릭터' : '의상'} · v{a.revision}
              </strong>
              <p>등록한 참조 {refs(a).length}장 · 채택 여부와 별개로 원본을 확인하세요.</p>
              <button
                disabled={
                  !target ||
                  !refs(a).length ||
                  picks.some((p) => key(p) === key(a) && p.subjectId === target)
                }
                onClick={() =>
                  change((n) => {
                    const id = crypto.randomUUID();
                    n.originalAssets = [
                      ...(n.originalAssets ?? []),
                      {
                        id,
                        kind: a.kind,
                        assetId: a.assetId,
                        revision: a.revision,
                        subjectId: target,
                        confirmedOriginals: false,
                        references: refs(a).map(({ imageId, role, ignore }) => ({
                          imageId,
                          role,
                          ignore,
                        })),
                      },
                    ];
                    if (n.imageOrder) n.imageOrder.push(id);
                  })
                }
              >
                시험에 원본 추가
              </button>
            </article>
          ))}
      </details>
      {order.map((id, index) => {
        const pick = picks.find((p) => p.id === id);
        if (!pick)
          return (
            <p role="alert" key={id}>
              원본 선택을 찾지 못했습니다.
            </p>
          );
        const source = catalog.find((a) => key(a) === key(pick));
        const move = (offset: number) =>
          change((n) => {
            const next = [...order];
            [next[index], next[index + offset]] = [next[index + offset], next[index]];
            n.imageOrder = next;
          });
        return (
          <article className="scene-source" key={id}>
            <h3>
              {index + 1}. {source?.name ?? pick.assetId} · v{pick.revision}
            </h3>
            {!source && <p role="alert">저장한 버전을 찾지 못했습니다.</p>}
            <label>
              원본 적용 대상
              <select
                aria-label={`원본 ${index + 1} 적용 대상`}
                value={pick.subjectId}
                onChange={(e) =>
                  change((n) => {
                    const p = n.originalAssets!.find((p) => p.id === id)!;
                    p.subjectId = e.target.value;
                    p.confirmedOriginals = false;
                  })
                }
              >
                {draft.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {pick.references.map((ref, refIndex) => {
              const file = source && refs(source).find((r) => r.imageId === ref.imageId)?.fileId;
              const edit = (field: 'role' | 'ignore', value: string) =>
                change((n) => {
                  const p = n.originalAssets!.find((p) => p.id === id)!;
                  p.references[refIndex][field] = value;
                  p.confirmedOriginals = false;
                });
              return (
                <div key={ref.imageId}>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={`원본 ${index + 1} 참조 ${refIndex + 1} 제출`}
                      checked={ref.included !== false}
                      onChange={(e) =>
                        change((n) => {
                          const p = n.originalAssets!.find((p) => p.id === id)!;
                          p.references[refIndex].included = e.target.checked;
                          p.confirmedOriginals = false;
                        })
                      }
                    />
                    이 원본 이미지를 제출
                  </label>
                  {ref.included === false && (
                    <p className="costume-hint">
                      첨부에서 제외합니다. 근거와 작성한 범위는 보관하며 이미지 전달 조건이 남아
                      있으면 제출을 막습니다.
                    </p>
                  )}
                  {file ? (
                    <a href={`/api/images/${file}`} target="_blank" rel="noreferrer">
                      <img
                        src={`/api/images/${file}`}
                        alt={`원본 ${index + 1} 참조 ${refIndex + 1}`}
                      />
                    </a>
                  ) : (
                    <p role="alert">원본 참조 연결을 찾지 못했습니다.</p>
                  )}
                  <label>
                    적용할 특징
                    <textarea
                      aria-label={`원본 ${index + 1} 참조 ${refIndex + 1} 적용 범위`}
                      value={ref.role}
                      onChange={(e) => edit('role', e.target.value)}
                    />
                  </label>
                  <label>
                    적용하지 않을 특징
                    <textarea
                      aria-label={`원본 ${index + 1} 참조 ${refIndex + 1} 제외 범위`}
                      value={ref.ignore}
                      onChange={(e) => edit('ignore', e.target.value)}
                    />
                  </label>
                  <button
                    disabled={refIndex === 0}
                    onClick={() =>
                      change((n) => {
                        const p = n.originalAssets!.find((p) => p.id === id)!;
                        [p.references[refIndex - 1], p.references[refIndex]] = [
                          p.references[refIndex],
                          p.references[refIndex - 1],
                        ];
                        p.confirmedOriginals = false;
                      })
                    }
                  >
                    이 원본 이미지 앞으로
                  </button>
                </div>
              );
            })}
            <label>
              <input
                type="checkbox"
                checked={pick.confirmedOriginals}
                onChange={(e) =>
                  change((n) => {
                    n.originalAssets!.find((p) => p.id === id)!.confirmedOriginals =
                      e.target.checked;
                  })
                }
              />
              첨부가 원본이며 대상·적용 범위를 확인했습니다
            </label>
            <div className="costume-row">
              <button disabled={index === 0} onClick={() => move(-1)}>
                원본 묶음 앞으로
              </button>
              <button disabled={index === order.length - 1} onClick={() => move(1)}>
                원본 묶음 뒤로
              </button>
              <button
                onClick={() => {
                  if (
                    draft.changes?.some((c) => c.selectionId === id) &&
                    !confirm('원본 선택과 연결된 이번 작업 변경도 함께 제거할까요?')
                  )
                    return;
                  change((n) => {
                    n.originalAssets = n.originalAssets!.filter((p) => p.id !== id);
                    n.imageOrder = order.filter((p) => p !== id);
                    n.changes = n.changes?.filter((c) => c.selectionId !== id);
                  });
                }}
              >
                원본 선택 제거
              </button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
