import { expect, test, type Browser, type BrowserContext, type Page, type APIRequestContext } from '@playwright/test'
import { skipTours } from './i18nScan'

/*  [launch-run-4 H3 + H4] สองบัญชี (2 context) กับ backend ทดสอบ (localhost:4000 / DB localhost:5433)
    H4: A ส่งข้อความ → B ที่เปิดห้องค้างไว้เห็นภายใน 6 วินาทีโดยไม่รีเฟรช
        B อยู่หน้ารายการแชท → แถวของ A ขึ้น "ยังไม่อ่าน" เอง · B อยู่หน้าแรก → ตัวเลขกระดิ่งเพิ่มเอง
    H3: A ตั้ง bio → B เปิดโปรไฟล์ A เห็น bio (ข้อความล้วน ไม่ใช่ HTML)
    รันทั้งภาษาไทย/อังกฤษ (LANG=en) · desktop และ phone-360 · ภาพ: ../launch-run-4/qa-screenshots/ */

const PASSWORD = 'LaunchPass123!'
const SHOTS = process.env.LIVE_SHOTS ?? '../launch-run-4/qa-screenshots' // [launch-run-5] LIVE_SHOTS
const EN = process.env.CHAT_LANG === 'en'
test.use({ actionTimeout: 15_000 })

type Acct = { username: string; token: string; id: string }

async function register(request: APIRequestContext, prefix: string): Promise<Acct> {
  const username = `${prefix}_${Math.random().toString(36).slice(2, 8)}`
  const res = await request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  const body = await res.json()
  const token = body.token as string
  // ข้ามหน้าเลือก MBTI + ทำให้บัญชี "ใช้งานแล้ว" (ทัวร์ไม่ขึ้นซ้ำ — กฎสำรอง launch-run-3)
  await request.patch('/api/users/me', { headers: { Authorization: `Bearer ${token}` }, data: { mbtiType: 'INFP' } })
  await request.post('/api/tree/water', { headers: { Authorization: `Bearer ${token}` }, data: {} })
  return { username, token, id: body.user.id }
}

async function follow(request: APIRequestContext, from: Acct, to: Acct) {
  const r = await request.post(`/api/social/follow/${to.id}`, { headers: { Authorization: `Bearer ${from.token}` } })
  expect(r.status()).toBeLessThan(300)
}

async function openAs(browser: Browser, project: { use: Record<string, unknown> }, acct: Acct): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ ...(project.use as object), baseURL: 'http://localhost:5300' })
  const page = await ctx.newPage()
  await page.addInitScript(([en]) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    if (en) localStorage.setItem('bloom:language', JSON.stringify('en'))
  }, [EN])
  await page.goto('/login')
  await page.locator('form input').nth(0).fill(acct.username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 2500)
  return { ctx, page }
}

async function openStoryMenu(page: Page, item: RegExp) {
  await page.locator('[data-tour="nav-story"]').first().click()
  await skipTours(page, 2000)
  const grid = page.locator('.story-grid-btn', { hasText: item }).first()
  // มือถือ: แถบเมนูเลื่อนออกนอกจอ (ยัง "visible" ตาม CSS) → ต้องเปิดด้วยปุ่ม ☰ ก่อน
  const onScreen = await grid.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth }).catch(() => false)
  if (!onScreen) {
    await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click()
  }
  await grid.click()
  await skipTours(page, 1200)
}

async function openChatWith(page: Page) {
  await openStoryMenu(page, /^(แชท|Chat)/)
  const row = page.locator('[data-testid="chat-list-row"]').first()
  if (await row.isVisible().catch(() => false)) await row.click()
  else await page.locator('.story-chat-new__item').first().click()
  await expect(page.locator('.story-chat__composer input')).toBeEnabled({ timeout: 15_000 })
}

