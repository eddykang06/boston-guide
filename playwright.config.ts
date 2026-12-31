import { defineConfig } from '@playwright/test';

const port = 4321;

export default defineConfig({
  testDir: 'tests',
  use: { baseURL: `http://localhost:${port}/boston-guide/` },
  // The dev server (reused when `pnpm dev` is already running), because draft posts render only there.
  webServer: {
    command: `pnpm astro dev --port ${port}`,
    url: `http://localhost:${port}/boston-guide/`,
    reuseExistingServer: !process.env.CI,
    // Under an AI coding agent, `astro dev` detaches into the background unless this is set,
    // and Playwright then loses the server it started.
    env: { ASTRO_DEV_BACKGROUND: '1' },
  },
});
