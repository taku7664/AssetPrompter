import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const port = Number(process.env.PORT || 4317);
const url = `http://127.0.0.1:${port}`;

async function running() {
  try {
    const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1000) });
    const page = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return (
      response.ok &&
      (await response.json()).ok === true &&
      (await page.text()).includes('AssetPrompter')
    );
  } catch {
    return false;
  }
}

function openBrowser() {
  console.log(`AssetPrompter: ${url}`);
  if (process.env.ASSETPROMPTER_NO_BROWSER === '1') return;
  const browser = spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' });
  browser.on('error', () => console.log('위 주소를 브라우저에서 여세요.'));
  browser.unref();
}

async function main() {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('PORT 설정을 확인하세요.');
  if (await running()) {
    openBrowser();
    return;
  }
  if (!existsSync('node_modules/tsx')) throw new Error('먼저 저장소에서 npm ci를 실행하세요.');
  console.log('실행 화면을 준비합니다.');
  const build = spawn(
    process.platform === 'win32' ? 'cmd.exe' : 'npm',
    process.platform === 'win32' ? ['/d', '/s', '/c', 'npm run build'] : ['run', 'build'],
    { cwd: root, stdio: 'inherit' },
  );
  const code = await new Promise((resolve, reject) => {
    build.on('error', reject);
    build.on('exit', resolve);
  });
  if (code !== 0) throw new Error('빌드에 실패했습니다. 위 오류를 확인하세요.');
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  let exited = false;
  server.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
    exited = true;
  });
  server.on('exit', (status) => {
    exited = true;
    process.exitCode = status ?? 1;
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    if (exited) throw new Error('서버가 종료됐습니다. 위 오류를 확인하세요.');
    if (await running()) {
      openBrowser();
      console.log('이 창을 닫으면 앱 서버가 종료됩니다.');
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  server.kill();
  throw new Error('서버 시작을 확인하지 못했습니다. 포트 사용 여부를 확인하세요.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
