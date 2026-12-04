import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import {
  acceptanceIssues,
  decisionSchema,
  type DecisionInput,
  type CharacterDecision,
} from '../src/core/character-decision.ts';
import { characterReviewTargets } from '../src/core/character-review-targets.ts';
import {
  characterReviewSchema,
  type CharacterReview,
  type CharacterReviewInput,
} from '../src/core/character-review.ts';
import { compileCharacterProduction } from '../src/core/character-production.ts';
import type { CharacterViewCrop } from '../src/core/character-view-crops.ts';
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
      );
      CREATE TABLE IF NOT EXISTS character_reviews (
        run_id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(run_id, revision)
      );
      CREATE TABLE IF NOT EXISTS character_decisions (
        run_id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(run_id, revision)
      );
      CREATE TABLE IF NOT EXISTS character_view_crops (
        run_id TEXT NOT NULL, view TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(run_id, view)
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
    if (this.rejectedReferences(output.images.map((i) => i.fileId)).length)
      return {
        error:
          '반려한 후보가 참조에 포함돼 있습니다. 원본 또는 사용하기로 검수한 자료를 선택하세요.',
      };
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
  reviews(runId: string): CharacterReview[] {
    return this.db
      .prepare('SELECT data FROM character_reviews WHERE run_id=? ORDER BY revision DESC')
      .all(runId)
      .map((row) => JSON.parse(String(row.data)));
  }
  decisions(runId: string): CharacterDecision[] {
    return this.db
      .prepare('SELECT data FROM character_decisions WHERE run_id=? ORDER BY revision DESC')
      .all(runId)
      .map((row) => JSON.parse(String(row.data)));
  }
  private rejectedReferences(fileIds: string[]) {
    const latest = new Map<string, CharacterDecision>();
    for (const row of this.db
      .prepare('SELECT data FROM character_decisions ORDER BY rowid DESC')
      .all()) {
      const decision: CharacterDecision = JSON.parse(String(row.data));
      if (!latest.has(decision.candidateFileId)) latest.set(decision.candidateFileId, decision);
    }
    return fileIds.filter((id) => latest.get(id)?.status === 'rejected');
  }
  /** 결과 이미지와 제출 당시 시점 순서입니다. 결과가 없으면 자를 수 없습니다. */
  viewCropSources(runId: string) {
    const saved = this.runDraft(runId);
    const row = this.db.prepare('SELECT data FROM character_outcomes WHERE run_id=?').get(runId);
    if (!saved || !row) return null;
    const outcome = JSON.parse(String(row.data)) as CharacterOutcome;
    return {
      views: saved.draft.views,
      fileIds: outcome.status === 'images' ? outcome.fileIds : [],
    };
  }
  viewCrops(runId: string): CharacterViewCrop[] {
    return this.db
      .prepare('SELECT data FROM character_view_crops WHERE run_id=? ORDER BY rowid')
      .all(runId)
      .map((row) => JSON.parse(String(row.data)));
  }
  /** 같은 시점을 다시 자르면 조각만 바꿉니다. 결과 이미지와 검수 기록은 건드리지 않습니다. */
  saveViewCrop(runId: string, crop: Omit<CharacterViewCrop, 'recordedAt'>) {
    const sources = this.viewCropSources(runId);
    if (!sources) return { error: '결과 이미지를 등록한 제출 기록을 찾지 못했습니다.' };
    if (!sources.fileIds.includes(crop.sourceFileId))
      return { error: '이 제출의 결과 이미지가 아닙니다.' };
    if (!(sources.views as readonly string[]).includes(crop.view))
      return { error: '이 제출에 없는 시점입니다.' };
    const value: CharacterViewCrop = { ...crop, recordedAt: new Date().toISOString() };
    this.db
      .prepare('INSERT OR REPLACE INTO character_view_crops VALUES (?, ?, ?)')
      .run(runId, crop.view, JSON.stringify(value));
    return { crop: value };
  }
  runDraft(runId: string) {
    const row = this.db
      .prepare('SELECT character_id, revision FROM character_runs WHERE id=?')
      .get(runId);
    return row ? this.load(String(row.character_id), Number(row.revision)) : null;
  }
  /** 제출 당시 버전을 새 편집 작업으로 복사하며 결과 후보는 자동 첨부하지 않습니다. */
  retryDraft(runId: string) {
    const saved = this.runDraft(runId);
    if (!saved) return null;
    const draft = structuredClone(saved.draft);
    draft.basedOn = { characterId: draft.character.id, revision: saved.revision };
    draft.retryOf = runId;
    draft.character.id = randomUUID();
    draft.character.name += ' · 재시도';
    return draft;
  }
  saveDecision(runId: string, input: DecisionInput, expectedRevision: number) {
    const value = decisionSchema.parse(input);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const latest = this.decisions(runId)[0];
      if ((latest?.revision ?? 0) !== expectedRevision)
        throw new Error('다른 창에서 판정을 저장했습니다. 다시 열어 확인하세요.');
      const review = this.reviews(runId)[0];
      const saved = this.runDraft(runId);
      if (!review || !saved || review.revision !== value.reviewRevision)
        throw new Error('최신 검수를 먼저 저장하고 다시 확인하세요.');
      if (value.status === 'accepted') {
        const issues = acceptanceIssues(saved.draft, review);
        if (issues.length) throw new Error(`채택할 수 없습니다. ${issues.join(' / ')}`);
      }
      const decision: CharacterDecision = {
        ...value,
        revision: (latest?.revision ?? 0) + 1,
        candidateFileId: review.candidateFileId,
        recordedAt: new Date().toISOString(),
      };
      this.db
        .prepare('INSERT INTO character_decisions VALUES (?, ?, ?)')
        .run(runId, decision.revision, JSON.stringify(decision));
      this.db.exec('COMMIT');
      return { decision };
    } catch (error) {
      this.db.exec('ROLLBACK');
      return { error: (error as Error).message };
    }
  }
  reviewTargets(runId: string) {
    const row = this.db
      .prepare('SELECT character_id, revision FROM character_runs WHERE id=?')
      .get(runId);
    const saved = row ? this.load(String(row.character_id), Number(row.revision)) : null;
    return saved ? characterReviewTargets(saved.draft) : null;
  }
  /** 검수 대상은 해당 제출의 참조·결과 파일로 제한하고 판정 수정도 새 버전으로 남깁니다. */
  saveReview(runId: string, input: CharacterReviewInput, expectedRevision: number) {
    const review = characterReviewSchema.parse(input);
    const targets = this.reviewTargets(runId);
    if (!targets) return { error: '제출 당시 작업 버전을 찾지 못했습니다.' };
    for (const item of review.items) {
      if (!item.requirementId) continue;
      const target = targets.find((t) => t.id === item.requirementId);
      if (!target || target.target !== item.target)
        return { error: '연결한 목표가 제출 당시 조건과 다릅니다. 원래 목표를 유지하세요.' };
    }
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0)
      return { error: '검수 버전이 올바르지 않습니다.' };
    const row = this.db
      .prepare(
        'SELECT s.data AS submission, o.data AS outcome FROM character_submissions s JOIN character_outcomes o ON o.run_id=s.run_id WHERE s.run_id=?',
      )
      .get(runId);
    if (!row) return { error: '제출과 결과 이미지를 먼저 기록하세요.' };
    const submission = JSON.parse(String(row.submission));
    const outcome = JSON.parse(String(row.outcome));
    if (outcome.status !== 'images' || !outcome.fileIds.includes(review.candidateFileId))
      return { error: '이 제출의 결과 이미지가 아닙니다.' };
    if (review.referenceFileIds.some((id) => !submission.fileIds.includes(id)))
      return { error: '실제 제출한 참조 이미지를 선택하세요.' };
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const latest = Number(
        this.db
          .prepare('SELECT MAX(revision) AS revision FROM character_reviews WHERE run_id=?')
          .get(runId)?.revision ?? 0,
      );
      if (latest !== expectedRevision) {
        this.db.exec('ROLLBACK');
        return { error: '다른 창에서 검수를 저장했습니다. 다시 열어 최신 기록을 확인하세요.' };
      }
      const saved: CharacterReview = {
        ...review,
        revision: latest + 1,
        recordedAt: new Date().toISOString(),
      };
      this.db
        .prepare('INSERT INTO character_reviews VALUES (?, ?, ?)')
        .run(runId, saved.revision, JSON.stringify(saved));
      this.db.exec('COMMIT');
      return { review: saved };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
