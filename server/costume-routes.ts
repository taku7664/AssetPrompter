import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { describeIssues } from './validation-errors.ts';
import type { CostumeStore } from './costumes.ts';
import type { ImageStore } from './images.ts';
import { submissionSchema, outcomeSchema } from '../src/core/character-runs.ts';
import { decisionSchema } from '../src/core/character-decision.ts';
import { costumeReviewSchema } from '../src/core/costume-runs.ts';

/** 의상 실행 기록은 캐릭터 저장소와 분리하며 실제 파일을 확인합니다. */
export function costumeRoutes(store: CostumeStore, images?: ImageStore) {
  const router = Router();
  const files = (ids: string[]) => new Set(ids.filter((id) => images?.path(id)));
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
    '/costumes/:id/runs',
    safe((req, res) => {
      res.json(store.runs(id(req)));
    }),
  );
  router.post(
    '/costumes/:id/runs',
    safe((req, res) => {
      const input = z
        .object({
          revision: z.number().int().positive(),
          maxCharacters: z.number().int().positive().optional(),
        })
        .strict()
        .parse(req.body);
      const draft = store.load(id(req), input.revision)?.draft;
      res
        .status(201)
        .json(
          store.prepare(
            id(req),
            input.revision,
            files(draft?.references.map((r) => r.fileId) ?? []),
            input.maxCharacters,
          ),
        );
    }),
  );
  router.get(
    '/costume-runs/:id',
    safe((req, res) => {
      const run = store.run(id(req));
      if (!run) {
        res.status(404).json({ error: '의상 제출 기록이 없습니다.' });
        return;
      }
      res.json({
        run,
        schemaVersion: store.load(run.costumeId, run.revision)?.draft.schemaVersion ?? 1,
        targets: store.targets(id(req)),
        reviews: store.reviews(id(req)),
        decisions: store.decisions(id(req)),
      });
    }),
  );
  router.post(
    '/costume-runs/:id/submission',
    safe((req, res) => {
      const input = submissionSchema.parse(req.body);
      res.status(201).json(store.submit(id(req), input, files(input.fileIds)));
    }),
  );
  router.post(
    '/costume-runs/:id/outcome',
    safe((req, res) => {
      const input = outcomeSchema.parse(req.body);
      res
        .status(201)
        .json(store.outcome(id(req), input, files(input.status === 'images' ? input.fileIds : [])));
    }),
  );
  router.post(
    '/costume-runs/:id/reviews',
    safe((req, res) => {
      const input = z
        .object({ review: costumeReviewSchema, revision: z.number().int().nonnegative() })
        .strict()
        .parse(req.body);
      if (!images?.path(input.review.candidateFileId)) throw new Error('후보 파일이 없습니다.');
      res.status(201).json(store.review(id(req), input.review, input.revision));
    }),
  );
  router.post(
    '/costume-runs/:id/decisions',
    safe((req, res) => {
      const input = z
        .object({ decision: decisionSchema, revision: z.number().int().nonnegative() })
        .strict()
        .parse(req.body);
      const review = store.reviews(id(req))[0];
      if (!review || !images?.path(review.candidateFileId))
        throw new Error('검수할 후보 파일이 없습니다.');
      res.status(201).json(store.decide(id(req), input.decision, input.revision));
    }),
  );
  router.get(
    '/costume-runs/:id/retry',
    safe((req, res) => {
      res.json(store.retry(id(req)));
    }),
  );
  return router;
}
