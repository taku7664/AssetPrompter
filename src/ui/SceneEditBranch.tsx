import { useEffect, useState } from 'react';
import type { Scene } from '../core/scene.ts';
import type { SceneRun } from '../core/scene-runs.ts';
import { api, request } from './api.ts';

/** 출발 이미지와 이전 목표를 보여 주고 이번 편집의 변경·유지를 따로 저장합니다. */
export function SceneEditBranch({
  draft,
  change,
  onBusy,
}: {
  draft: Scene;
  change: (edit: (next: Scene) => void) => void;
  onBusy: (busy: boolean) => void;
}) {
  const edit = draft.editBranch!;
  const [parent, setParent] = useState<SceneRun | null>(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    let live = true;
    setParent(null);
    request<SceneRun>(`/scene-runs/${edit.runId}`)
      .then((r) => {
        if (live) setParent(r);
      })
      .catch((e: Error) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [edit.runId]);
  const update = (action: (next: Scene) => void) =>
    change((n) => {
      action(n);
      n.editBranch!.confirmed = false;
    });
  const submittedReferences =
    parent?.submission &&
    parent.submission.prompt === parent.prompt &&
    parent.images.length <= 20 &&
    !parent.images.some((image) => image.fileId === edit.candidateFileId) &&
    parent.submission.fileIds.length === parent.images.length &&
    parent.submission.fileIds.every((fileId, index) => fileId === parent.images[index].fileId)
      ? parent.images
      : null;
  return (
    <section className="costume-card" aria-label="선택한 결과 편집">
      <h2>선택한 결과에서 계속</h2>
      <p>
        이 이미지를 편집 출발점으로 사용합니다. 전체 합격이나 기준 자산 채택은 아닙니다. 실패하면
        같은 출발 이미지에서 다시 시도하세요.
      </p>
      <a href={`/api/images/${edit.candidateFileId}`} target="_blank" rel="noreferrer">
        <img
          style={{ maxWidth: '100%', maxHeight: 360 }}
          src={`/api/images/${edit.candidateFileId}`}
          alt="선택한 편집 출발 이미지"
        />
      </a>
      <details>
        <summary>출발 작업과 원래 검수 목표</summary>
        {parent ? (
          <>
            <p>{parent.snapshot.name}</p>
            <pre>{parent.snapshot.goal}</pre>
            {parent.reviewTargets?.map((t) => (
              <p key={t.id}>
                {t.label}: {t.target}
              </p>
            ))}
          </>
        ) : (
          <p>출발 기록을 읽고 있습니다.</p>
        )}
        <p>
          원래 목표는 다음 검수에도 남습니다. 이전 생성 지시는 이번 편집 요청에 자동 반복하지
          않습니다.
        </p>
      </details>
      <label>
        이번에 바꿀 내용
        <textarea
          aria-label="이번에 바꿀 내용"
          value={draft.goal}
          onChange={(e) =>
            update((n) => {
              n.goal = e.target.value;
            })
          }
          placeholder="예: 양팔만 어깨 높이로 벌립니다. 손끝까지 화면에 넣습니다."
        />
      </label>
      <label>
        유지할 내용
        <textarea
          aria-label="유지할 내용"
          value={edit.preserve}
          onChange={(e) =>
            update((n) => {
              n.editBranch!.preserve = e.target.value;
            })
          }
          placeholder={
            '한 줄에 한 조건을 적으세요.\n얼굴과 표정 유지\n가슴 외곽과 허리 대비 유지\n상의 무늬와 매듭 유지'
          }
        />
      </label>
      <p>
        한 줄마다 별도의 검수 항목으로 저장합니다. 체형·얼굴·의상은 줄을 나눠 적으세요. 유지 조건은
        모델에 전달하는 요청이므로 수정하지 않은 부분도 결과에서 다시 확인하세요.
      </p>
      {submittedReferences && edit.references.length === 0 && (
        <button
          type="button"
          onClick={() =>
            update((n) => {
              n.editBranch!.references = submittedReferences.map(({ fileId, role, ignore }) => ({
                fileId,
                role,
                ignore,
              }));
            })
          }
        >
          이전 제출의 참조 {submittedReferences.length}장 다시 사용
        </button>
      )}
      <p>편집 출발 이미지가 1번이고, 다시 사용한 참조는 이전 제출 순서대로 2번부터 이어집니다.</p>
      <label>
        보조 참조 이미지 추가
        <input
          aria-label="보조 참조 이미지 추가"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={uploading}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = '';
            setUploading(true);
            onBusy(true);
            setError('');
            try {
              const uploaded = await api.upload(file);
              update((n) => {
                n.editBranch!.references.push({ fileId: uploaded.fileId, role: '', ignore: '' });
              });
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setUploading(false);
              onBusy(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {edit.references.map((r, i) => (
        <fieldset key={`${i}-${r.fileId}`}>
          <legend>
            보조 참조 {i + 1} · 제출 이미지 {i + 2}
          </legend>
          <a href={`/api/images/${r.fileId}`} target="_blank" rel="noreferrer">
            <img
              style={{ maxWidth: '100%', maxHeight: 180 }}
              src={`/api/images/${r.fileId}`}
              alt={`보조 참조 ${i + 1}`}
            />
          </a>
          <label>
            참고할 내용
            <input
              aria-label={`보조 참조 ${i + 1} 역할`}
              value={r.role}
              onChange={(e) =>
                update((n) => {
                  n.editBranch!.references[i].role = e.target.value;
                })
              }
            />
          </label>
          <label>
            가져오지 않을 내용
            <input
              aria-label={`보조 참조 ${i + 1} 제외`}
              value={r.ignore}
              onChange={(e) =>
                update((n) => {
                  n.editBranch!.references[i].ignore = e.target.value;
                })
              }
            />
          </label>
          <button
            disabled={i === 0}
            onClick={() =>
              update((n) => {
                const refs = n.editBranch!.references;
                [refs[i - 1], refs[i]] = [refs[i], refs[i - 1]];
              })
            }
          >
            앞으로
          </button>
          <button
            onClick={() =>
              update((n) => {
                n.editBranch!.references.splice(i, 1);
              })
            }
          >
            보조 참조 {i + 1} 제거
          </button>
        </fieldset>
      ))}
      <label>
        <input
          type="checkbox"
          checked={edit.confirmed}
          onChange={(e) =>
            change((n) => {
              n.editBranch!.confirmed = e.target.checked;
            })
          }
        />
        출발 이미지와 변경·유지 조건, 보조 참조 역할을 확인했습니다
      </label>
    </section>
  );
}
