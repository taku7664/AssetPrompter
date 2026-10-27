import { DatabaseSync } from 'node:sqlite';
import { newWork, workSchema, type Work } from '../src/core/model.ts';
import { presetSchema, type PresetPayload } from '../src/core/presets.ts';

/** 초안을 한 번의 SQL로 갱신하고 다른 창의 변경을 덮어쓰지 않게 합니다. */
export class Store {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS draft (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS works (id TEXT PRIMARY KEY, name TEXT NOT NULL, updatedAt TEXT NOT NULL, data TEXT NOT NULL);',
    );
    this.db.prepare('INSERT OR IGNORE INTO draft VALUES (1, 0, ?)').run(JSON.stringify(newWork()));
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS presets (id TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(id, version));',
    );
  }
  getDraft() {
    const row = this.db.prepare('SELECT revision, data FROM draft WHERE id=1').get()!;
    return { revision: Number(row.revision), work: workSchema.parse(JSON.parse(String(row.data))) };
  }
  putDraft(work: Work, revision: number) {
    const result = this.db
      .prepare('UPDATE draft SET revision=revision+1, data=? WHERE id=1 AND revision=?')
      .run(JSON.stringify(workSchema.parse(work)), revision);
    return result.changes ? revision + 1 : null;
  }
  listWorks() {
    return this.db.prepare('SELECT id, name, updatedAt FROM works ORDER BY updatedAt DESC').all();
  }
  getWork(id: string) {
    const row = this.db.prepare('SELECT data FROM works WHERE id=?').get(id);
    return row ? workSchema.parse(JSON.parse(String(row.data))) : null;
  }
  saveWork(work: Work) {
    const valid = workSchema.parse(work);
    this.db
      .prepare(
        'INSERT INTO works VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, updatedAt=excluded.updatedAt, data=excluded.data',
      )
      .run(valid.id, valid.name, new Date().toISOString(), JSON.stringify(valid));
  }
  close() {
    this.db.close();
  }
  listPresets() {
    return this.db
      .prepare('SELECT data FROM presets ORDER BY rowid DESC')
      .all()
      .map((row) => {
        const { id, name, version, createdAt, payload } = presetSchema.parse(
          JSON.parse(String(row.data)),
        );
        return {
          id,
          name,
          version,
          createdAt,
          tags: payload.tags.length,
          images: payload.images.length,
        };
      });
  }
  getPreset(id: string, version: number) {
    const row = this.db
      .prepare('SELECT data FROM presets WHERE id=? AND version=?')
      .get(id, version);
    return row ? presetSchema.parse(JSON.parse(String(row.data))) : null;
  }
  /** 기존 버전을 덮어쓰지 않으며 다른 창에서 먼저 저장했으면 충돌을 반환합니다. */
  savePreset(id: string, expectedVersion: number, name: string, payload: PresetPayload) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const latest = Number(
        this.db.prepare('SELECT MAX(version) AS version FROM presets WHERE id=?').get(id)
          ?.version ?? 0,
      );
      if (latest !== expectedVersion) {
        this.db.exec('ROLLBACK');
        return null;
      }
      const preset = presetSchema.parse({
        id,
        name,
        version: latest + 1,
        createdAt: new Date().toISOString(),
        payload,
      });
      this.db
        .prepare('INSERT INTO presets VALUES (?, ?, ?)')
        .run(id, preset.version, JSON.stringify(preset));
      this.db.exec('COMMIT');
      return preset;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
