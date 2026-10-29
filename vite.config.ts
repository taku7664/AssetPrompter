import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 내려받은 HTML과 사용자 자료 때문에 작성 중인 화면을 새로고침하지 않습니다.
  server: { watch: { ignored: ['**/.cache/**', '**/data/**', '**/docs/**', '**/old/**'] } },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
