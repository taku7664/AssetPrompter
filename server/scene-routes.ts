import { Router, type Request, type Response } from 'express';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { describeIssues } from './validation-errors.ts';
import { sceneSchema, type Scene } from '../src/core/scene.ts';
import { sceneSubmissionSchema } from '../src/core/scene-runs.ts';
import { outcomeSchema } from '../src/core/character-runs.ts';
import { characterExport } from '../src/core/character-export.ts';
import { compileScene } from './scene-compiler.ts';
import { sceneSources } from './scene-sources.ts';
import { sceneReviewSchema } from '../src/core/scene-review.ts';
import { sceneDecisionSchema } from '../src/core/scene-decision.ts';
import type { SceneStore } from './scenes.ts';
import type { ImageStore } from './images.ts';

/** 조합 저장·실제 제출·결과와 고정된 HTML 내보내기를 연결합니다. */
export function sceneRoutes(
  store: SceneStore,
  sources: Parameters<typeof compileScene>[1],
  images?: ImageStore,
) {
  const router = Router();
  const files = (ids: string[]) => new Set(ids.filter((id) => images?.path(id)));
  const available = (scene: Scene) => {
    const ids: string[] = [];
    if (scene.editBranch)
      ids.push(
        scene.editBranch.candidateFileId,
        ...scene.editBranch.references.map((r) => r.fileId),
      );
    for (const pick of scene.originalAssets ?? []) {
      const refs =
        pick.kind === 'character'
          ? sources.characters.load(pick.assetId, pick.revision)?.draft.character.images
          : sources.costumes.load(pick.assetId, pick.revision)?.draft.references;
      ids.push(...(refs?.map((r) => r.fileId) ?? []));
    }
    for (const pick of scene.assets) {
      const owner = pick.kind === 'character' ? sources.characters : sources.costumes;
      const decision = owner.decisions(pick.runId)[0];
      if (decision) ids.push(decision.candidateFileId);
      if (pick.kind === 'character')
        ids.push(
          ...(sources.characters
            .load(pick.assetId, pick.revision)
            ?.draft.character.images.map((i) => i.fileId) ?? []),
        );
      else
        ids.push(
          ...(sources.costumes
            .load(pick.assetId, pick.revision)
            ?.draft.references.map((i) => i.fileId) ?? []),
        );
    }
    for (const pick of scene.guides) {
      const guide = sources.guides.load(pick.guideId, pick.revision)?.draft;
      ids.push(...(guide?.references.map((i) => i.fileId) ?? []));
      ids.push(...(guide?.candidates?.map((i) => i.fileId) ?? []));
    }
    return files(ids);
  };
  const safe = (action: (req: Request, res: Response) => void) => (req: Request, res: Response) => {
    try {
      action(req, res);
    } catch (error) {
      res.status(400).json({
        error: error instanceof z.ZodError ? describeIssues(error) : (error as Error).message,
      });
    }
  };
  const id = (req: Request) => String(req.params.id);
  router.get(
    '/scene-sources',
    safe((_req, res) => {
      res.json(sceneSources(sources, (fileId) => Boolean(images?.path(fileId))));
    }),
  );
  router.get(
    '/scenes',
    safe((_req, res) => {
      res.json(store.list());
    }),
  );
  router.get(
    '/scenes/:id/versions',
    safe((req, res) => {
      res.json(store.versions(id(req)));
    }),
  );
  router.get(
    '/scenes/:id',
    safe((req, res) => {
      const revision =
        req.query.revision === undefined
          ? undefined
          : z.coerce.number().int().positive().parse(req.query.revision);
      const saved = store.load(id(req), revision);
      res.status(saved ? 200 : 404).json(saved ?? { error: '조합 버전을 찾지 못했습니다.' });
    }),
  );
  router.post(
    '/scenes',
    safe((req, res) => {
      const input = z
        .object({ draft: sceneSchema, revision: z.number().int().nonnegative() })
        .strict()
        .parse(req.body);
      const saved = store.save(input.draft, input.revision);
      res.status(saved ? 201 : 409).json(
        saved ?? {
          error: '다른 창에서 저장했습니다. 사본으로 저장하거나 최신 조합을 다시 여세요.',
        },
      );
    }),
  );
  router.post(
    '/scene-preview',
    safe((req, res) => {
      const { draft } = z.object({ draft: sceneSchema }).strict().parse(req.body);
      res.json(compileScene(draft, { ...sources, scenes: store }, available(draft)));
    }),
  );
  router.get(
    '/scenes/:id/runs',
    safe((req, res) => {
      res.json(store.runs(id(req)));
    }),
  );
  router.post(
    '/scenes/:id/runs',
    safe((req, res) => {
      const { revision } = z
        .object({ revision: z.number().int().positive() })
        .strict()
        .parse(req.body);
      const draft = store.load(id(req), revision)?.draft;
      if (!draft) {
        res.status(404).json({ error: '조합 버전을 찾지 못했습니다.' });
        return;
      }
      res.status(201).json(store.prepare(id(req), revision, sources, available(draft)));
    }),
  );
  router.get(
    '/scene-runs/:id',
    safe((req, res) => {
      const run = store.run(id(req));
      res.status(run ? 200 : 404).json(run ?? { error: '조합 제출 기록이 없습니다.' });
    }),
  );
  router.post(
    '/scene-runs/:id/submission',
    safe((req, res) => {
      const input = sceneSubmissionSchema.parse(req.body);
      res.json(store.submit(id(req), input, files(input.fileIds)));
    }),
  );
  router.post(
    '/scene-runs/:id/outcome',
    safe((req, res) => {
      const input = outcomeSchema.parse(req.body);
      res.json(
        store.outcome(id(req), input, files(input.status === 'images' ? input.fileIds : [])),
      );
    }),
  );
  router.get(
    '/scene-runs/:id/retry',
    safe((req, res) => {
      const reviewRevision =
        req.query.reviewRevision === undefined
          ? undefined
          : z.coerce.number().int().positive().parse(req.query.reviewRevision);
      res.json(store.retry(id(req), reviewRevision));
    }),
  );
  router.get(
    '/scene-runs/:id/reviews',
    safe((req, res) => {
      if (!store.run(id(req))) {
        res.status(404).json({ error: '조합 제출 기록이 없습니다.' });
        return;
      }
      res.json(store.reviews(id(req)));
    }),
  );
  router.get(
    '/scene-runs/:id/supporting-candidates',
    safe((req, res) => {
      if (!store.run(id(req))) {
        res.status(404).json({ error: '조합 제출 기록이 없습니다.' });
        return;
      }
      res.json(
        store
          .supportingCandidates(id(req))
          .filter((candidate) => images?.path(candidate.candidateFileId)),
      );
    }),
  );
  router.get(
    '/scene-runs/:id/decisions',
    safe((req, res) => {
      if (!store.run(id(req))) {
        res.status(404).json({ error: '조합 제출 기록이 없습니다.' });
        return;
      }
      res.json(store.decisions(id(req)));
    }),
  );
  router.post(
    '/scene-runs/:id/decisions',
    safe((req, res) => {
      const input = z
        .object({ decision: sceneDecisionSchema, revision: z.number().int().nonnegative() })
        .strict()
        .parse(req.body);
      res.status(201).json(store.decide(id(req), input.decision, input.revision));
    }),
  );
  router.post(
    '/scene-runs/:id/branch',
    safe((req, res) => {
      const { candidateFileId } = z
        .object({ candidateFileId: z.string() })
        .strict()
        .parse(req.body);
      if (!images?.path(candidateFileId)) throw new Error('선택 이미지 파일을 찾지 못했습니다.');
      res.json(store.branch(id(req), candidateFileId));
    }),
  );
  router.post(
    '/scene-runs/:id/reviews',
    safe((req, res) => {
      const input = z
        .object({ review: sceneReviewSchema, revision: z.number().int().nonnegative() })
        .strict()
        .parse(req.body);
      res
        .status(201)
        .json(
          store.review(
            id(req),
            input.review,
            input.revision,
            files([
              input.review.candidateFileId,
              ...input.review.referenceFileIds,
              ...input.review.items.flatMap((item) =>
                (item.supportingEvidence ?? []).map((entry) => entry.candidateFileId),
              ),
            ]),
          ),
        );
    }),
  );
  router.get(
    '/scene-runs/:id/export',
    safe((req, res) => {
      const mode = z.enum(['prepared', 'submitted']).parse(req.query.mode);
      const run = store.run(id(req));
      if (!run) {
        res.status(404).json({ error: '조합 제출 기록이 없습니다.' });
        return;
      }
      const ids =
        mode === 'submitted' ? (run.submission?.fileIds ?? []) : run.images.map((i) => i.fileId);
      const data = new Map<string, string>();
      for (const file of ids) {
        const path = images?.path(file);
        if (path)
          data.set(
            file,
            `data:image/${file.endsWith('.jpg') ? 'jpeg' : file.split('.').at(-1)};base64,${readFileSync(path).toString('base64')}`,
          );
      }
      const html = characterExport(
        run,
        mode,
        data,
        run.snapshot.mode === 'original_trial' ? '원본 시험 · ' : '',
      );
      res
        .type('html')
        .setHeader('Content-Disposition', 'attachment; filename="scene-submission.html"');
      res.send(html);
    }),
  );
  return router;
}
