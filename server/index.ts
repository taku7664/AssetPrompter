import { resolve } from 'node:path';
import express from 'express';
import { createApp } from './app.ts';

const app = createApp();
const dev = process.argv.includes('--dev');
if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  app.use(express.static(resolve('dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')));
}
const port = Number(process.env.PORT || 4317);
app.listen(port, '127.0.0.1', () => console.log(`AssetPrompter: http://127.0.0.1:${port}`));
