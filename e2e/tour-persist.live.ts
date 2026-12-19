import { expect, test, type Browser, type Page } from '@playwright/test'
import { skipTours } from './i18nScan'

/*  [launch-run-3 งาน B] ทัวร์สอนใช้งานต้องไม่กลับมาบนบัญชีที่ผ่านทัวร์แล้ว
    สมัคร → ผ่านทัวร์หน้าแรก (กดข้าม) → ออกจากระบบ → ล็อกอินใหม่
      (1) context เดิม (เบราว์เซอร์เดิม)            → ต้องไม่เห็นทัวร์
      (2) context ใหม่ (เครื่องใหม่) บัญชีที่ใช้งานแล้ว (มี EXP) → ต้องไม่เห็นทัวร์ (กฎสำรองใน tourProgress.ts)
      (3) context ใหม่ บัญชีสมัครใหม่ยังไม่มีความคืบหน้า     → ยังเห็นทัวร์ (ข้อจำกัดจนกว่า backend จะเก็บ tourCompletedAt — DECISIONS-3)
    ภาพหน้าจอ: ../launch-run-3/qa-screenshots/tour-*.png */

const PASSWORD = 'LaunchPass123!'
const SHOTS = '../launch-run-3/qa-screenshots'
test.use({ actionTimeout: 10_000 })

async function prep(page: Page) {
  await page.addInitScript(() => { if (!localStorage.getItem('bloom:data-version')) localStorage.setItem('bloom:data-version', 'user-test-2026-10-06') })
}

async function login(page: Page, username: string) {
  await page.goto('/login')
  await page.locator('form input').nth(0).fill(username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/(mbti|dashboard)$/, { timeout: 30_000 })
}

/** เห็นกล่องทัวร์ภายใน ms ไหม */
async function tourAppears(page: Page, ms: number) {
  return page.locator('.bloom-tour').first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false)
}

async function logout(page: Page) {
  await skipTours(page, 1500)
  await page.locator('[data-tour="home-settings"]').first().click()
  await skipTours(page, 4000) // ทัวร์หน้าตั้งค่า (บัญชีใหม่) ขึ้นช้า
  const btn = page.locator('.settings-logout-btn').first()
  await btn.scrollIntoViewIfNeeded()
  await btn.click().catch(() => btn.click({ force: true }))
  await page.locator('.logout-lb-card__confirm').click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bloom:auth-token')), { timeout: 10_000 }).toBeFalsy()
}

async function registerAndFinishTour(page: Page) {
  const username = `tp_${Math.random().toString(36).slice(2, 8)}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  await login(page, username)
  await skipTours(page, 2000)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  expect(await tourAppears(page, 15_000), 'first visit shows the home tour').toBe(true)
  await skipTours(page, 6000)
  return username
}

async function newContextPage(browser: Browser, project: { use: Record<string, unknown> }) {
  const ctx = await browser.newContext({ ...(project.use as object), baseURL: 'http://localhost:5300' })
  const page = await ctx.newPage()
  await prep(page)
  return { ctx, page }
}

test('tour does not come back after logout/login (same context + new context)', async ({ page, browser }, testInfo) => {
  test.setTimeout(4 * 60_000)
  await prep(page)
  const username = await registerAndFinishTour(page)
  // ใช้งานจริงเล็กน้อย: รดน้ำต้นไม้ (ได้ EXP) → บัญชีนี้ "ใช้งานแล้ว"
  const water = await page.evaluate(async () => {
    const r = await fetch('/api/tree/water', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('bloom:auth-token')}`, 'Content-Type': 'application/json' }, body: '{}' })
    return r.status
  })
  expect(water, 'water tree').toBeLessThan(300)
  await logout(page)

  // (1) context เดิม
  await login(page, username)
  const sameCtx = await tourAppears(page, 12_000)
  await page.screenshot({ path: `${SHOTS}/tour-same-context-${testInfo.project.name}.png` })
  expect(sameCtx, 'same browser: tour must not reappear').toBe(false)

  // (2) context ใหม่ (เหมือนเครื่องใหม่ — storage ว่าง)
  const { ctx, page: p2 } = await newContextPage(browser, testInfo.project)
  await login(p2, username)
  const newCtx = await tourAppears(p2, 12_000)
  await p2.screenshot({ path: `${SHOTS}/tour-new-context-${testInfo.project.name}.png` })
  await ctx.close()
  expect(newCtx, 'new browser, used account: tour must not reappear').toBe(false)
})

test('brand-new account without progress on a new device still sees the tour (known limitation)', async ({ page, browser }, testInfo) => {
  test.setTimeout(3 * 60_000)
  await prep(page)
  const username = await registerAndFinishTour(page)
  const { ctx, page: p2 } = await newContextPage(browser, testInfo.project)
  await login(p2, username)
  const shown = await tourAppears(p2, 12_000)
  await ctx.close()
  test.info().annotations.push({ type: 'limitation', description: `tour shown on new device for no-progress account: ${shown}` })
  expect(shown).toBe(true)
})
