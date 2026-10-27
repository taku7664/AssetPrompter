import { DatabaseSync } from 'node:sqlite';
import { costumeSchema, type Costume } from '../src/core/costume.ts';

/** 의상 버전을 별도 저장소에 보존하며 충돌한 저장은 덮어쓰지 않습니다. */
export class CostumeStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS costume_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(id, revision));`);
  }
  list() {
    return this.db
      .prepare(
        'SELECT id, name, revision FROM costume_versions WHERE (id, revision) IN (SELECT id, MAX(revision) FROM costume_versions GROUP BY id) ORDER BY rowid DESC',
      )
      .all();
  }
  load(id: string, revision?: number) {
    const row =
      revision === undefined
        ? this.db
            .prepare(
              'SELECT revision, data FROM costume_versions WHERE id=? ORDER BY revision DESC LIMIT 1',
            )
            .get(id)
        : this.db
            .prepare('SELECT revision, data FROM costume_versions WHERE id=? AND revision=?')
            .get(id, revision);
    return row
      ? { revision: Number(row.revision), draft: costumeSchema.parse(JSON.parse(String(row.data))) }
      : null;
  }
  save(input: Costume, expectedRevision: number) {
    const draft = costumeSchema.parse(input);
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0)
      throw new Error('저장 버전이 올바르지 않습니다.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const latest = this.load(draft.id)?.revision ?? 0;
      if (latest !== expectedRevision) {
        this.db.exec('ROLLBACK');
        return null;
      }
      const revision = latest + 1;
      this.db
        .prepare('INSERT INTO costume_versions VALUES (?, ?, ?, ?)')
        .run(draft.id, revision, draft.name, JSON.stringify(draft));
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
