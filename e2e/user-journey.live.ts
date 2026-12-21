import { expect, test, type Page } from '@playwright/test'
import { assertEnglish, forceEnglish, skipTours, thaiOnScreen } from './i18nScan'

/*  [launch-run-2 งาน H] ทดสอบแบบผู้ใช้จริงครบเส้นทาง — โหมด live กับ backend ท้องถิ่น (DB ทดสอบเท่านั้น)
    สมัครผ่านฟอร์มจริง → ล็อกอิน → MBTI → ทำเควส (ตั้งเป้าหมาย) → ร้านค้า → เช็คอินอารมณ์ → โพสอิท (คงอยู่หลังรีเฟรช)
    → กระดานอันดับ → เปลี่ยนรหัสผ่าน → ออกจากระบบ → ล็อกอินด้วยรหัสใหม่ (รหัสเก่าต้องใช้ไม่ได้)
    รันทั้งภาษาไทย/อังกฤษ × desktop/phone-360 (2 โปรเจกต์ใน playwright.live.config.ts)
    ภาพหน้าจอแต่ละขั้น → ../launch-run-2/qa-screenshots/journey-<lang>-<project>-<step>.png */

// [launch-run-5] LIVE_SHOTS เลือกโฟลเดอร์ภาพได้ ไม่ทับหลักฐานรอบก่อน
const SHOTS = process.env.LIVE_SHOTS ?? '../launch-run-3/qa-screenshots'
const PASSWORD = 'LaunchPass123!'
const NEW_PASSWORD = 'LaunchPass456!'

test.use({ actionTimeout: 10_000 })

async function token(page: Page) {
  return page.evaluate(() => localStorage.getItem('bloom:auth-token'))
}

async function api<T = unknown>(page: Page, path: string): Promise<T> {
  return page.evaluate(async (p) => {
    const t = localStorage.getItem('bloom:auth-token')
    const r = await fetch(`/api${p}`, { headers: { Authorization: `Bearer ${t}` } })
    return r.json()
  }, path)
}

async function closeOverlays(page: Page) {
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
}

async function goHome(page: Page) {
  await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
  await skipTours(page, 1200)
}