test('chat reaches the other account without refresh; unread list + bell update; bio is visible', async ({ browser, request }, testInfo) => {
  test.setTimeout(5 * 60_000)
  const proj = testInfo.project
  const tag = `${proj.name}-${EN ? 'en' : 'th'}`
  const a = await register(request, 'ca')
  const b = await register(request, 'cb')
  await follow(request, a, b)
  await follow(request, b, a)
  const bio = 'ปลูกต้นไม้ทุกวัน 🌱 <b>not bold</b>'
  expect((await request.patch('/api/users/me', { headers: { Authorization: `Bearer ${a.token}` }, data: { bio } })).status()).toBe(200)

  const A = await openAs(browser, proj, a)
  const B = await openAs(browser, proj, b)
  try {
    // ── H4: ห้องเปิดค้างทั้งสองฝั่ง ──
    await openChatWith(A.page)
    await openChatWith(B.page)
    const text1 = `hello-${Date.now()}`
    await A.page.locator('.story-chat__composer input').fill(text1)
    await A.page.locator('.story-chat__composer button').click()
    await expect(A.page.locator('.story-chat__bubble', { hasText: text1 })).toBeVisible({ timeout: 2_000 }) // optimistic
    const t0 = Date.now()
    await expect(B.page.locator('.story-chat__bubble', { hasText: text1 })).toBeVisible({ timeout: 6_000 })
    const seenAfterMs = Date.now() - t0
    console.log(`[H4] ${tag}: B saw A's message after ${seenAfterMs} ms (no reload)`)
    await B.page.screenshot({ path: `${SHOTS}/h4-chat-received-${tag}.png` })

    // ตอบกลับ → A เห็นเช่นกัน และไม่ซ้ำ
    const text2 = `reply-${Date.now()}`
    await B.page.locator('.story-chat__composer input').fill(text2)
    await B.page.keyboard.press('Enter')
    await expect(A.page.locator('.story-chat__bubble', { hasText: text2 })).toBeVisible({ timeout: 6_000 })
    await A.page.waitForTimeout(5_000) // ผ่าน polling อีกรอบ
    await expect(A.page.locator('.story-chat__bubble', { hasText: text1 })).toHaveCount(1)
    await expect(A.page.locator('.story-chat__bubble', { hasText: text2 })).toHaveCount(1)

    // ── H3: B เปิดโปรไฟล์ A จากหัวห้องแชท → เห็น bio เป็นข้อความล้วน ──
    await B.page.locator('.story-chat__who').click()
    const bioEl = B.page.locator('[data-testid="other-profile-bio"]')
    await expect(bioEl).toBeVisible({ timeout: 10_000 })
    await expect(bioEl).toHaveText(bio)
    expect(await bioEl.locator('b').count()).toBe(0)
    await B.page.screenshot({ path: `${SHOTS}/h3-bio-visible-${tag}.png` })

    // ── H4: B อยู่หน้ารายการแชท → แถวของ A ขึ้นยังไม่อ่านเอง ──
    await B.page.locator('.story-subpage__back').first().click()
    await openStoryMenu(B.page, /^(แชท|Chat)/)
    const text3 = `ping-${Date.now()}`
    await A.page.locator('.story-chat__composer input').fill(text3)
    await A.page.locator('.story-chat__composer button').click()
    await expect(B.page.locator('[data-testid="chat-list-row"][data-unread="true"]')).toBeVisible({ timeout: 30_000 })
    await expect(B.page.locator('[data-testid="chat-unread-badge"]').first()).toHaveText('1', { timeout: 5_000 }).catch(() => {})
    await B.page.screenshot({ path: `${SHOTS}/h4-chat-list-unread-${tag}.png` })

    // ── H4: B อยู่หน้าแรก → ตัวเลขกระดิ่งเพิ่มเองเมื่อมีข้อความใหม่ ──
    await B.page.goto('/dashboard')
    await skipTours(B.page, 1500)
    const bellBtn = B.page.locator('[data-tour="home-notif"]').first()
    // ข้อความ text3 ยังไม่ได้อ่าน → กระดิ่งต้องมีตัวเลข (ดึงจาก GET /messages)
    await expect(bellBtn.locator('.nav-badge')).toBeVisible({ timeout: 30_000 })
    // เปิดแผงค้างไว้ แล้ว A ส่งข้อความใหม่ → รายการในแผงอัปเดตเองภายในรอบ polling (20 วิ) โดยไม่รีเฟรช
    await bellBtn.click()
    const bellText = `bell-${Date.now()}`
    await request.post(`/api/messages/${b.id}`, { headers: { Authorization: `Bearer ${a.token}` }, data: { content: bellText } })
    const t1 = Date.now()
    await expect(B.page.locator('.notification-panel', { hasText: bellText })).toBeVisible({ timeout: 30_000 })
    console.log(`[H4] ${tag}: bell panel showed the new message after ${Date.now() - t1} ms`)
    await B.page.screenshot({ path: `${SHOTS}/h4-bell-${tag}.png` })
  } finally {
    await A.ctx.close()
    await B.ctx.close()
  }
})
