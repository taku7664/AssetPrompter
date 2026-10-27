import { DatabaseSync } from 'node:sqlite';
import { weightedGuideSchema } from '../src/core/weighted-guide.ts';

/** 원문을 새 버전으로 보관합니다. 문법이 미완성인 초안도 저장할 수 있습니다. */
export class WeightedGuideStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS weighted_guide_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(id, revision));`);
  }
  list() {
    return this.db
      .prepare(
        `SELECT id, name, kind, revision FROM weighted_guide_versions
      WHERE (id, revision) IN (SELECT id, MAX(revision) FROM weighted_guide_versions GROUP BY id)
      ORDER BY rowid DESC`,
      )
      .all();
  }
  load(id: string, revision?: number) {
    const row =
      revision === undefined
        ? this.db
            .prepare(
              'SELECT revision, data FROM weighted_guide_versions WHERE id=? ORDER BY revision DESC LIMIT 1',
            )
            .get(id)
        : this.db
            .prepare('SELECT revision, data FROM weighted_guide_versions WHERE id=? AND revision=?')
            .get(id, revision);
    if (!row) return null;
    const latest = this.db
      .prepare('SELECT MAX(revision) AS revision FROM weighted_guide_versions WHERE id=?')
      .get(id);
    return {
      revision: Number(row.revision),
      latestRevision: Number(latest?.revision),
      draft: weightedGuideSchema.parse(JSON.parse(String(row.data))),
    };
  }
  versions(id: string) {
    return this.db
      .prepare(
        'SELECT revision, name, kind FROM weighted_guide_versions WHERE id=? ORDER BY revision DESC',
      )
      .all(id);
  }
  /** 기준 버전이 달라졌으면 null을 반환하고 저장하지 않습니다. 잘못된 형식은 예외를 냅니다. */
  save(input: unknown, expectedRevision: number) {
    const draft = weightedGuideSchema.parse(input);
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
        .prepare('INSERT INTO weighted_guide_versions VALUES (?, ?, ?, ?, ?)')
        .run(draft.id, revision, draft.name, draft.kind, JSON.stringify(draft));
      this.db.exec('COMMIT');
      return { revision, draft };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  close() {
    this.db.close();
  }
}
