import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { compileCharacterProduction } from '../src/core/character-production.ts';
import {
  submissionSchema,
  outcomeSchema,
  type CharacterOutcome,
  type CharacterRun,
  type CharacterSubmission,
} from '../src/core/character-runs.ts';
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
      );
      CREATE TABLE IF NOT EXISTS character_runs (
        id TEXT PRIMARY KEY, character_id TEXT NOT NULL, revision INTEGER NOT NULL, prepared TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS character_submissions (
        run_id TEXT PRIMARY KEY REFERENCES character_runs(id), data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS character_outcomes (
        run_id TEXT PRIMARY KEY REFERENCES character_submissions(run_id), data TEXT NOT NULL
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
  /** 저장한 버전으로 제출 준비 기록을 만듭니다. 외부 서비스에 보냈다고 처리하지 않습니다. */
  prepareRun(
    characterId: string,
    revision: number,
    availableFileIds: ReadonlySet<string>,
    maxCharacters?: number,
  ) {
    const saved = this.load(characterId, revision);
    if (!saved) return { error: '지정한 저장 버전을 찾지 못했습니다.' };
    const output = compileCharacterProduction(saved.draft, availableFileIds, maxCharacters);
    if (!output.ok) return { error: output.errors.join('\n') };
    const run: CharacterRun = {
      id: randomUUID(),
      characterId,
      revision,
      preparedAt: new Date().toISOString(),
      compilerVersion: 'character-production-1',
      prompt: output.prompt,
      promptSha256: createHash('sha256').update(output.prompt).digest('hex'),
      maxCharacters: maxCharacters ?? null,
      images: output.images.map((i) => ({
        number: i.number,
        fileId: i.fileId,
        role: i.role,
        ignore: i.ignore,
      })),
      submission: null,
      outcome: null,
    };
    this.db
      .prepare('INSERT INTO character_runs VALUES (?, ?, ?, ?)')
      .run(run.id, characterId, revision, JSON.stringify(run));
    return { run };
  }
  runs(characterId: string): CharacterRun[] {
    return this.db
      .prepare(
        'SELECT r.prepared, s.data AS submission, o.data AS outcome FROM character_runs r LEFT JOIN character_submissions s ON s.run_id=r.id LEFT JOIN character_outcomes o ON o.run_id=r.id WHERE r.character_id=? ORDER BY r.rowid DESC',
      )
      .all(characterId)
      .map((row) => ({
        ...JSON.parse(String(row.prepared)),
        submission: row.submission ? JSON.parse(String(row.submission)) : null,
        outcome: row.outcome ? JSON.parse(String(row.outcome)) : null,
      }));
  }
  recordSubmission(
    runId: string,
    input: CharacterSubmission,
    availableFileIds: ReadonlySet<string>,
  ) {
    const value = submissionSchema.parse(input);
    if (!this.db.prepare('SELECT id FROM character_runs WHERE id=?').get(runId))
      return { error: '제출 준비 기록을 찾지 못했습니다.' };
    if (value.fileIds.some((id) => !availableFileIds.has(id)))
      return { error: '실제 제출 목록의 이미지 파일을 찾지 못했습니다.' };
    const submission = {
      ...value,
      recordedAt: new Date().toISOString(),
      promptSha256: createHash('sha256').update(value.prompt).digest('hex'),
    };
    const result = this.db
      .prepare('INSERT OR IGNORE INTO character_submissions VALUES (?, ?)')
      .run(runId, JSON.stringify(submission));
    if (!result.changes)
      return { error: '이미 제출을 기록했습니다. 기존 기록을 덮어쓰지 않습니다.' };
    return { submission };
  }
  /** 결과 등록은 기준 이미지 채택이나 검수 통과를 뜻하지 않습니다. */
  recordOutcome(runId: string, input: CharacterOutcome, availableFileIds: ReadonlySet<string>) {
    const value = outcomeSchema.parse(input);
    if (!this.db.prepare('SELECT run_id FROM character_submissions WHERE run_id=?').get(runId))
      return { error: '실제 제출 내용을 먼저 기록하세요.' };
    if (value.status === 'images' && value.fileIds.some((id) => !availableFileIds.has(id)))
      return { error: '결과 이미지 파일을 찾지 못했습니다.' };
    const outcome = { ...value, recordedAt: new Date().toISOString() };
    const result = this.db
      .prepare('INSERT OR IGNORE INTO character_outcomes VALUES (?, ?)')
      .run(runId, JSON.stringify(outcome));
    if (!result.changes)
      return { error: '이미 결과를 기록했습니다. 기존 기록을 덮어쓰지 않습니다.' };
    return { outcome };
  }
}
