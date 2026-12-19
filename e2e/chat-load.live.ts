import { expect, test, type APIRequestContext } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { skipTours } from './i18nScan'

/*  [launch-run-4 H4] วัดภาระ polling จริง: เปิดห้องแชทค้างไว้ CHAT_LOAD_MS (ค่าเริ่มต้น 5 นาที)
    นับ request /api/* แยกตาม endpoint + จำนวน 429 → ../launch-run-4/h4-load-<project>.json
    แล้วจำลองซ่อนแท็บ 60 วินาที (visibilityState = hidden) ต้องไม่มี poll ระหว่างนั้น */

const PASSWORD = 'LaunchPass123!'
const LOAD_MS = Number(process.env.CHAT_LOAD_MS ?? 5 * 60_000)
const HIDDEN_MS = 60_000

async function register(request: APIRequestContext, prefix: string) {
  const username = `${prefix}_${Math.random().toString(36).slice(2, 8)}`
  const res = await request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  const body = await res.json()
  const auth = { Authorization: `Bearer ${body.token}` }
  await request.patch('/api/users/me', { headers: auth, data: { mbtiType: 'INFP' } })
  await request.post('/api/tree/water', { headers: auth, data: {} })
  return { username, id: body.user.id as string, auth }
}

test('chat polling load over time: no 429, paused while hidden (H4)', async ({ page, request }, testInfo) => {
  test.setTimeout(LOAD_MS + HIDDEN_MS + 3 * 60_000)
  const a = await register(request, 'la')
  const b = await register(request, 'lb')
  await request.post(`/api/social/follow/${b.id}`, { headers: a.auth })
  await request.post(`/api/social/follow/${a.id}`, { headers: b.auth })

  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    // ให้เทสต์สั่ง "ซ่อนแท็บ" ได้ (Playwright ไม่มีปุ่มสลับแท็บจริงในโหมด headless)
    let hidden = false
    Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true })
    Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true })
    ;(window as unknown as { __setHidden: (h: boolean) => void }).__setHidden = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')) }
  })
  await page.goto('/login')
  await page.locator('form input').nth(0).fill(a.username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 2500)
  // ห้องแชทเป็น overlay ในหน้าสตอรี่ (ไม่มี URL ของตัวเอง) → เปิดผ่านเมนู แชท → แถวเพื่อน
  await page.locator('[data-tour="nav-story"]').first().click()
  await skipTours(page, 2000)
  const grid = page.locator('.story-grid-btn', { hasText: /^(แชท|Chat)/ }).first()
  const onScreen = await grid.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth }).catch(() => false)
  if (!onScreen) await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click()
  await grid.click()
  await skipTours(page, 1200)
  const row = page.locator('[data-testid="chat-list-row"]').first()
  if (await row.isVisible().catch(() => false)) await row.click()
  else await page.locator('.story-chat-new__item').first().click()
  await expect(page.locator('.story-chat__composer input')).toBeEnabled({ timeout: 15_000 })

  const counts: Record<string, number> = {}
  let status429 = 0
  let status5xx = 0
  let phase: 'visible' | 'hidden' | 'off' = 'visible'
  const hiddenCounts: Record<string, number> = {}
  page.on('response', (r) => {
    const u = new URL(r.url())
    if (!u.pathname.startsWith('/api/')) return
    const key = `${r.request().method()} ${u.pathname.replace(/[0-9a-f-]{36}/g, ':id')}`
    if (phase === 'visible') counts[key] = (counts[key] ?? 0) + 1
    if (phase === 'hidden') hiddenCounts[key] = (hiddenCounts[key] ?? 0) + 1
    if (r.status() === 429) status429++
    if (r.status() >= 500) status5xx++
  })

  const started = Date.now()
  await page.waitForTimeout(LOAD_MS)
  const visibleMs = Date.now() - started
  phase = 'hidden'
  await page.evaluate(() => (window as unknown as { __setHidden: (h: boolean) => void }).__setHidden(true))
  await page.waitForTimeout(HIDDEN_MS)
  phase = 'off'
  await page.evaluate(() => (window as unknown as { __setHidden: (h: boolean) => void }).__setHidden(false))

  const total = Object.values(counts).reduce((s, n) => s + n, 0)
  const threadPolls = Object.entries(counts).filter(([k]) => /^GET \/api\/messages\/:id$/.test(k)).reduce((s, [, n]) => s + n, 0)
  const listPolls = counts['GET /api/messages'] ?? 0
  const hiddenTotal = Object.values(hiddenCounts).reduce((s, n) => s + n, 0)
  const summary = {
    project: testInfo.project.name, visibleSeconds: Math.round(visibleMs / 1000), total,
    perMinute: +(total / (visibleMs / 60_000)).toFixed(1), threadPolls, listPolls, status429, status5xx,
    hiddenSeconds: HIDDEN_MS / 1000, hiddenRequests: hiddenTotal, counts, hiddenCounts,
  }
  writeFileSync(`../launch-run-4/h4-load-${testInfo.project.name}.json`, JSON.stringify(summary, null, 2))
  console.log(`[H4] ${JSON.stringify({ ...summary, counts: undefined, hiddenCounts: undefined })}`)

  expect(status429, '429 responses').toBe(0)
  expect(threadPolls, 'thread polled roughly every 3-5 s').toBeGreaterThanOrEqual(Math.floor(visibleMs / 5000) - 2)
  expect(threadPolls).toBeLessThanOrEqual(Math.ceil(visibleMs / 3000) + 3)
  expect(hiddenCounts[`GET /api/messages/:id`] ?? 0, 'no thread polls while hidden').toBe(0)
})
