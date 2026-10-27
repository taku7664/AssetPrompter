import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { sceneSchema } from '../src/core/scene.ts';
import { sceneSubmissionSchema, type SceneRun } from '../src/core/scene-runs.ts';
import { outcomeSchema } from '../src/core/character-runs.ts';
import { compileScene } from './scene-compiler.ts';

/** 조합 버전과 준비·실제 제출·결과를 보관하며 원본 자산을 수정하지 않습니다. */
export class SceneStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS scene_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(id, revision));
      CREATE TABLE IF NOT EXISTS scene_runs (id TEXT PRIMARY KEY, scene_id TEXT NOT NULL, data TEXT NOT NULL);`);
  }
  list() {
    return this.db
      .prepare(
        `SELECT id, revision, name FROM scene_versions
      WHERE (id, revision) IN (SELECT id, MAX(revision) FROM scene_versions GROUP BY id) ORDER BY rowid DESC`,
      )
      .all();
  }
  load(id: string, revision?: number) {
    const row =
      revision === undefined
        ? this.db
            .prepare(
              'SELECT revision, data FROM scene_versions WHERE id=? ORDER BY revision DESC LIMIT 1',
            )
            .get(id)
        : this.db
            .prepare('SELECT revision, data FROM scene_versions WHERE id=? AND revision=?')
            .get(id, revision);
    if (!row) return null;
    const latest = this.db
      .prepare('SELECT MAX(revision) AS revision FROM scene_versions WHERE id=?')
      .get(id);
    return {
      revision: Number(row.revision),
      latestRevision: Number(latest?.revision),
      draft: sceneSchema.parse(JSON.parse(String(row.data))),
    };
  }
  versions(id: string) {
    return this.db
      .prepare('SELECT revision, name FROM scene_versions WHERE id=? ORDER BY revision DESC')
      .all(id);
  }
  /** 기준 버전이 바뀌면 null을 반환하고 편집 내용을 덮어쓰지 않습니다. */
  save(input: unknown, expectedRevision: number) {
    const draft = sceneSchema.parse(input);
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0)
      throw new Error('기준 버전이 올바르지 않습니다.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const latest = this.load(draft.id)?.revision ?? 0;
      if (latest !== expectedRevision) {
        this.db.exec('ROLLBACK');
        return null;
      }
      const revision = latest + 1;
      this.db
        .prepare('INSERT INTO scene_versions VALUES (?, ?, ?, ?)')
        .run(draft.id, revision, draft.name, JSON.stringify(draft));
      this.db.exec('COMMIT');
      return { revision, draft };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  run(id: string): SceneRun | null {
    const row = this.db.prepare('SELECT data FROM scene_runs WHERE id=?').get(id);
    return row ? JSON.parse(String(row.data)) : null;
  }
  runs(sceneId: string): SceneRun[] {
    return this.db
      .prepare('SELECT data FROM scene_runs WHERE scene_id=? ORDER BY rowid DESC')
      .all(sceneId)
      .map((row) => JSON.parse(String(row.data)));
  }
  /** 저장한 선택을 다시 검증하고 제출 당시 문구·이미지·분량을 고정합니다. */
  prepare(
    id: string,
    revision: number,
    stores: Parameters<typeof compileScene>[1],
    files: ReadonlySet<string>,
  ) {
    const saved = this.load(id, revision);
    if (!saved) throw new Error('저장한 조합 버전을 찾지 못했습니다.');
    const output = compileScene(saved.draft, stores, files);
    if (!output.ok) throw new Error(output.errors.join('\n'));
    const run: SceneRun = {
      id: randomUUID(),
      sceneId: id,
      revision,
      snapshot: saved.draft,
      preparedAt: new Date().toISOString(),
      compilerVersion: 'scene-1',
      prompt: output.prompt,
      promptSha256: createHash('sha256').update(output.prompt).digest('hex'),
      images: output.images,
      report: output.report,
      maxCharacters: saved.draft.maxCharacters ?? null,
      submission: null,
      outcome: null,
    };
    this.db.prepare('INSERT INTO scene_runs VALUES (?, ?, ?)').run(run.id, id, JSON.stringify(run));
    return run;
  }
  private updateRun(id: string, edit: (run: SceneRun) => void) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const run = this.run(id);
      if (!run) throw new Error('조합 제출 기록을 찾지 못했습니다.');
      edit(run);
      this.db.prepare('UPDATE scene_runs SET data=? WHERE id=?').run(JSON.stringify(run), id);
      this.db.exec('COMMIT');
      return run;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  submit(id: string, input: unknown, files: ReadonlySet<string>) {
    const value = sceneSubmissionSchema.parse(input);
    if (value.fileIds.some((file) => !files.has(file)))
      throw new Error('실제 첨부 파일을 찾지 못했습니다.');
    return this.updateRun(id, (run) => {
      if (run.submission) throw new Error('실제 제출은 이미 기록했습니다. 새 시도를 준비하세요.');
      run.submission = {
        ...value,
        promptSha256: createHash('sha256').update(value.prompt).digest('hex'),
        recordedAt: new Date().toISOString(),
      };
    });
  }
  outcome(id: string, input: unknown, files: ReadonlySet<string>) {
    const value = outcomeSchema.parse(input);
    if (value.status === 'images' && value.fileIds.some((file) => !files.has(file)))
      throw new Error('결과 파일을 찾지 못했습니다.');
    return this.updateRun(id, (run) => {
      if (!run.submission) throw new Error('실제 제출을 먼저 기록하세요.');
      if (run.outcome) throw new Error('결과는 이미 기록했습니다. 새 시도를 준비하세요.');
      run.outcome = { ...value, recordedAt: new Date().toISOString() };
    });
  }
  retry(id: string) {
    const run = this.run(id);
    if (!run) throw new Error('조합 제출 기록을 찾지 못했습니다.');
    return {
      ...run.snapshot,
      id: randomUUID(),
      name: `${run.snapshot.name} · 재시도`,
      basedOn: { sceneId: run.sceneId, revision: run.revision },
      retryOf: id,
    };
  }
  close() {
    this.db.close();
  }
}
