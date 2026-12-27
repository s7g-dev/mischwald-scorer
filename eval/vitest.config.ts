import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';

// Same plugins as vite.config.ts; only the test block differs (so `pnpm test` never sees eval files).
export default defineConfig({
  plugins: [basicSsl()],
  test: { environment: 'node', include: ['eval/**/*.eval.ts'], testTimeout: 3_600_000, hookTimeout: 3_600_000 },
});
