import { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { z } from 'zod';
import { compileTurnaround, turnaroundSchema } from '../src/core/turnaround.ts';
import type { ImageStore } from './images.ts';

/** 기본 4면도 작업을 새 버전으로 보관합니다. 미완성 초안도 저장할 수 있습니다. */
export class TurnaroundStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS turnaround_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL, saved_at TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(id, revision));`);
  }
  list() {
    return this.db
      .prepare(
        `SELECT id, name, revision, saved_at AS savedAt FROM turnaround_versions
      WHERE (id, revision) IN (SELECT id, MAX(revision) FROM turnaround_versions GROUP BY id)
      ORDER BY rowid DESC`,
      )
      .all();
  }
  versions(id: string) {
    return this.db
      .prepare(
        'SELECT revision, name, saved_at AS savedAt FROM turnaround_versions WHERE id=? ORDER BY revision DESC',
      )
      .all(id);
  }
  load(id: string, revision?: number) {
    const row =
      revision === undefined
        ? this.db
            .prepare(
              'SELECT revision, data FROM turnaround_versions WHERE id=? ORDER BY revision DESC LIMIT 1',
            )
            .get(id)
        : this.db
            .prepare('SELECT revision, data FROM turnaround_versions WHERE id=? AND revision=?')
            .get(id, revision);
    if (!row) return null;
    const latest = this.db
      .prepare('SELECT MAX(revision) AS revision FROM turnaround_versions WHERE id=?')
      .get(id);
    return {
      revision: Number(row.revision),
      latestRevision: Number(latest?.revision),
      draft: turnaroundSchema.parse(JSON.parse(String(row.data))),
    };
  }
  /** 기준 버전이 달라졌으면 null을 반환하고 저장하지 않습니다. 잘못된 형식은 예외를 냅니다. */
  save(input: unknown, expectedRevision: number) {
    const draft = turnaroundSchema.parse(input);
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
        .prepare('INSERT INTO turnaround_versions VALUES (?, ?, ?, ?, ?)')
        .run(draft.id, revision, draft.name, new Date().toISOString(), JSON.stringify(draft));
      this.db.exec('COMMIT');
      return { revision, latestRevision: revision, draft };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  close() {
    this.db.close();
  }
}

export function turnaroundRoutes(store: TurnaroundStore, images?: ImageStore) {
  const router = Router();
  router.get('/turnarounds', (_req, res) => res.json(store.list()));
  router.get('/turnarounds/:id/versions', (req, res) => res.json(store.versions(req.params.id)));
  router.get('/turnarounds/:id', (req, res) => {
    const revision =
      req.query.revision === undefined
        ? undefined
        : z.coerce.number().int().positive().parse(req.query.revision);
    const saved = store.load(req.params.id, revision);
    res.status(saved ? 200 : 404).json(saved ?? { error: '저장한 4면도 작업을 찾지 못했습니다.' });
  });
  router.post('/turnarounds', (req, res) => {
    const { draft, revision } = z
      .object({ draft: turnaroundSchema, revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    const saved = store.save(draft, revision);
    res.status(saved ? 201 : 409).json(
      saved ?? {
        error: '다른 창에서 저장했습니다. 현재 편집을 사본으로 저장하거나 최신 버전을 다시 여세요.',
      },
    );
  });
  router.post('/turnaround-preview', (req, res) => {
    const { draft, maxCharacters } = z
      .object({ draft: turnaroundSchema, maxCharacters: z.number().int().positive().optional() })
      .strict()
      .parse(req.body);
    const files = new Set(
      draft.references.filter((r) => images?.path(r.fileId)).map((r) => r.fileId),
    );
    res.json(compileTurnaround(draft, files, maxCharacters));
  });
  return router;
}
