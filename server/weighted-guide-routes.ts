import { Router } from 'express';
import { z } from 'zod';
import { compileWeightedGuide, weightedGuideSchema } from '../src/core/weighted-guide.ts';
import type { WeightedGuideStore } from './weighted-guides.ts';
import type { ImageStore } from './images.ts';

/** 세 종류의 가이드를 저장하고 실제 근거 파일을 제출 전에 검사합니다. */
export function weightedGuideRoutes(store: WeightedGuideStore, images?: ImageStore) {
  const router = Router();
  router.get('/guides', (_req, res) => res.json(store.list()));
  router.get('/guides/:id/versions', (req, res) => res.json(store.versions(req.params.id)));
  router.get('/guides/:id', (req, res) => {
    const revision =
      req.query.revision === undefined
        ? undefined
        : z.coerce.number().int().positive().parse(req.query.revision);
    const saved = store.load(req.params.id, revision);
    res.status(saved ? 200 : 404).json(saved ?? { error: '저장한 가이드를 찾지 못했습니다.' });
  });
  router.post('/guides', (req, res) => {
    const { draft, revision } = z
      .object({ draft: weightedGuideSchema, revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    const saved = store.save(draft, revision);
    res
      .status(saved ? 201 : 409)
      .json(
        saved ?? {
          error:
            '다른 창에서 저장했습니다. 현재 편집을 사본으로 저장하거나 최신 버전을 다시 여세요.',
        },
      );
  });
  router.post('/guide-preview', (req, res) => {
    const { draft, maxCharacters } = z
      .object({ draft: weightedGuideSchema, maxCharacters: z.number().int().positive().optional() })
      .strict()
      .parse(req.body);
    const files = new Set(
      draft.references.filter((r) => images?.path(r.fileId)).map((r) => r.fileId),
    );
    res.json(compileWeightedGuide(draft, files, maxCharacters));
  });
  return router;
}
