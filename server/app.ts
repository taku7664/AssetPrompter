import express from 'express';

/** 다른 웹사이트가 로컬 저장 API를 호출하지 못하게 동일 출처만 허용합니다. */
export function createApp() {
  const app = express();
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
  return app;
}
