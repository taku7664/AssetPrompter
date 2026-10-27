import { DatabaseSync } from 'node:sqlite';
import {
  characterProductionSchema,
  type CharacterProduction,
} from '../src/core/character-production.ts';

/** 새 캐릭터 작업은 별도 DB에 저장합니다. 이전 저장본은 변경하지 않습니다. */
export class CharacterStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS character_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
        saved_at TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(id, revision)
      );`);
  }
  list() {
    return this.db
      .prepare(
        `SELECT v.id, v.revision, v.name, v.saved_at AS savedAt
      FROM character_versions v JOIN (SELECT id, MAX(revision) AS revision FROM character_versions GROUP BY id) latest
      ON v.id=latest.id AND v.revision=latest.revision ORDER BY v.saved_at DESC, v.id`,
      )
      .all();
  }
  load(id: string, revision?: number) {
    const row =
      revision === undefined
        ? this.db
            .prepare(
              'SELECT revision, data FROM character_versions WHERE id=? ORDER BY revision DESC LIMIT 1',
            )
            .get(id)
        : this.db
            .prepare('SELECT revision, data FROM character_versions WHERE id=? AND revision=?')
            .get(id, revision);
    return row
      ? {
          revision: Number(row.revision),
          latestRevision: Number(
            this.db
              .prepare('SELECT MAX(revision) AS revision FROM character_versions WHERE id=?')
              .get(id)?.revision,
          ),
          draft: characterProductionSchema.parse(JSON.parse(String(row.data))),
        }
      : null;
  }
  versions(id: string) {
    return this.db
      .prepare(
        'SELECT revision, name, saved_at AS savedAt FROM character_versions WHERE id=? ORDER BY revision DESC',
      )
      .all(id);
  }
  /** expectedRevision이 최신과 다르면 null을 반환해 다른 창의 저장을 덮어쓰지 않습니다. */
  save(input: CharacterProduction, expectedRevision: number) {
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0)
      throw new Error('저장 버전이 올바르지 않습니다.');
    const draft = characterProductionSchema.parse(input);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const latest = Number(
        this.db
          .prepare('SELECT MAX(revision) AS revision FROM character_versions WHERE id=?')
          .get(draft.character.id)?.revision ?? 0,
      );
      if (latest !== expectedRevision) {
        this.db.exec('ROLLBACK');
        return null;
      }
      const revision = latest + 1;
      this.db
        .prepare('INSERT INTO character_versions VALUES (?, ?, ?, ?, ?)')
        .run(
          draft.character.id,
          revision,
          draft.character.name,
          new Date().toISOString(),
          JSON.stringify(draft),
        );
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
