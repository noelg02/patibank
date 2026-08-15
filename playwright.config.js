import { defineConfig, devices } from '@playwright/test'

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173'

export default defineConfig({
  testDir: './tests/e2e',
  // Cada test monta su propio usuario, así que pueden correr a la vez.
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: [['list']],
  timeout: 30_000,
  expect: { timeout: 7_000 },

  use: {
    baseURL: BASE,
    // Se prueba como se va a usar: un iPhone.
    ...devices['iPhone 13'],
    trace: 'retain-on-failure',
  },

  projects: [{ name: 'movil', use: { ...devices['iPhone 13'] } }],

  webServer: {
    command: 'pnpm dev --port 5173',
    url: BASE,
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