for (const lang of ['th', 'en'] as const) {
  test(`user journey (${lang})`, async ({ page }, testInfo) => {
    test.setTimeout(8 * 60_000)
    const shot = (step: string) => page.screenshot({ path: `${SHOTS}/journey-${lang}-${testInfo.project.name}-${step}.png` })
    const problems: string[] = []
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.request().method()} ${r.url()}`) })
    const thaiLeft: Record<string, string[]> = {}
    const checkLang = async (step: string) => {
      if (lang !== 'en') return
      const left = await thaiOnScreen(page)
      if (left.length) thaiLeft[step] = left
    }

    if (lang === 'en') await forceEnglish(page)
    else await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))

    // ── 1) สมัครผ่านฟอร์มจริง ──
    const rand = Math.random().toString(36).slice(2, 8)
    const username = `uj${lang}_${rand}`
    await page.goto('/register')
    await page.locator('form input[type="email"]').fill(`${username}@example.com`)
    await page.locator('form input:not([type])').first().fill(username)
    await page.locator('form input[type="password"]').first().fill(PASSWORD)
    const selects = page.locator('form select')
    const n = await selects.count()
    for (let i = 0; i < n; i++) await selects.nth(i).selectOption({ index: 1 + (i === 2 ? 20 : 0) }).catch(() => selects.nth(i).selectOption({ index: 1 }))
    await page.locator('form input[type="number"]').nth(0).fill('165')
    await page.locator('form input[type="number"]').nth(1).fill('58')
    await checkLang('register')
    await shot('01-register')
    await page.locator('form button[type="submit"]').click()
    // สมัครเสร็จ → เข้าสู่ระบบอัตโนมัติ (ไป MBTI) หรือพากลับหน้าล็อกอิน
    await expect(page).toHaveURL(/\/(mbti|login)$/, { timeout: 30_000 })
    if (page.url().endsWith('/login')) {
      await page.locator('form input').nth(0).fill(username)
      await page.locator('form input').nth(1).fill(PASSWORD)
      await page.locator('form button[type="submit"]').click()
    }
    await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
    expect(await token(page), 'token after register/login').toBeTruthy()
    await skipTours(page, 2500)
    await checkLang('mbti')
    await page.locator('.mbti-select-card').first().click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
    await skipTours(page, 12_000)
    await closeOverlays(page)
    if (lang === 'en') await assertEnglish(page)
    await checkLang('home')
    await shot('02-home')
    const me0 = await api<{ coins?: number; data?: { coins?: number } }>(page, '/users/me')
    const coins0 = me0.coins ?? me0.data?.coins ?? 0

    // ── 2) เควส: ตั้งเป้าหมาย (know-active-focus) ──
    await page.locator('[data-tour="nav-quests"] a').click()
    await skipTours(page, 2500)
    await page.locator('.quest-floating-menu button').first().click().catch(() => {})
    await skipTours(page, 1500)
    await page.locator('.learning-quest-map__node').first().click({ force: true })
    await skipTours(page, 2000)
    await expect(page.locator('#af-skill')).toBeVisible({ timeout: 15_000 })
    await page.locator('#af-skill').fill('SQL joins')
    await page.locator('#af-improve').fill('Write 5 queries without looking at answers')
    await page.locator('.qg-chips .qg-chip').nth(3).click()
    await checkLang('quest-active-focus')
    await shot('03-quest')
    await page.locator('.game-shell .qg-btn').click()
    await page.waitForTimeout(2500)
    await checkLang('quest-reward')
    await shot('04-quest-done')
    await expect.poll(async () => {
      const logs = await api<{ data?: unknown[] } | unknown[]>(page, '/quests/logs/me?page=1&pageSize=50')
      return JSON.stringify(logs).includes('know-active-focus')
    }, { message: 'quest log saved on backend', timeout: 15_000 }).toBe(true)
    await closeOverlays(page)
    await page.locator('.game-shell__close').click().catch(() => {})
    await page.waitForTimeout(800)
    await closeOverlays(page)

    // ── 3) ร้านค้า: เปิดสินค้า กดซื้อ — มีเหรียญพอต้องซื้อได้ ไม่พอต้องขึ้นข้อความสุภาพ ──
    await goHome(page)
    const me1 = await api<{ coins?: number; data?: { coins?: number } }>(page, '/users/me')
    const coins1 = me1.coins ?? me1.data?.coins ?? 0
    expect(coins1, 'quest reward coins').toBeGreaterThan(coins0)
    await page.locator('[data-tour="nav-shop"] a').click()
    await skipTours(page, 2500)
    await checkLang('shop')
    const card = page.locator('[data-tour="shop-grid"] > [role="button"]').first()
    await card.click()
    const dialog = page.locator('.shop-dialog')
    await expect(dialog).toBeVisible()
    await checkLang('shop-dialog')
    await shot('05-shop-dialog')
    await dialog.locator('.soft-btn--gold').click()
    await page.waitForTimeout(1500)
    if (await dialog.isVisible().catch(() => false)) {
      const err = dialog.locator('.shop-dialog__error')
      await expect(err, 'not enough coins → polite error in the dialog').toBeVisible()
      await checkLang('shop-error')
      await shot('06-shop-result')
      await dialog.locator('.soft-btn--ghost').click().catch(() => closeOverlays(page))
    } else {
      await shot('06-shop-result')
    }
    await closeOverlays(page)

    // ── 4) เช็คอินอารมณ์ + โพสอิท (ต้องอยู่หลังรีเฟรช) ──
    await goHome(page)
    await page.locator('[data-tour="home-mood"]').first().click()
    await skipTours(page, 3500) // ทัวร์เช็คอินอารมณ์ครั้งแรกเด้งทับ modal
    const note = `journey ${lang} ${rand}`
    await page.locator('.mood-checkin-textarea').fill(note)
    await page.locator('.mood-checkin-mood-btn').first().click()
    await checkLang('mood')
    await shot('07-mood')
    await page.locator('.mood-checkin-submit-btn').click()
    const postIt = page.locator('.postit-layer__note', { hasText: note.slice(0, 18) })
    await expect(postIt, 'post-it from mood note').toBeVisible({ timeout: 15_000 })
    await page.reload()
    await skipTours(page, 4000)
    await closeOverlays(page)
    await expect(postIt, 'post-it after reload').toBeVisible({ timeout: 15_000 })
    await checkLang('home-after-reload')
    await shot('08-postit-after-reload')

    // ── 5) กระดานอันดับ ──
    await page.locator('[data-tour="home-friends"]').first().click()
    await skipTours(page, 3500)
    await page.waitForTimeout(1500)
    await checkLang('leaderboard')
    await shot('09-leaderboard')
    await closeOverlays(page)

    // ── 6) เปลี่ยนรหัสผ่าน ──
    await page.locator('[data-tour="home-settings"]').first().click()
    await skipTours(page, 4000)
    await page.getByRole('button', { name: lang === 'th' ? /เปลี่ยนรหัสผ่าน/ : /Change password/i }).first().click()
    const pw = page.locator('form input[type="password"]')
    await expect(pw).toHaveCount(3)
    await pw.nth(0).fill(PASSWORD)
    await pw.nth(1).fill(NEW_PASSWORD)
    await pw.nth(2).fill(NEW_PASSWORD)
    await checkLang('change-password')
    await shot('10-change-password')
    const changeReq = page.waitForResponse((r) => /password/i.test(r.url()) && r.request().method() !== 'GET')
    await page.locator('form button[type="submit"]').click()
    const changeRes = await changeReq
    expect(changeRes.status(), 'change password status').toBeLessThan(300)
    await page.waitForTimeout(1000)
    await shot('11-change-password-done')
    await closeOverlays(page)

    // ── 7) ออกจากระบบ ──
    if (!(await page.locator('.settings-logout-btn').isVisible().catch(() => false))) {
      await page.locator('[data-tour="home-settings"]').first().click()
      await skipTours(page, 800)
    }
    await page.locator('.settings-logout-btn').click()
    await page.locator('.logout-lb-card__confirm').click()
    await expect.poll(() => token(page), { message: 'token cleared on logout', timeout: 10_000 }).toBeFalsy()
    await shot('12-logged-out')

    // ── 8) รหัสเก่าใช้ไม่ได้ / รหัสใหม่ใช้ได้ ──
    const oldLogin = await page.request.post('/api/auth/login', { data: { username, password: PASSWORD } })
    expect(oldLogin.status(), 'old password rejected').toBeGreaterThanOrEqual(400)
    await page.goto('/login')
    await page.locator('form input').nth(0).fill(username)
    await page.locator('form input').nth(1).fill(NEW_PASSWORD)
    await page.locator('form button[type="submit"]').click()
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
    await shot('13-login-new-password')

    expect(problems, 'no page errors / 5xx').toEqual([])
    expect(thaiLeft, 'EN mode: no Thai on journey screens').toEqual({})
  })
}
