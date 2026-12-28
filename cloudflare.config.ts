import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'mischwald-scorer',
    compatibilityDate: '2026-12-17',
    workersDev: false,
    observability: { enabled: true },
    assets: { notFoundHandling: 'none' },
  },
});
