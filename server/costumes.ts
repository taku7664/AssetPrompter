import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { costumeSchema, compileCostume, type Costume } from '../src/core/costume.ts';
import {
  costumeReviewTargets,
  costumeReviewSchema,
  costumeAcceptanceIssues,
  type CostumeRun,
  type CostumeReview,
  type CostumeReviewInput,
} from '../src/core/costume-runs.ts';
import {
  submissionSchema,
  outcomeSchema,
  type CharacterSubmission,
  type CharacterOutcome,
} from '../src/core/character-runs.ts';
import {
  decisionSchema,
  type DecisionInput,
  type CharacterDecision,
} from '../src/core/character-decision.ts';

/** 의상 버전을 별도 저장소에 보존하며 충돌한 저장은 덮어쓰지 않습니다. */
export class CostumeStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS costume_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(id, revision));
      CREATE TABLE IF NOT EXISTS costume_runs (id TEXT PRIMARY KEY, costume_id TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS costume_reviews (run_id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(run_id, revision));
      CREATE TABLE IF NOT EXISTS costume_decisions (run_id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(run_id, revision));`);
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
      ? {
          revision: Number(row.revision),
          latestRevision: Number(
            this.db
              .prepare('SELECT MAX(revision) AS revision FROM costume_versions WHERE id=?')
              .get(id)?.revision,
          ),
          draft: costumeSchema.parse(JSON.parse(String(row.data))),
        }
      : null;
  }
  versions(id: string) {
    return this.db
      .prepare('SELECT revision, name FROM costume_versions WHERE id=? ORDER BY revision DESC')
      .all(id);
  }
  /** 초안의 미완성 연결은 보관하되 제출 전에는 상대 자산·버전의 존재를 확인합니다. */
  exclusionErrors(draft: Costume) {
    return draft.exclusions.flatMap((relation) =>
      this.load(relation.incompatibleAssetId, relation.incompatibleRevision)
        ? []
        : [
            `함께 쓰지 않는 의상 또는 지정 버전을 찾지 못했습니다: ${relation.incompatibleName ?? relation.incompatibleAssetId}${relation.incompatibleRevision ? ` · v${relation.incompatibleRevision}` : ''}`,
          ],
    );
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
  runs(id: string): CostumeRun[] {
    return this.db
      .prepare('SELECT data FROM costume_runs WHERE costume_id=? ORDER BY rowid DESC')
      .all(id)
      .map((row) => JSON.parse(String(row.data)));
  }
  run(id: string): CostumeRun | null {
    const row = this.db.prepare('SELECT data FROM costume_runs WHERE id=?').get(id);
    return row ? JSON.parse(String(row.data)) : null;
  }
  targets(id: string) {
    const run = this.run(id);
    const draft = run && this.load(run.costumeId, run.revision)?.draft;
    return draft ? costumeReviewTargets(draft) : null;
  }
  prepare(id: string, revision: number, files: ReadonlySet<string>, maxCharacters?: number) {
    const saved = this.load(id, revision);
    if (!saved) throw new Error('저장한 의상 버전을 찾지 못했습니다.');
    const output = compileCostume(saved.draft, files, maxCharacters);
    output.errors.push(...this.exclusionErrors(saved.draft));
    output.ok = output.errors.length === 0;
    if (!output.ok) throw new Error(output.errors.join('\n'));
    const latest = new Map<string, CharacterDecision>();
    for (const row of this.db
      .prepare('SELECT data FROM costume_decisions ORDER BY rowid DESC')
      .all()) {
      const decision: CharacterDecision = JSON.parse(String(row.data));
      if (!latest.has(decision.candidateFileId)) latest.set(decision.candidateFileId, decision);
    }
    if (output.images.some((image) => latest.get(image.fileId)?.status === 'rejected'))
      throw new Error('반려한 후보를 참조로 사용할 수 없습니다.');
    const run: CostumeRun = {
      id: randomUUID(),
      costumeId: id,
      revision,
      preparedAt: new Date().toISOString(),
      compilerVersion: 'costume-1',
      prompt: output.prompt,
      promptSha256: createHash('sha256').update(output.prompt).digest('hex'),
      maxCharacters: maxCharacters ?? null,
      images: output.images.map((image) => ({
        number: image.number,
        fileId: image.fileId,
        role: image.useFor,
        ignore: '얼굴·체형·헤어',
      })),
      submission: null,
      outcome: null,
    };
    this.db
      .prepare('INSERT INTO costume_runs VALUES (?, ?, ?)')
      .run(run.id, id, JSON.stringify(run));
    return run;
  }
  private updateRun(id: string, edit: (run: CostumeRun) => void) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const run = this.run(id);
      if (!run) throw new Error('제출 기록을 찾지 못했습니다.');
      edit(run);
      this.db.prepare('UPDATE costume_runs SET data=? WHERE id=?').run(JSON.stringify(run), id);
      this.db.exec('COMMIT');
      return run;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  submit(id: string, input: CharacterSubmission, files: ReadonlySet<string>) {
    const submission = submissionSchema.parse(input);
    if (submission.fileIds.some((file) => !files.has(file)))
      throw new Error('실제 첨부 파일을 찾지 못했습니다.');
    return this.updateRun(id, (run) => {
      if (run.submission) throw new Error('실제 제출은 이미 기록했습니다. 새 시도를 준비하세요.');
      run.submission = {
        ...submission,
        recordedAt: new Date().toISOString(),
        promptSha256: createHash('sha256').update(submission.prompt).digest('hex'),
      };
    });
  }
  outcome(id: string, input: CharacterOutcome, files: ReadonlySet<string>) {
    const outcome = outcomeSchema.parse(input);
    if (outcome.status === 'images' && outcome.fileIds.some((file) => !files.has(file)))
      throw new Error('결과 파일을 찾지 못했습니다.');
    return this.updateRun(id, (run) => {
      if (!run.submission || run.outcome)
        throw new Error('실제 제출이 없거나 결과를 이미 기록했습니다.');
      run.outcome = { ...outcome, recordedAt: new Date().toISOString() };
    });
  }
  reviews(id: string): CostumeReview[] {
    return this.db
      .prepare('SELECT data FROM costume_reviews WHERE run_id=? ORDER BY revision DESC')
      .all(id)
      .map((row) => JSON.parse(String(row.data)));
  }
  decisions(id: string): CharacterDecision[] {
    return this.db
      .prepare('SELECT data FROM costume_decisions WHERE run_id=? ORDER BY revision DESC')
      .all(id)
      .map((row) => JSON.parse(String(row.data)));
  }
  review(id: string, input: CostumeReviewInput, expectedRevision: number) {
    const review = costumeReviewSchema.parse(input);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const run = this.run(id);
      const targets = this.targets(id);
      if (
        run?.outcome?.status !== 'images' ||
        !run.outcome.fileIds.includes(review.candidateFileId) ||
        !targets
      )
        throw new Error('해당 제출의 결과 후보를 선택하세요.');
      if ((this.reviews(id)[0]?.revision ?? 0) !== expectedRevision)
        throw new Error('다른 창에서 검수를 저장했습니다. 다시 여세요.');
      for (const item of review.items)
        if (!targets.some((t) => t.id === item.id && t.target === item.target))
          throw new Error('제출 당시 검수 목표와 다릅니다.');
      const saved: CostumeReview = {
        ...review,
        revision: expectedRevision + 1,
        recordedAt: new Date().toISOString(),
      };
      this.db
        .prepare('INSERT INTO costume_reviews VALUES (?, ?, ?)')
        .run(id, saved.revision, JSON.stringify(saved));
      this.db.exec('COMMIT');
      return saved;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  decide(id: string, input: DecisionInput, expectedRevision: number) {
    const value = decisionSchema.parse(input);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if ((this.decisions(id)[0]?.revision ?? 0) !== expectedRevision)
        throw new Error('다른 창에서 판정을 저장했습니다. 다시 여세요.');
      const review = this.reviews(id)[0];
      const targets = this.targets(id);
      if (!review || !targets || review.revision !== value.reviewRevision)
        throw new Error('최신 검수를 먼저 저장하세요.');
      if (value.status === 'accepted') {
        const issues = costumeAcceptanceIssues(targets, review);
        if (issues.length) throw new Error(`채택할 수 없습니다. ${issues.join('\n')}`);
      }
      const decision: CharacterDecision = {
        ...value,
        revision: expectedRevision + 1,
        candidateFileId: review.candidateFileId,
        recordedAt: new Date().toISOString(),
      };
      this.db
        .prepare('INSERT INTO costume_decisions VALUES (?, ?, ?)')
        .run(id, decision.revision, JSON.stringify(decision));
      this.db.exec('COMMIT');
      return decision;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  retry(id: string) {
    const run = this.run(id);
    const saved = run && this.load(run.costumeId, run.revision);
    if (!saved) throw new Error('제출 당시 의상을 찾지 못했습니다.');
    return {
      ...saved.draft,
      id: randomUUID(),
      name: `${saved.draft.name} · 재시도`,
      retryOf: id,
      basedOn: { costumeId: saved.draft.id, revision: saved.revision },
    };
  }
}
