import { afterAll, expect, test } from 'vitest';
import { createApp } from '../../server/app.ts';

const server = createApp().listen(0, '127.0.0.1');
await new Promise<void>((resolve) => server.once('listening', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No server address');
const url = `http://127.0.0.1:${address.port}`;
afterAll(() => {
  server.close();
});

test('로컬 서버 상태를 확인하고 다른 사이트의 요청은 거절한다', async () => {
  expect(await (await fetch(`${url}/api/health`)).json()).toEqual({ ok: true });
  expect(
    (await fetch(`${url}/api/health`, { headers: { Origin: 'https://example.com' } })).status,
  ).toBe(403);
});
