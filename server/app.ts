import express, { type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { workSchema } from '../src/core/model.ts';
import { Store } from './store.ts';

/** 다른 웹사이트가 로컬 저장 API를 호출하지 못하게 동일 출처만 허용합니다. */
export function createApp(store = new Store(':memory:')) {
  const app = express();
  app.locals.store = store;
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
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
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
  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: `입력을 확인하세요: ${error.issues[0]?.message}` });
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
