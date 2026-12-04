import express, { type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { describeIssues } from './validation-errors.ts';
import { workSchema } from '../src/core/model.ts';
import { Store } from './store.ts';
import type { ImageStore } from './images.ts';
import { presetPayloadSchema } from '../src/core/presets.ts';
import { CharacterStore } from './characters.ts';
import { CostumeStore } from './costumes.ts';
import { costumeRoutes } from './costume-routes.ts';
import { WeightedGuideStore } from './weighted-guides.ts';
import { weightedGuideRoutes } from './weighted-guide-routes.ts';
import { SceneStore } from './scenes.ts';
import { sceneRoutes } from './scene-routes.ts';
import { TurnaroundStore, turnaroundRoutes } from './turnarounds.ts';
import { costumeSchema, compileCostume } from '../src/core/costume.ts';
import { outcomeSchema, submissionSchema } from '../src/core/character-runs.ts';
import { characterReviewSchema } from '../src/core/character-review.ts';
import { decisionSchema } from '../src/core/character-decision.ts';
import {
  CHARACTER_VIEWS,
  characterProductionSchema,
  compileCharacterProduction,
} from '../src/core/character-production.ts';
import { viewAreasFromSpans, viewCropRequestSchema } from '../src/core/character-view-crops.ts';

/** 다른 웹사이트가 로컬 저장 API를 호출하지 못하게 동일 출처만 허용합니다. */
export function createApp(
  store = new Store(':memory:'),
  images?: ImageStore,
  characters = new CharacterStore(':memory:'),
  costumes = new CostumeStore(':memory:'),
  guides = new WeightedGuideStore(':memory:'),
  scenes = new SceneStore(':memory:'),
  turnarounds = new TurnaroundStore(':memory:'),
) {
  const app = express();
  app.locals.store = store;
  app.locals.characters = characters;
  app.locals.costumes = costumes;
  app.locals.guides = guides;
  app.locals.scenes = scenes;
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && origin !== `http://${req.headers.host}`) {
      res.status(403).json({ error: '이 앱에서 보낸 요청만 처리할 수 있습니다.' });
      return;
    }
    next();
  });
  app.use(express.json({ limit: '8mb' }));
  app.use('/api', costumeRoutes(costumes, images));
  app.use('/api', weightedGuideRoutes(guides, images));
  app.use('/api', turnaroundRoutes(turnarounds, images));
  app.use('/api', sceneRoutes(scenes, { characters, costumes, guides }, images));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/costumes', (_req, res) => res.json(costumes.list()));
  app.get('/api/costumes/:id/versions', (req, res) => res.json(costumes.versions(req.params.id)));
  app.get('/api/costumes/:id', (req, res) => {
    const revision =
      req.query.revision === undefined
        ? undefined
        : z.coerce.number().int().positive().parse(req.query.revision);
    const saved = costumes.load(req.params.id, revision);
    res.status(saved ? 200 : 404).json(saved ?? { error: '저장한 의상을 찾지 못했습니다.' });
  });
  app.post('/api/costumes', (req, res) => {
    const { draft, revision } = z
      .object({ draft: costumeSchema, revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    const saved = costumes.save(draft, revision);
    res.status(saved ? 201 : 409).json(
      saved ?? {
        error: '다른 창에서 저장했습니다. 사본으로 저장하거나 최신 작업을 다시 여세요.',
      },
    );
  });
  app.post('/api/costume-preview', (req, res) => {
    const { draft, maxCharacters } = z
      .object({ draft: costumeSchema, maxCharacters: z.number().int().positive().optional() })
      .strict()
      .parse(req.body);
    const available = new Set(
      draft.references.filter((r) => images?.path(r.fileId)).map((r) => r.fileId),
    );
    const result = compileCostume(draft, available, maxCharacters);
    result.errors.push(...costumes.exclusionErrors(draft));
    result.ok = result.errors.length === 0;
    res.json(result);
  });
  app.get('/api/characters', (_req, res) => res.json(characters.list()));
  app.get('/api/character-runs/:id/decisions', (req, res) =>
    res.json(characters.decisions(req.params.id)),
  );
  app.post('/api/character-runs/:id/decisions', (req, res) => {
    const { decision, revision } = z
      .object({ decision: decisionSchema, revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    const latest = characters.reviews(req.params.id)[0];
    if (!latest || !images?.path(latest.candidateFileId)) {
      res.status(400).json({ error: '검수한 후보 파일이 없습니다.' });
      return;
    }
    const result = characters.saveDecision(req.params.id, decision, revision);
    res.status(result.error ? 409 : 201).json(result);
  });
  app.get('/api/character-runs/:id/retry', (req, res) => {
    const draft = characters.retryDraft(req.params.id);
    if (!draft) {
      res.status(404).json({ error: '제작 기록을 찾지 못했습니다.' });
      return;
    }
    res.json({ draft });
  });
  app.get('/api/characters/:id/runs', (req, res) => res.json(characters.runs(req.params.id)));
  app.get('/api/character-runs/:id/view-crops', (req, res) => {
    const sources = characters.viewCropSources(req.params.id);
    if (!sources) {
      res.status(404).json({ error: '결과 이미지를 등록한 제출 기록을 찾지 못했습니다.' });
      return;
    }
    res.json({ ...sources, crops: characters.viewCrops(req.params.id) });
  });
  /** area를 주면 한 시점만, 생략하면 인물 사이 빈 구간을 찾아 시점 순서대로 같은 크기로 자릅니다. */
  app.post('/api/character-runs/:id/view-crops', async (req, res) => {
    const input = z
      .union([
        viewCropRequestSchema,
        z.object({ sourceFileId: viewCropRequestSchema.shape.sourceFileId }).strict(),
      ])
      .parse(req.body);
    const sources = characters.viewCropSources(req.params.id);
    const size = images?.dimensions(input.sourceFileId);
    if (!images || !sources || !size || !sources.fileIds.includes(input.sourceFileId)) {
      res.status(404).json({ error: '이 제출의 결과 이미지를 찾지 못했습니다.' });
      return;
    }
    const current = sources.views.filter((v): v is (typeof CHARACTER_VIEWS)[number] =>
      (CHARACTER_VIEWS as readonly string[]).includes(v),
    );
    if (current.length !== sources.views.length) {
      res.status(400).json({
        error: '이전 구성(측면 1개 + 사선)의 결과는 시점별로 자를 수 없습니다.',
      });
      return;
    }
    const found = 'area' in input ? null : await images.figureSpans(input.sourceFileId);
    let split: ReturnType<typeof viewAreasFromSpans<(typeof current)[number]>> | null = null;
    try {
      if (found) split = viewAreasFromSpans(found, found.spans, current);
    } catch (error) {
      // 인물이 붙어 있어 나눌 수 없는 결과는 사용자가 영역을 직접 고르도록 사유를 그대로 알립니다.
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    const parts = 'area' in input ? [{ view: input.view, area: input.area }] : split!.parts;
    for (const part of parts) {
      const saved =
        split && found
          ? await images.cropToCanvas(input.sourceFileId, part.area, split.canvas, found.background)
          : await images.crop(input.sourceFileId, part.area);
      const result = characters.saveViewCrop(req.params.id, {
        view: part.view,
        sourceFileId: input.sourceFileId,
        fileId: saved.fileId,
        area: part.area,
      });
      if (result.error) {
        res.status(400).json(result);
        return;
      }
    }
    res.status(201).json({ ...sources, crops: characters.viewCrops(req.params.id) });
  });
  /** 가로로 나란한 인물을 찾아 같은 크기 조각으로 자릅니다. 어느 작업의 결과인지는 묻지 않습니다. */
  app.post('/api/view-split', async (req, res) => {
    const input = z
      .object({
        fileId: viewCropRequestSchema.shape.sourceFileId,
        views: z.array(z.enum(CHARACTER_VIEWS)).min(1).max(4),
      })
      .strict()
      .parse(req.body);
    if (!images?.path(input.fileId)) {
      res.status(404).json({ error: '나눌 이미지를 찾지 못했습니다.' });
      return;
    }
    const found = await images.figureSpans(input.fileId);
    let split;
    try {
      split = viewAreasFromSpans(found, found.spans, input.views);
    } catch (error) {
      res.status(400).json({ error: (error as Error).message });
      return;
    }
    const crops = [];
    for (const part of split.parts) {
      const saved = await images.cropToCanvas(
        input.fileId,
        part.area,
        split.canvas,
        found.background,
      );
      crops.push({ ...part, sourceFileId: input.fileId, fileId: saved.fileId });
    }
    res.status(201).json({ crops, canvas: split.canvas });
  });
  app.get('/api/character-runs/:id/review-targets', (req, res) => {
    const targets = characters.reviewTargets(req.params.id);
    if (!targets) {
      res.status(404).json({ error: '제출 기록을 찾지 못했습니다.' });
      return;
    }
    res.json(targets);
  });
  app.get('/api/character-runs/:id/reviews', (req, res) =>
    res.json(characters.reviews(req.params.id)),
  );
  app.post('/api/character-runs/:id/reviews', (req, res) => {
    const { review, revision } = z
      .object({ review: characterReviewSchema, revision: z.number().int().nonnegative() })
      .strict()
      .parse(req.body);
    const fileIds = [review.candidateFileId, ...review.referenceFileIds];
    if (fileIds.some((id) => !images?.path(id))) {
      res.status(400).json({ error: '검수할 이미지 파일을 찾지 못했습니다.' });
      return;
    }
    for (const item of review.items)
      for (const measurement of item.measurements ?? []) {
        const dimensions = images?.dimensions(measurement.fileId);
        if (
          !fileIds.includes(measurement.fileId) ||
          !dimensions ||
          dimensions.width !== measurement.width ||
          dimensions.height !== measurement.height
        ) {
          res.status(400).json({ error: '측정 이미지와 실제 파일 크기가 일치하지 않습니다.' });
          return;
        }
      }
    const result = characters.saveReview(req.params.id, review, revision);
    res.status(result.error ? 409 : 201).json(result);
  });
  app.post('/api/characters/:id/runs', (req, res) => {
    const input = z
      .object({
        revision: z.number().int().positive(),
        maxCharacters: z.number().int().positive().optional(),
      })
      .strict()
      .parse(req.body);
    const saved = characters.load(req.params.id, input.revision);
    if (!saved) {
      res.status(404).json({ error: '저장한 작업 버전을 찾지 못했습니다.' });
      return;
    }
    const available = new Set(
      saved.draft.character.images.filter((i) => images?.path(i.fileId)).map((i) => i.fileId),
    );
    const result = characters.prepareRun(
      req.params.id,
      input.revision,
      available,
      input.maxCharacters,
    );
    res.status(result.error ? 400 : 201).json(result);
  });
  app.post('/api/character-runs/:id/submission', (req, res) => {
    const input = submissionSchema.parse(req.body);
    const available = new Set(input.fileIds.filter((id) => images?.path(id)));
    const result = characters.recordSubmission(req.params.id, input, available);
    res.status(result.error ? 409 : 201).json(result);
  });
  app.post('/api/character-runs/:id/outcome', (req, res) => {
    const input = outcomeSchema.parse(req.body);
    const available = new Set(
      input.status === 'images' ? input.fileIds.filter((id) => images?.path(id)) : [],
    );
    const result = characters.recordOutcome(req.params.id, input, available);
    res.status(result.error ? 409 : 201).json(result);
  });
  app.get('/api/characters/:id/versions', (req, res) =>
    res.json(characters.versions(req.params.id)),
  );
  app.get('/api/characters/:id', (req, res) => {
    const revision =
      req.query.revision === undefined
        ? undefined
        : z.coerce.number().int().positive().parse(req.query.revision);
    const saved = characters.load(req.params.id, revision);
    if (!saved) {
      res.status(404).json({ error: '저장한 캐릭터 작업을 찾지 못했습니다.' });
      return;
    }
    res.json(saved);
  });
  app.post('/api/characters', (req, res) => {
    const { draft, revision } = z
      .object({ draft: characterProductionSchema, revision: z.number().int().nonnegative() })
      .parse(req.body);
    const result = characters.save(draft, revision);
    if (!result) {
      res.status(409).json({
        error:
          '다른 창에서 먼저 저장했습니다. 현재 내용을 다른 작업으로 저장하거나 최신 버전을 확인하세요.',
      });
      return;
    }
    res.json(result);
  });
  app.post('/api/characters/preview', (req, res) => {
    const { draft, maxCharacters } = z
      .object({
        draft: characterProductionSchema,
        maxCharacters: z.number().int().positive().optional(),
      })
      .parse(req.body);
    const available = new Set(
      draft.character.images.filter((i) => images?.path(i.fileId)).map((i) => i.fileId),
    );
    res.json(compileCharacterProduction(draft, available, maxCharacters));
  });
  app.post(
    '/api/images',
    express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '20mb' }),
    async (req, res) => {
      if (!images) {
        res.status(503).json({ error: '이미지 저장소가 연결되지 않았습니다.' });
        return;
      }
      if (!Buffer.isBuffer(req.body)) {
        res.status(415).json({ error: 'PNG·JPEG·WebP 이미지를 선택하세요.' });
        return;
      }
      try {
        res.json(
          await images.save(
            req.body,
            decodeURIComponent(String(req.headers['x-file-name'] ?? '참조 이미지')),
          ),
        );
      } catch (error) {
        res.status(400).json({
          error: error instanceof Error ? error.message : '이미지를 등록하지 못했습니다.',
        });
      }
    },
  );
  app.get('/api/images/:fileId', (req, res) => {
    const path = images?.path(req.params.fileId);
    if (!path) {
      res.status(404).json({ error: '참조 이미지 파일을 찾지 못했습니다.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // 저장 경로에 .cache 같은 폴더가 있어도 검증한 이미지 파일은 열 수 있어야 합니다.
    res.sendFile(path, { dotfiles: 'allow' });
  });
  app.get('/api/draft', (_req, res) => res.json(store.getDraft()));
  app.put('/api/draft', (req, res) => {
    const { work, revision } = z
      .object({ work: workSchema, revision: z.number().int().nonnegative() })
      .parse(req.body);
    const next = store.putDraft(work, revision);
    if (next === null) {
      res.status(409).json({
        error:
          '다른 창에서 작업을 바꿨습니다. 현재 작업을 다른 이름으로 저장한 뒤 다시 불러오세요.',
      });
      return;
    }
    res.json({ revision: next });
  });
  app.get('/api/works', (_req, res) => res.json(store.listWorks()));
  app.get('/api/works/:id', (req, res) => {
    const work = store.getWork(req.params.id);
    if (!work) {
      res.status(404).json({ error: '저장한 작업을 찾지 못했습니다.' });
      return;
    }
    res.json(work);
  });
  app.post('/api/works', (req, res) => {
    store.saveWork(workSchema.parse(req.body));
    res.json({ ok: true });
  });
  app.get('/api/presets', (_req, res) => res.json(store.listPresets()));
  app.get('/api/presets/:id/:version', (req, res) => {
    const version = z.coerce.number().int().positive().parse(req.params.version);
    const preset = store.getPreset(req.params.id, version);
    if (!preset) {
      res.status(404).json({ error: '프리셋 버전을 찾지 못했습니다.' });
      return;
    }
    res.json(preset);
  });
  app.post('/api/presets', (req, res) => {
    const input = z
      .object({
        id: z.string().min(1).max(100),
        expectedVersion: z.number().int().nonnegative(),
        name: z.string().trim().min(1).max(100),
        payload: presetPayloadSchema,
      })
      .parse(req.body);
    const preset = store.savePreset(input.id, input.expectedVersion, input.name, input.payload);
    if (!preset) {
      res
        .status(409)
        .json({ error: '다른 버전이 먼저 저장됐습니다. 목록을 다시 열어 확인하세요.' });
      return;
    }
    res.json(preset);
  });
  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error?.type === 'entity.too.large') {
      res.status(413).json({ error: '등록 가능한 파일 또는 문서 크기를 넘었습니다.' });
      return;
    }
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: describeIssues(error) });
      return;
    }
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: '입력 형식을 읽지 못했습니다.' });
      return;
    }
    console.error(error);
    res
      .status(500)
      .json({ error: '저장소를 읽거나 쓰지 못했습니다. 현재 작업을 유지하고 다시 시도하세요.' });
  };
  app.use(onError);
  return app;
}
