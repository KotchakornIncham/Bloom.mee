import { defineConfig, devices } from '@playwright/test'

/*  e2e โหมดเชื่อมจริง (live) กับ backend ท้องถิ่นที่ต่อ DB ทดสอบเท่านั้น
    ────────────────────────────────────────────────────────────────────────────
    1) backend:  cd ../bloom-me-project && PORT=4000 npx tsx scripts/test-db-run.ts -- tsx src/server.ts
       (test-db-run ตรวจว่า .env.test ชี้ localhost:5433 และไม่โหลด .env จริง)
    2) รัน:      npx playwright test -c playwright.live.config.ts
    dev server ถูกเปิดให้เองที่พอร์ต 5300 ด้วย VITE_API_MODE=live + proxy /api → localhost:4000
    (ตั้งเป็น env ของคำสั่งนี้เท่านั้น ไม่แตะไฟล์ .env) · ภาพหน้าจอเก็บที่ ../launch-run/qa-screenshots */
const PORT = 5300
const BACKEND = process.env.LIVE_BACKEND_URL ?? 'http://localhost:4000'

if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BACKEND)) {
  throw new Error('LIVE_BACKEND_URL must be a local backend (localhost/127.0.0.1)')
}

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.live.ts',
  timeout: 120_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'phone-360', use: { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 }, channel: 'chrome' } },
  ],
  webServer: {
    // LIVE_PREVIEW=1 → ทดสอบกับ production build (ไม่มี StrictMode รัน effect ซ้ำแบบ dev) ใช้ตอนนับคำขอ
    command: process.env.LIVE_PREVIEW
      ? `npx vite build && npx vite preview --port ${PORT} --strictPort`
      : `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_API_MODE: 'live',
      VITE_API_BASE_URL: '/api',
      VITE_DEV_API_TARGET: BACKEND,
    },
  },
})
