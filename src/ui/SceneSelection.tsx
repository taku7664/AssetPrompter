import { useState } from 'react';
import type { Scene } from '../core/scene.ts';
import type { SceneSources } from '../core/scene-sources.ts';

type Props = {
  draft: Scene;
  sources: SceneSources;
  change: (edit: (next: Scene) => void) => void;
  onRefresh?: () => void;
};
const kinds = {
  character: '캐릭터',
  costume: '의상',
  pose_composition: '포즈·구도',
  style: '스타일',
  expression: '표정',
};
const searchable = (value: string) =>
  value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '');

/** 저장된 기준을 대상에 배치하고 가이드의 원래 대상과 새 적용 범위를 함께 확인합니다. */
export function SceneSelection({ draft, sources, change, onRefresh }: Props) {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const matches = (...values: string[]) => searchable(values.join(' ')).includes(searchable(query));
  const target = draft.subjects.some((s) => s.id === subject)
    ? subject
    : (draft.subjects[0]?.id ?? '');
  return (
    <>
      <section className="costume-card">
        <h2>2. 기준 자료 선택</h2>
        <p className="costume-hint">
          {draft.mode === 'original_trial'
            ? '원본 시험 자료는 위에서 선택합니다.'
            : '채택한 캐릭터·의상만 기준으로 선택합니다.'}{' '}
          가이드는 원문을 읽고 적용 범위를 확인하세요.
        </p>
        {onRefresh && <button onClick={onRefresh}>자료 새로고침</button>}
        <label>
          자료 검색
          <input
            aria-label="자료 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름, 종류, 원문, 적용 대상"
          />
        </label>
        <label>
          기준을 적용할 대상
          <select
            aria-label="기준을 적용할 대상"
            value={target}
            onChange={(e) => setSubject(e.target.value)}
          >
            {!draft.subjects.length && <option value="">먼저 대상을 추가하세요</option>}
            {draft.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {draft.mode !== 'original_trial' && (
          <details>
            <summary>캐릭터·의상 목록 ({sources.assets.length})</summary>
            {!sources.assets.length && (
              <p>저장한 캐릭터·의상이 없습니다. 각 작업실에서 제작·검수한 자료를 저장하세요.</p>
            )}
            {sources.assets
              .filter((a) => matches(a.name, kinds[a.kind], ...a.reasons))
              .map((a) => {
                const selected = draft.assets.some(
                  (p) =>
                    p.subjectId === target &&
                    p.kind === a.kind &&
                    p.assetId === a.assetId &&
                    p.revision === a.revision,
                );
                return (
                  <article
                    className="scene-source"
                    key={`${a.kind}-${a.assetId}-${a.revision}-${a.runId}`}
                  >
                    <strong>
                      {a.name} · {kinds[a.kind]} · v{a.revision}
                    </strong>
                    {a.runId && <small>생성 기록: {a.runId}</small>}
                    {a.fileId && (
                      <img src={`/api/images/${a.fileId}`} alt={`${a.name} 채택 기준`} />
                    )}
                    {a.reasons.map((reason, i) => (
                      <p className="guide-notice" key={i}>
                        {reason}
                      </p>
                    ))}
                    <button
                      disabled={!a.selection || !target || selected}
                      onClick={() =>
                        change((n) => {
                          if (!a.selection) return;
                          const id = crypto.randomUUID();
                          n.assets.push({ ...a.selection, id, subjectId: target });
                          if (n.imageOrder) n.imageOrder.push(id);
                        })
                      }
                    >
                      {selected ? '이미 선택함' : '대상에 추가'}
                    </button>
                  </article>
                );
              })}
          </details>
        )}
        <details>
          <summary>가이드 목록 ({sources.guides.length})</summary>
          {!sources.guides.length && (
            <p>저장한 가이드가 없습니다. 가중치 가이드 작업실에서 먼저 저장하세요.</p>
          )}
          {sources.guides
            .filter((g) => matches(g.draft.name, kinds[g.draft.kind], g.draft.text, g.draft.target))
            .map((g) => (
              <article className="scene-source" key={`${g.guideId}-${g.revision}`}>
                <strong>
                  {g.draft.name} · {kinds[g.draft.kind]} · v{g.revision}
                </strong>
                <p>원래 대상: {g.draft.target || '미입력'}</p>
                <pre>{g.draft.text}</pre>
                {g.reasons.map((reason, i) => (
                  <p className="guide-notice" key={i}>
                    {reason}
                  </p>
                ))}
                <button
                  disabled={g.reasons.length > 0}
                  onClick={() =>
                    change((n) =>
                      n.guides.push({
                        id: crypto.randomUUID(),
                        guideId: g.guideId,
                        revision: g.revision,
                        sceneWide: true,
                        subjectIds: [],
                        reviewed: false,
                      }),
                    )
                  }
                >
                  가이드 추가
                </button>
              </article>
            ))}
        </details>
      </section>
      <section className="costume-card">
        <h2>3. 선택한 기준과 가이드</h2>
        {draft.mode !== 'original_trial' && !draft.assets.length && (
          <p className="costume-hint">
            선택한 캐릭터·의상이 없습니다. 가이드만 사용하는 장면도 만들 수 있습니다.
          </p>
        )}
        {(draft.mode === 'original_trial'
          ? []
          : (draft.imageOrder ?? draft.assets.map((p) => p.id))
        ).map((id, index, order) => {
          const pick = draft.assets.find((p) => p.id === id);
          if (!pick)
            return (
              <p role="alert" key={id}>
                첨부 선택을 찾지 못했습니다: {id}
              </p>
            );
          const source = sources.assets.find(
            (a) =>
              a.kind === pick.kind &&
              a.assetId === pick.assetId &&
              a.revision === pick.revision &&
              a.runId === pick.runId,
          );
          const move = (offset: number) =>
            change((n) => {
              const next = [...order];
              [next[index], next[index + offset]] = [next[index + offset], next[index]];
              n.imageOrder = next;
            });
          return (
            <article className="scene-source" key={id}>
              <strong>
                {index + 1}. {source?.name ?? pick.assetId} · {kinds[pick.kind]} · v{pick.revision}
              </strong>
              <label>
                적용 대상
                <select
                  aria-label={`${source?.name ?? pick.assetId} 적용 대상`}
                  value={pick.subjectId}
                  onChange={(e) =>
                    change((n) => {
                      n.assets.find((p) => p.id === id)!.subjectId = e.target.value;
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
              {(!source?.selection ||
                source.selection.decisionRevision !== pick.decisionRevision) && (
                <p role="alert">
                  현재 선택을 다시 확인하세요.{' '}
                  {source?.reasons.join(' ') || '자료 또는 채택 판정이 바뀌었습니다.'}
                </p>
              )}
              <div className="costume-row">
                <button
                  disabled={index === 0}
                  aria-label={`${source?.name ?? pick.assetId} 앞으로`}
                  onClick={() => move(-1)}
                >
                  앞으로
                </button>
                <button
                  disabled={index === order.length - 1}
                  aria-label={`${source?.name ?? pick.assetId} 뒤로`}
                  onClick={() => move(1)}
                >
                  뒤로
                </button>
                <button
                  onClick={() => {
                    if (
                      draft.changes?.some((c) => c.selectionId === id) &&
                      !confirm('이 기준과 연결된 이번 작업 변경도 함께 제거할까요?')
                    )
                      return;
                    change((n) => {
                      n.assets = n.assets.filter((p) => p.id !== id);
                      n.imageOrder = order.filter((item) => item !== id);
                      n.changes = n.changes?.filter((c) => c.selectionId !== id);
                    });
                  }}
                >
                  기준 제거
                </button>
              </div>
            </article>
          );
        })}
        <p className="costume-hint">
          같은 파일은 최종 첨부에서 하나로 합칩니다. 실제 이미지 번호와 역할은 미리보기에서
          확인하세요.
        </p>
        {draft.guides.map((pick, index) => {
          const source = sources.guides.find(
            (g) => g.guideId === pick.guideId && g.revision === pick.revision,
          );
          const title = source?.draft.name ?? pick.guideId;
          return (
            <fieldset key={pick.id}>
              <legend>
                {title} · v{pick.revision}
              </legend>
              <p>원래 대상: {source?.draft.target ?? '자료를 찾지 못했습니다'}</p>
              <pre>{source?.draft.text}</pre>
              <p>{source?.draft.supplement}</p>
              {source?.reasons.map((r, i) => (
                <p role="alert" key={i}>
                  {r}
                </p>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={pick.sceneWide}
                  onChange={(e) =>
                    change((n) => {
                      n.guides[index].sceneWide = e.target.checked;
                      n.guides[index].subjectIds = [];
                      n.guides[index].reviewed = false;
                    })
                  }
                />
                장면 전체에 적용
              </label>
              {!pick.sceneWide &&
                draft.subjects.map((s) => (
                  <label key={s.id}>
                    <input
                      type="checkbox"
                      checked={pick.subjectIds.includes(s.id)}
                      onChange={(e) =>
                        change((n) => {
                          n.guides[index].subjectIds = e.target.checked
                            ? [...pick.subjectIds, s.id]
                            : pick.subjectIds.filter((id) => id !== s.id);
                          n.guides[index].reviewed = false;
                        })
                      }
                    />
                    {s.name}에게 적용
                  </label>
                ))}
              <label>
                <input
                  type="checkbox"
                  checked={pick.reviewed}
                  onChange={(e) =>
                    change((n) => {
                      n.guides[index].reviewed = e.target.checked;
                    })
                  }
                />
                원문 속 대상·관계가 이번 적용 범위와 맞는지 확인했습니다
              </label>
              <p className="costume-hint">
                원문 속 이름을 자동으로 바꾸지 않습니다. 맞지 않으면 가이드 작업실에서 사본을
                수정하고 그 버전을 선택하세요.
              </p>
              <button
                onClick={() =>
                  change((n) => {
                    n.guides.splice(index, 1);
                  })
                }
              >
                가이드 제거
              </button>
            </fieldset>
          );
        })}
      </section>
    </>
  );
}
