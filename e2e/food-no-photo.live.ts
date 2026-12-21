import { expect, test, type Page, type Request } from '@playwright/test'
import { skipTours } from './i18nScan'

/*  [launch-run-3 งาน C] เควสแคลอรี่ (phys-balanced-nutrients) ตอนปิด AI วิเคราะห์รูป (ค่าเริ่มต้นของ build นี้)
    จดทุก request ระหว่างทำเควส แล้วยืนยันว่า "ไม่มีการอัปโหลดรูปไปที่ใดเลย" (ไม่ขอ signed URL, ไม่ PUT, ไม่เรียก OpenAI)
    1) backend ตั้ง requiresPhotos = 0 (จำลองด้วยการแก้คำตอบ GET /api/quests — สถานะหลังเปลี่ยน config ตาม DEPLOY_CHECKLIST-3)
       → ไม่มีกล้อง ไปหน้าเลือกเมนูทันที บันทึก 3 มื้อ → ส่งเควสด้วย photoPaths: []
    2) backend ตามจริงของ DB ทดสอบ — [launch-run-5] seed ตั้ง requiresPhotos = 0 แล้ว → ต้องไม่มีขั้นถ่ายรูป/กล้อง */

const PASSWORD = 'LaunchPass123!'
const SHOTS = process.env.LIVE_SHOTS ?? '../launch-run-3/qa-screenshots' // [launch-run-5] LIVE_SHOTS
test.use({ actionTimeout: 10_000 })

const isUpload = (r: Request) =>
  /photo-upload-url|\/storage\/v1\/|openai\.com|__fake-upload/.test(r.url()) || (r.method() === 'PUT' && !r.url().includes('/api/'))

async function loginNewUser(page: Page) {
  await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))
  const username = `fd_${Math.random().toString(36).slice(2, 8)}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  await page.goto('/login')
  await page.locator('form input').nth(0).fill(username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await skipTours(page, 2000)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 12_000)
}

async function openFoodQuest(page: Page) {
  // เมนูหมวดเควสเป็นแบบกดเปิด/ปิด และทัวร์อาจขึ้นทับ → ลองซ้ำจนเข้าเควสได้
  for (let attempt = 0; attempt < 4; attempt++) {
    await skipTours(page, 1500)
    for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')
    await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
    await page.waitForTimeout(500)
    await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
    await skipTours(page, 2500)
    await page.locator('.quest-floating-menu button').nth(1).click({ timeout: 3000 }).catch(() => {})
    await skipTours(page, 2500)
    // แถวสุดท้ายอยู่ใต้แถบเมนูล่างที่จอ 1280x720 → เลื่อนให้อยู่กลางจอก่อนกด (คลิกแบบ force จะโดนแถบเมนูแทน)
    const row = page.locator('.quest-gate-view__row:has(img[alt*="แคลอรี่"]), .quest-gate-view__row:has(img[alt*="Balanced"]), .quest-gate-view__row:has-text("แคลอรี่")').first()
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {})
    await row.click({ timeout: 3000 }).catch(() => {})
    await skipTours(page, 2500)
    if (await page.getByTestId('food-log-meal').isVisible().catch(() => false)) return
  }
  await page.screenshot({ path: `${SHOTS}/food-open-fail.png` })
  await expect(page.getByTestId('food-log-meal')).toBeVisible({ timeout: 5_000 })
}

test('food quest with AI vision off: no photo step, nothing uploaded', async ({ page }, testInfo) => {
  test.setTimeout(5 * 60_000)
  const uploads: string[] = []
  page.on('request', (r) => { if (isUpload(r)) uploads.push(`${r.method()} ${r.url()}`) })
  // จำลอง backend หลังเปลี่ยน config: requiresPhotos = 0
  await page.route('**/api/quests', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const res = await route.fetch()
    const rows = await res.json() as Array<Record<string, unknown>>
    const patched = rows.map((q) => q.code === 'phys-balanced-nutrients' ? { ...q, config: { ...(q.config as object), requiresPhotos: 0 } } : q)
    await route.fulfill({ response: res, json: patched })
  })
  let completeBody: unknown = null
  await page.route('**/api/quest-logs/complete', async (route) => {
    completeBody = route.request().postDataJSON()
    await route.continue()
  })

  await loginNewUser(page)
  await openFoodQuest(page)
  for (let meal = 0; meal < 3; meal++) {
    await page.getByTestId('food-log-meal').click()
    await expect(page.locator('.camera-fullscreen-container')).toHaveCount(0)
    await expect(page.locator('.food-picker__photo')).toHaveCount(0)
    await page.locator('.food-picker__item').first().click()
    await page.locator('.food-picker__actions .lb-btn:not(.lb-btn--ghost)').click()
    await page.waitForTimeout(600)
  }
  await page.screenshot({ path: `${SHOTS}/food-no-photo-${testInfo.project.name}.png` })
  await page.locator('.balanced-nutrients__btn--primary').click()
  await expect.poll(() => completeBody, { timeout: 15_000 }).not.toBeNull()
  expect((completeBody as { payload?: { photoPaths?: unknown } }).payload?.photoPaths).toEqual([])
  expect(uploads, 'no photo upload of any kind').toEqual([])
})

/* [launch-run-5] seed ของ DB ทดสอบตั้ง requiresPhotos = 0 แล้ว (ตาม DEPLOY_CHECKLIST-3) — ข้อนี้ใช้ค่าจริงจาก backend
   ไม่แก้คำตอบ API: ยืนยันค่า config ก่อน แล้วต้องไม่มีขั้นถ่ายรูป/กล้อง และไม่มีการอัปโหลดใดๆ */
test('food quest with real backend config (requiresPhotos = 0): no photo step', async ({ page }) => {
  test.setTimeout(3 * 60_000)
  const uploads: string[] = []
  page.on('request', (r) => { if (isUpload(r)) uploads.push(`${r.method()} ${r.url()}`) })
  await loginNewUser(page)
  const quests = await page.evaluate(async () => {
    const t = localStorage.getItem('bloom:auth-token')
    const r = await fetch('/api/quests', { headers: { Authorization: `Bearer ${t}` } })
    return r.json()
  }) as Array<{ code?: string; config?: { requiresPhotos?: number } }>
  const food = quests.find((q) => q.code === 'phys-balanced-nutrients')
  expect(food?.config?.requiresPhotos ?? 0, 'test DB config: requiresPhotos').toBe(0)
  await openFoodQuest(page)
  await page.getByTestId('food-log-meal').click()
  await expect(page.locator('.food-picker')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.camera-fullscreen-container')).toHaveCount(0)
  await expect(page.locator('.food-picker__photo')).toHaveCount(0)
  expect(uploads, 'no photo upload of any kind').toEqual([])
})
