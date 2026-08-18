import { execSync } from 'node:child_process'
import { defineConfig, devices } from '@playwright/test'

/**
 * Los tests E2E hablan SIEMPRE con el Supabase local, sin mirar el .env.
 *
 * Si no, en cuanto apuntas el .env a producción el navegador va a un sitio y
 * el sembrado de datos a otro, y los tests fallan por un motivo que no tiene
 * nada que ver con el código. Además, nunca se deben lanzar contra el proyecto
 * de verdad: crean y borran usuarios.
 */
function supabaseLocal() {
  try {
    const salida = execSync('supabase status -o env', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const leer = (k) => salida.match(new RegExp(`^${k}="(.*)"$`, 'm'))?.[1]
    return { VITE_SUPABASE_URL: leer('API_URL'), VITE_SUPABASE_ANON_KEY: leer('ANON_KEY') }
  } catch {
    // `ayudas.js` ya avisa con un mensaje claro al primer test.
    return {}
  }
}

// Puerto propio: así no reutiliza el `pnpm dev` que tengas abierto contra
// producción, que es justo lo que queremos evitar.
const PUERTO = 5174
const BASE = process.env.E2E_BASE_URL ?? `http://localhost:${PUERTO}`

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
    command: `pnpm dev --port ${PUERTO} --strictPort`,
    url: BASE,
    // Las variables de proceso ganan a las del .env en Vite.
    env: supabaseLocal(),
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
