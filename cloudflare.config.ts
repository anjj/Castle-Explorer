import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'castle-explorer',
    compatibilityDate: '2026-12-16',
    workersDev: true,
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
