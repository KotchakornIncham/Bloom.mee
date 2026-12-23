import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { skipTours } from './i18nScan'

/*  [launch-run-11 L1] โปรไฟล์คำขอจริงของแอป (production build: LIVE_PREVIEW=1) ใช้ออกแบบผู้ใช้จำลองของ loadtest
    และคำนวณภาระต่อผู้ใช้ต่อนาที (L4) — นับ /api ต่อเส้นทาง แยกช่วง:
      startup (ล็อกอิน → หน้าแรก 60 วิ) · home-idle (เปิดหน้าแรกค้าง 3 นาที) · chat-list (60 วิ)
      · chat-thread (อยู่ในห้องแชท 60 วิ) · hidden (ซ่อนแท็บ 60 วิ ต้องไม่มี poll)
    รันเฉพาะเมื่อตั้ง REQ_PROFILE=1 · ผล → ../launch-run-11/request-profile-<RP_LABEL>-<project>.json */

test.skip(!process.env.REQ_PROFILE, 'set REQ_PROFILE=1')
test.setTimeout(10 * 60_000)

const PASSWORD = 'LaunchPass123!'
const OUT = process.env.RP_OUT ?? '../launch-run-11'

async function register(request: APIRequestContext, prefix: string) {
  const username = `${prefix}_${Math.random().toString(36).slice(2, 8)}`
  const res = await request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  const body = await res.json()
  const auth = { Authorization: `Bearer ${body.token}` }
  await request.patch('/api/users/me', { headers: auth, data: { mbtiType: 'INFP' } })
  return { username, id: body.user.id as string, auth }
}

const norm = (p: string) => p.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id').replace(/\/\d+(?=\/|$)/g, '/:n')

async function openChatThread(page: Page) {
  await page.locator('[data-tour="nav-story"]').first().click()
  await skipTours(page, 2000)
  const grid = page.locator('.story-grid-btn', { hasText: /^(แชท|Chat)/ }).first()
  const onScreen = await grid.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth }).catch(() => false)
  if (!onScreen) await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click()
  await grid.click()
  await skipTours(page, 1200)
}

test('request profile per phase (L1/L4)', async ({ page, request }, testInfo) => {
  mkdirSync(OUT, { recursive: true })
  const a = await register(request, 'rp')
  const b = await register(request, 'rq')
  await request.post(`/api/social/follow/${b.id}`, { headers: a.auth })
  await request.post(`/api/social/follow/${a.id}`, { headers: b.auth })

  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    let hidden = false
    Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true })
    Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true })
    ;(window as unknown as { __setHidden: (h: boolean) => void }).__setHidden = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')) }
  })

  type Phase = 'startup' | 'home-idle' | 'chat-list' | 'chat-thread' | 'hidden' | 'off'
  let phase: Phase = 'startup'
  const phases: Record<string, { counts: Record<string, number>; startedAt: number; endedAt?: number }> = {}
  const statuses: Record<number, number> = {}
  const begin = (p: Phase) => {
    if (phases[phase]) phases[phase].endedAt = Date.now()
    phase = p
    if (p !== 'off') phases[p] = { counts: {}, startedAt: Date.now() }
  }
  begin('startup')
  page.on('response', (r) => {
    const u = new URL(r.url())
    if (!u.pathname.startsWith('/api/')) return
    statuses[r.status()] = (statuses[r.status()] ?? 0) + 1
    if (phase === 'off') return
    const key = `${r.request().method()} ${norm(u.pathname)}${u.search.includes('types=all') ? '?types=all' : ''}`
    phases[phase].counts[key] = (phases[phase].counts[key] ?? 0) + 1
  })

  await page.goto('/login')
  await page.locator('form input').nth(0).fill(a.username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 8000)
  await page.waitForTimeout(Math.max(0, 60_000 - (Date.now() - phases.startup.startedAt)))

  begin('home-idle')
  await page.waitForTimeout(180_000)

  begin('chat-list')
  await openChatThread(page)
  await page.waitForTimeout(60_000)

  begin('chat-thread')
  const row = page.locator('[data-testid="chat-list-row"]').first()
  if (await row.isVisible().catch(() => false)) await row.click()
  else await page.locator('.story-chat-new__item').first().click()
  await expect(page.locator('.story-chat__composer input')).toBeEnabled({ timeout: 15_000 })
  await page.waitForTimeout(60_000)

  begin('hidden')
  await page.evaluate(() => (window as unknown as { __setHidden: (h: boolean) => void }).__setHidden(true))
  await page.waitForTimeout(60_000)
  await page.evaluate(() => (window as unknown as { __setHidden: (h: boolean) => void }).__setHidden(false))
  begin('off')

  const summary = Object.fromEntries(Object.entries(phases).map(([k, v]) => {
    const sec = ((v.endedAt ?? Date.now()) - v.startedAt) / 1000
    const total = Object.values(v.counts).reduce((s, n) => s + n, 0)
    return [k, { seconds: Math.round(sec), total, perMinute: +(total / (sec / 60)).toFixed(2), perRoute: Object.fromEntries(Object.entries(v.counts).sort((x, y) => y[1] - x[1])) }]
  }))
  writeFileSync(`${OUT}/request-profile-${process.env.RP_LABEL ?? 'run'}-${testInfo.project.name}.json`, JSON.stringify({ phases: summary, statuses }, null, 2))
  console.log(JSON.stringify(summary, null, 1))
  expect(summary.hidden.total).toBe(0)
})
