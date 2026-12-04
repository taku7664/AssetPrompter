import { resolve } from 'node:path';
import express from 'express';
import { mkdirSync } from 'node:fs';
import { createApp } from './app.ts';
import { Store } from './store.ts';
import { ImageStore } from './images.ts';
import { CharacterStore } from './characters.ts';
import { CostumeStore } from './costumes.ts';
import { WeightedGuideStore } from './weighted-guides.ts';
import { SceneStore } from './scenes.ts';
import { TurnaroundStore } from './turnarounds.ts';

const dataDir = resolve(process.env.ASSETPROMPTER_DATA_DIR || 'data');
mkdirSync(dataDir, { recursive: true });
const app = createApp(
  new Store(resolve(dataDir, 'assetprompter.sqlite')),
  new ImageStore(resolve(dataDir, 'images')),
  new CharacterStore(resolve(dataDir, 'characters.sqlite')),
  new CostumeStore(resolve(dataDir, 'costumes.sqlite')),
  new WeightedGuideStore(resolve(dataDir, 'weighted-guides.sqlite')),
  new SceneStore(resolve(dataDir, 'scenes.sqlite')),
  new TurnaroundStore(resolve(dataDir, 'turnarounds.sqlite')),
);
const port = Number(process.env.PORT || 4317);
const dev = process.argv.includes('--dev');
if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { host: '127.0.0.1', port: port + 100 } },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(resolve('dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')));
}
app.listen(port, '127.0.0.1', () => console.log(`AssetPrompter: http://127.0.0.1:${port}`));
