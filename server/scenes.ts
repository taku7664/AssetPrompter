import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { sceneSchema } from '../src/core/scene.ts';
import { sceneSubmissionSchema, type SceneRun } from '../src/core/scene-runs.ts';
import { outcomeSchema } from '../src/core/character-runs.ts';
import { compileScene } from './scene-compiler.ts';
import {
  sceneReviewSchema,
  type SavedSceneReview,
  type SceneSupportingCandidate,
} from '../src/core/scene-review.ts';
import {
  sceneAcceptanceIssues,
  sceneDecisionSchema,
  type SceneDecision,
} from '../src/core/scene-decision.ts';

/** 조합 버전과 준비·실제 제출·결과를 보관하며 원본 자산을 수정하지 않습니다. */
export class SceneStore {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS scene_versions (
        id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY(id, revision));
      CREATE TABLE IF NOT EXISTS scene_runs (id TEXT PRIMARY KEY, scene_id TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS scene_reviews (
        run_id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(run_id, revision));
      CREATE TABLE IF NOT EXISTS scene_decisions (
        run_id TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(run_id, revision));`);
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
    const output = compileScene(saved.draft, { ...stores, scenes: this }, files);
    if (!output.ok) throw new Error(output.errors.join('\n'));
    const run: SceneRun = {
      id: randomUUID(),
      sceneId: id,
      revision,
      snapshot: saved.draft,
      preparedAt: new Date().toISOString(),
      compilerVersion: saved.draft.editBranch ? 'scene-edit-2' : 'scene-4',
      prompt: output.prompt,
      promptSha256: createHash('sha256').update(output.prompt).digest('hex'),
      images: output.images,
      report: output.report,
      ...('sourceMap' in output ? { sourceMap: output.sourceMap } : {}),
      reviewTargets: output.reviewTargets,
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
  retry(id: string, reviewRevision?: number) {
    const run = this.run(id);
    if (!run) throw new Error('조합 제출 기록을 찾지 못했습니다.');
    const review =
      reviewRevision === undefined
        ? undefined
        : this.reviews(id).find((r) => r.revision === reviewRevision);
    if (reviewRevision !== undefined && !review)
      throw new Error('선택한 검수 버전을 찾지 못했습니다.');
    const followups =
      review?.items
        .filter((i) => i.nextChange.trim())
        .map((i) => ({
          id: randomUUID(),
          runId: id,
          reviewRevision: review.revision,
          targetId: i.targetId,
          instruction: i.nextChange,
          included: false,
        })) ?? [];
    return {
      ...run.snapshot,
      id: randomUUID(),
      name: `${run.snapshot.name} · 재시도`,
      basedOn: { sceneId: run.sceneId, revision: run.revision },
      retryOf: id,
      ...(followups.length
        ? { reviewFollowups: [...(run.snapshot.reviewFollowups ?? []), ...followups] }
        : {}),
    };
  }
  /** 선택한 결과만 편집 출발점으로 지정합니다. 원래 제출·판정은 수정하지 않습니다. */
  branch(id: string, candidateFileId: string) {
    const run = this.run(id);
    if (
      !run?.submission ||
      run.outcome?.status !== 'images' ||
      !run.outcome.fileIds.includes(candidateFileId)
    )
      throw new Error('해당 제출의 결과 이미지를 선택하세요.');
    return sceneSchema.parse({
      schemaVersion: 1,
      id: randomUUID(),
      name: `${run.snapshot.name} · 결과 편집`,
      goal: '',
      subjects: run.snapshot.subjects,
      assets: [],
      guides: [],
      relations: [],
      basedOn: { sceneId: run.sceneId, revision: run.revision },
      retryOf: id,
      editBranch: { runId: id, candidateFileId, preserve: '', confirmed: false, references: [] },
    });
  }
  reviews(id: string): SavedSceneReview[] {
    return this.db
      .prepare('SELECT data FROM scene_reviews WHERE run_id=? ORDER BY revision DESC')
      .all(id)
      .map((row) => JSON.parse(String(row.data)));
  }
  /** 원래 결과에서 직접 시작했고 실제 제출이 일치하는 보조 결과만 검수 후보로 보여 줍니다. */
  supportingCandidates(id: string): SceneSupportingCandidate[] {
    const parent = this.run(id);
    const parentOutcome = parent?.outcome;
    if (parentOutcome?.status !== 'images') return [];
    return this.db
      .prepare('SELECT data FROM scene_runs ORDER BY rowid DESC')
      .all()
      .flatMap((row): SceneSupportingCandidate[] => {
        const run = JSON.parse(String(row.data)) as SceneRun;
        const branch = run.snapshot.editBranch;
        if (
          branch?.runId !== id ||
          !parentOutcome.fileIds.includes(branch.candidateFileId) ||
          !run.submission ||
          run.outcome?.status !== 'images' ||
          run.submission.prompt !== run.prompt ||
          run.submission.promptSha256 !== run.promptSha256 ||
          run.submission.fileIds.length !== run.images.length ||
          run.submission.fileIds.some((fileId, index) => fileId !== run.images[index].fileId)
        )
          return [];
        return run.outcome.fileIds.map((candidateFileId) => ({
          runId: run.id,
          candidateFileId,
          parentCandidateFileId: branch.candidateFileId,
          sceneName: run.snapshot.name,
          preparedAt: run.preparedAt,
        }));
      });
  }
  decisions(id: string): SceneDecision[] {
    return this.db
      .prepare('SELECT data FROM scene_decisions WHERE run_id=? ORDER BY revision DESC')
      .all(id)
      .map((row) => JSON.parse(String(row.data)));
  }
  /** 최신 검수에 묶어 결과 판정을 새 이력으로 남깁니다. 채택은 원래 요청과 모든 항목의 일치를 요구합니다. */
  decide(id: string, input: unknown, expectedRevision: number) {
    const value = sceneDecisionSchema.parse(input);
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0)
      throw new Error('판정 기준 버전이 올바르지 않습니다.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const run = this.run(id);
      if (!run) throw new Error('조합 제출 기록을 찾지 못했습니다.');
      const latest = this.decisions(id)[0];
      if ((latest?.revision ?? 0) !== expectedRevision)
        throw new Error('다른 창에서 판정을 저장했습니다. 최신 판정을 확인하세요.');
      const review = this.reviews(id)[0];
      if (!review || review.revision !== value.reviewRevision)
        throw new Error('최신 검수를 먼저 저장하고 다시 확인하세요.');
      if (value.status === 'accepted') {
        const issues = sceneAcceptanceIssues(run, review);
        if (issues.length) throw new Error(`채택할 수 없습니다. ${issues.join(' / ')}`);
      }
      const decision: SceneDecision = {
        ...value,
        revision: (latest?.revision ?? 0) + 1,
        candidateFileId: review.candidateFileId,
        recordedAt: new Date().toISOString(),
      };
      this.db
        .prepare('INSERT INTO scene_decisions VALUES (?, ?, ?)')
        .run(id, decision.revision, JSON.stringify(decision));
      this.db.exec('COMMIT');
      return decision;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  /** 고정된 검수 목표에 관찰만 연결합니다. 다른 창의 검수를 덮어쓰지 않고 새 버전을 남깁니다. */
  review(id: string, input: unknown, expectedRevision: number, files: ReadonlySet<string>) {
    const value = sceneReviewSchema.parse(input);
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0)
      throw new Error('검수 기준 버전이 올바르지 않습니다.');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const run = this.run(id);
      if (!run?.reviewTargets?.length)
        throw new Error(
          '이 기록에는 고정된 항목별 검수 목표가 없습니다. 기존 기록은 유지하고 새 제출을 준비하세요.',
        );
      if (
        !run.submission ||
        run.outcome?.status !== 'images' ||
        !run.outcome.fileIds.includes(value.candidateFileId)
      )
        throw new Error('해당 제출의 결과 후보만 검수할 수 있습니다.');
      const references = new Set([...run.images.map((i) => i.fileId), ...run.submission.fileIds]);
      if (
        new Set(value.referenceFileIds).size !== value.referenceFileIds.length ||
        value.referenceFileIds.some((file) => !references.has(file))
      )
        throw new Error('준비 당시 또는 실제 제출한 참조만 중복 없이 선택하세요.');
      if ([value.candidateFileId, ...value.referenceFileIds].some((file) => !files.has(file)))
        throw new Error('검수할 후보 또는 참조 파일을 찾지 못했습니다.');
      const comparisonFiles = new Set([value.candidateFileId, ...value.referenceFileIds]);
      if (
        new Set(value.comparisonFrames?.map((f) => f.fileId)).size !==
          (value.comparisonFrames?.length ?? 0) ||
        value.comparisonFrames?.some((f) => !comparisonFiles.has(f.fileId))
      )
        throw new Error('표시 높이 설정은 선택한 비교 이미지마다 하나씩만 저장하세요.');
      const targets = new Set(run.reviewTargets.map((target) => target.id));
      if (
        new Set(value.items.map((item) => item.targetId)).size !== value.items.length ||
        value.items.some((item) => !targets.has(item.targetId))
      )
        throw new Error('검수 항목이 중복되거나 제출 당시 목표에 없습니다.');
      if (value.items.some((item) => item.verdict !== 'unreviewed' && !item.observation.trim()))
        throw new Error('판정한 항목에는 관찰 내용 또는 확인하지 못한 이유를 적으세요.');
      const supporting = new Set(
        this.supportingCandidates(id)
          .filter((candidate) => candidate.parentCandidateFileId === value.candidateFileId)
          .map((candidate) => `${candidate.runId}:${candidate.candidateFileId}`),
      );
      for (const item of value.items) {
        const evidence = item.supportingEvidence ?? [];
        const keys = evidence.map((entry) => `${entry.runId}:${entry.candidateFileId}`);
        if (new Set(keys).size !== keys.length || keys.some((key) => !supporting.has(key)))
          throw new Error('이 결과에서 직접 시작한 보조 실행의 후보만 근거로 선택하세요.');
        if (evidence.some((entry) => !files.has(entry.candidateFileId)))
          throw new Error('보조 결과 파일을 찾지 못했습니다.');
      }
      const latest = this.reviews(id)[0]?.revision ?? 0;
      if (latest !== expectedRevision)
        throw new Error('다른 창에서 검수를 저장했습니다. 최신 검수를 확인하세요.');
      const review: SavedSceneReview = {
        ...value,
        revision: latest + 1,
        recordedAt: new Date().toISOString(),
      };
      this.db
        .prepare('INSERT INTO scene_reviews VALUES (?, ?, ?)')
        .run(id, review.revision, JSON.stringify(review));
      this.db.exec('COMMIT');
      return review;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  close() {
    this.db.close();
  }
}
