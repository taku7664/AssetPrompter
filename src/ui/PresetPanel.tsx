import { useState } from 'react';
import { BookmarkPlus, FolderOpen } from 'lucide-react';
import { applyPreset, capturePreset, type Preset, type PresetPayload } from '../core/presets.ts';
import type { Work } from '../core/model.ts';
import { api } from './api.ts';
import { Dialog } from './shared/Dialog.tsx';

interface Props {
  work: Work;
  targetId: string;
  selected: string[];
  change: (update: (work: Work) => Work) => void;
  notify: (message: string) => void;
}
export function PresetPanel({ work, targetId, selected, change, notify }: Props) {
  const [mode, setMode] = useState<'save' | 'load' | null>(null);
  const [list, setList] = useState<Awaited<ReturnType<typeof api.presets>>>([]);
  const [payload, setPayload] = useState<PresetPayload | null>(null);
  const [name, setName] = useState('');
  const [series, setSeries] = useState('');
  const [preview, setPreview] = useState<Preset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const latest = list.filter(
    (item, index) => list.findIndex((other) => other.id === item.id) === index,
  );
  async function open(next: 'save' | 'load') {
    setBusy(true);
    try {
      const items = await api.presets();
      setList(items);
      setSeries('');
      setName('');
      setPreview(null);
      setError('');
      setPayload(next === 'save' ? capturePreset(work, targetId, selected) : null);
      setMode(next);
    } catch (reason) {
      notify((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!payload) return;
    setBusy(true);
    setError('');
    try {
      const prior = latest.find((item) => item.id === series);
      const saved = await api.savePreset(
        prior?.id ?? crypto.randomUUID(),
        prior?.version ?? 0,
        name,
        payload,
      );
      setMode(null);
      notify(`“${saved.name}” v${saved.version} 프리셋을 저장했습니다`);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div className="panel-title">
        <BookmarkPlus size={17} />
        <h2>프리셋</h2>
      </div>
      <div className="button-row">
        <button disabled={busy} onClick={() => void open('save')}>
          <BookmarkPlus size={14} />
          {selected.length ? '선택을 프리셋으로' : '현재 대상을 프리셋으로'}
        </button>
        <button disabled={busy} onClick={() => void open('load')}>
          <FolderOpen size={14} />
          프리셋 불러오기
        </button>
      </div>
      {work.presetUses
        .filter((use) => use.targetId === targetId)
        .map((use) => (
          <p className="muted" key={use.id}>
            {use.name} · v{use.version} 적용본
          </p>
        ))}
      {mode && (
        <Dialog
          title={mode === 'save' ? '프리셋 저장 검토' : '프리셋 버전 선택'}
          onClose={() => {
            if (!busy) setMode(null);
          }}
        >
          {error && <p role="alert">{error}</p>}
          {mode === 'save' && payload && (
            <>
              <label className="field">
                저장 방식
                <select
                  aria-label="프리셋 저장 방식"
                  value={series}
                  onChange={(event) => {
                    setSeries(event.target.value);
                    setName(latest.find((item) => item.id === event.target.value)?.name ?? '');
                  }}
                >
                  <option value="">새 프리셋</option>
                  {latest.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · v{item.version + 1}로 저장
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                프리셋 이름
                <input
                  aria-label="프리셋 이름"
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <p>
                태그 {payload.tags.length}개 · 그룹 설명 {payload.notes.length}개 · 이미지{' '}
                {payload.images.length}장 · 역할 {payload.bindings.length}개
              </p>
              <p className="muted">
                선택한 태그가 속한 그룹의 설명과 참조 역할도 함께 저장합니다. 기존 버전과 작업에는
                자동 반영하지 않습니다.
              </p>
              <details>
                <summary>저장할 내용 확인</summary>
                <ul>
                  {payload.tags.map((tag) => (
                    <li key={tag.id}>
                      {tag.text}
                      {!tag.enabled && ' · 꺼짐'}
                    </li>
                  ))}
                  {payload.notes.map((note) => (
                    <li key={note.id}>설명: {note.text}</li>
                  ))}
                  {payload.images.map((image) => (
                    <li key={image.id}>이미지: {image.name}</li>
                  ))}
                  {payload.bindings.map((binding) => (
                    <li key={binding.id}>
                      역할: {binding.scope} / 제외: {binding.ignore || '없음'}
                    </li>
                  ))}
                </ul>
              </details>
              <button
                className="primary"
                disabled={
                  busy ||
                  !name.trim() ||
                  (!payload.tags.length && !payload.notes.length && !payload.bindings.length)
                }
                onClick={() => void save()}
              >
                프리셋 버전 저장
              </button>
            </>
          )}
          {mode === 'load' && (
            <>
              <div className="saved-list">
                {list.map((item) => (
                  <button
                    disabled={busy}
                    key={`${item.id}:${item.version}`}
                    onClick={async () => {
                      setBusy(true);
                      setError('');
                      setPreview(null);
                      try {
                        setPreview(await api.preset(item.id, item.version));
                      } catch (reason) {
                        setError((reason as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {item.name} · v{item.version} · 태그 {item.tags}개 · 이미지 {item.images}장
                  </button>
                ))}
              </div>
              {!list.length && <p>저장한 프리셋이 없습니다.</p>}
              {preview && (
                <>
                  <h3>
                    {preview.name} · v{preview.version}
                  </h3>
                  <p>적용 대상: {work.targets.find((target) => target.id === targetId)?.name}</p>
                  <p>기존 조건에 추가합니다. 서로 다른 조건을 자동으로 덮어쓰지 않습니다.</p>
                  <div className="preview-chips">
                    {preview.payload.tags.map((tag) => (
                      <span key={tag.id}>{tag.text}</span>
                    ))}
                  </div>
                  <button
                    className="primary"
                    onClick={() => {
                      try {
                        const loaded = preview;
                        change((current) => applyPreset(current, loaded, targetId));
                        setMode(null);
                        notify(
                          `v${loaded.version} 조건을 추가했습니다. 되돌리기로 취소할 수 있습니다.`,
                        );
                      } catch (reason) {
                        setError((reason as Error).message);
                      }
                    }}
                  >
                    이 버전을 현재 대상에 추가
                  </button>
                </>
              )}
            </>
          )}
        </Dialog>
      )}
    </section>
  );
}
