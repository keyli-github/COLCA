import { defineConfig } from '@playwright/test';

// Puertos propios y base de pruebas: no toca lo que tengas abierto con `pnpm dev`.
const API = 4100;
const WEB = 3100;
const ci = !!process.env.CI;

export default defineConfig({
  testDir: 'pruebas',
  forbidOnly: ci,
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB}`, locale: 'es-PE', trace: 'retain-on-failure',
    // En tu PC usa el Chrome instalado; en GitHub, el de Playwright.
    channel: ci ? undefined : 'chrome',
  },
  projects: [
    { name: 'celular', use: { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true } },
    { name: 'computadora', use: { viewport: { width: 1366, height: 768 } } },
  ],
  webServer: [
    {
      command: 'node ../api/dist/main.js', url: `http://localhost:${API}/api/salud`,
      env: { PORT: String(API), DATABASE_URL: process.env.DATABASE_URL_PRUEBA ?? '', DEV_LOGIN: '1' },
    },
    { command: `node pruebas/servidor-web.mjs ${WEB} ${API}`, url: `http://localhost:${WEB}`, timeout: 180_000 },
  ],
});
