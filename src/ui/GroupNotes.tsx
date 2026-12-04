import { useState } from 'react';
import { GROUPS, groupLabel, type GroupId } from '../core/groups.ts';
import type { Work } from '../core/model.ts';
import { Dialog } from './shared/Dialog.tsx';

export function GroupNotes({
  work,
  targetId,
  change,
}: {
  work: Work;
  targetId: string;
  change: (update: (work: Work) => Work) => void;
}) {
  const [group, setGroup] = useState<GroupId>('unc');
  const [text, setText] = useState('');
  const [history, setHistory] = useState(false);
  function add(value: string) {
    if (!value.trim()) return;
    change((current) => ({
      ...current,
      groupNotes: [
        ...current.groupNotes,
        {
          id: crypto.randomUUID(),
          targetId,
          group,
          text: value.trim(),
          enabled: true,
          required: false,
        },
      ],
    }));
    setText('');
  }
  return (
    <section className="panel">
      <details>
        <summary>그룹 설명 · 추출 원문</summary>
        <div className="detail-form">
          <label>
            설명 그룹
            <select
              aria-label="설명 그룹"
              value={group}
              onChange={(event) => setGroup(event.target.value as GroupId)}
            >
              {GROUPS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            추가 설명
            <textarea
              aria-label="그룹 추가 설명"
              rows={3}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <button disabled={!text.trim()} onClick={() => add(text)}>
            설명 추가
          </button>
        </div>
      </details>
      {work.groupNotes
        .filter((note) => note.targetId === targetId)
        .map((note) => (
          <div key={note.id} className="group-note">
            <label className="check-label">
              <input
                aria-label={`${note.text} 설명 사용`}
                type="checkbox"
                checked={note.enabled}
                onChange={(event) =>
                  change((current) => ({
                    ...current,
                    groupNotes: current.groupNotes.map((item) =>
                      item.id === note.id ? { ...item, enabled: event.target.checked } : item,
                    ),
                  }))
                }
              />
              {groupLabel(note.group)}
            </label>
            <textarea
              aria-label="저장한 그룹 설명"
              rows={2}
              value={note.text}
              onChange={(event) =>
                change((current) => ({
                  ...current,
                  groupNotes: current.groupNotes.map((item) =>
                    item.id === note.id ? { ...item, text: event.target.value } : item,
                  ),
                }))
              }
            />
            <label className="check-label">
              <input
                type="checkbox"
                checked={note.required}
                onChange={(event) =>
                  change((current) => ({
                    ...current,
                    groupNotes: current.groupNotes.map((item) =>
                      item.id === note.id ? { ...item, required: event.target.checked } : item,
                    ),
                  }))
                }
              />
              필수 설명
            </label>
            <button
              className="ghost danger"
              onClick={() =>
                change((current) => ({
                  ...current,
                  groupNotes: current.groupNotes.filter((item) => item.id !== note.id),
                }))
              }
            >
              설명 삭제
            </button>
          </div>
        ))}
      <button className="ghost" onClick={() => setHistory(true)}>
        추출 원문 {work.imports.filter((item) => item.targetId === targetId).length}건 보기
      </button>
      {history && (
        <Dialog title="보관한 추출 원문" onClose={() => setHistory(false)}>
          {work.imports
            .filter((item) => item.targetId === targetId)
            .map((record) => (
              <details key={record.id}>
                <summary>
                  {work.images.find((image) => image.id === record.imageId)?.name ?? '텍스트'} ·{' '}
                  {new Date(record.createdAt).toLocaleString('ko-KR')}
                </summary>
                <pre className="import-remainder">{record.raw}</pre>
                {[...record.notes, ...record.unknowns, ...record.unprocessed].map((line, index) => (
                  <div className="remainder-line" key={index}>
                    <span>{line}</span>
                    <button
                      onClick={() => {
                        add(line);
                        setHistory(false);
                      }}
                    >
                      현재 그룹의 설명으로
                    </button>
                  </div>
                ))}
              </details>
            ))}
          {!work.imports.some((item) => item.targetId === targetId) && (
            <p className="muted">보관한 추출 원문이 없습니다.</p>
          )}
        </Dialog>
      )}
    </section>
  );
}
