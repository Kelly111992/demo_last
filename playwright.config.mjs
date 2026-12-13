// Pruebas de punta a punta de las demos (npx playwright test).
// Las páginas se sirven desde demos-ia en el puerto 4410; el chat usa la IA de
// producción y los guardados se simulan (ver e2e/helpers.mjs).
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.mjs/,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-reporte' }]],
  outputDir: 'e2e-resultados',
  use: {
    baseURL: 'http://127.0.0.1:4410',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'compu', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'celular', use: { ...devices['Pixel 7'] }, grep: /@celular/ },
  ],
  webServer: {
    command: 'python3 -m http.server 4410 --bind 127.0.0.1 --directory demos-ia',
    url: 'http://127.0.0.1:4410/',
    reuseExistingServer: true,
  },
});
