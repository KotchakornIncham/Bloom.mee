import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { assertEnglish, forceEnglish, skipTours, thaiOnScreen } from './i18nScan'

/*  [launch-run-2 งาน D] โหมดภาษาอังกฤษ: หน้าหลักทุกหน้าต้องไม่มีตัวอักษรไทยหลงเหลือ
    ยกเว้นข้อความที่ผู้ใช้พิมพ์เอง (ชื่อผู้ใช้ภาษาไทย/โพสต์/โพสอิท) — บัญชีทดสอบนี้ใช้ชื่ออังกฤษล้วน
    ตรวจทั้งข้อความที่มองเห็น และ placeholder / aria-label / title / alt
    รายการที่เจอทั้งหมดเขียนไว้ที่ ../launch-run-2/i18n-en-thai-left-<project>.json */

const PASSWORD = 'LaunchPass123!'
test.use({ actionTimeout: 6000 })

test('EN mode: no Thai left on the main pages', async ({ page }, testInfo) => {
  test.setTimeout(8 * 60_000)
  const found: Record<string, string[]> = {}
  // [launch-run-5] LIVE_OUT เลือกโฟลเดอร์ผลได้ ไม่ทับหลักฐานรอบก่อน
  const save = () => writeFileSync(`${process.env.LIVE_OUT ?? '../launch-run-2'}/i18n-en-thai-left-${testInfo.project.name}.json`, JSON.stringify(found, null, 2))
  const record = async (view: string) => {
    await page.waitForTimeout(700)
    const left = await thaiOnScreen(page)
    if (left.length) found[view] = left
    save()
  }
  const closeOverlays = async () => {
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
  }

  await forceEnglish(page)
  for (const path of ['/', '/login', '/register']) {
    await page.goto(path)
    await page.waitForTimeout(1200)
    await assertEnglish(page)
    await record(path)
  }

  const rand = Math.random().toString(36).slice(2, 8)
  const username = `en_${rand}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  await page.goto('/login')
  const inputs = page.locator('form input')
  await inputs.nth(0).fill(username)
  await inputs.nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await page.waitForTimeout(1200)
  await record('mbti (+tour)')
  await skipTours(page, 2500)
  await record('mbti')
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await page.waitForTimeout(4000)
  await record('home (+intro/tour)')
  await skipTours(page, 12_000)
  await assertEnglish(page)
  await record('home')

  for (const [view, sel] of [
    ['tree-info', '[data-tour="home-tree-info"]'],
    ['notifications', '[data-tour="home-notif"]'],
    ['mood', '[data-tour="home-mood"]'],
    ['settings', '[data-tour="home-settings"]'],
    ['streak', '[data-tour="home-streak"]'],
    ['friends/leaderboard', '[data-tour="home-friends"]'],
  ] as const) {
    const el = page.locator(sel).first()
    if (await el.isVisible().catch(() => false)) {
      await el.click().catch(() => {})
      await skipTours(page, 1500)
      await record(view)
      await closeOverlays()
    } else {
      found[`(not reachable) ${view}`] = []
    }
  }

  for (const nav of ['quests', 'shop', 'story', 'profile'] as const) {
    const navLink = page.locator(`[data-tour="nav-${nav}"] a`)
    if (!(await navLink.isVisible().catch(() => false))) { found[`(not reachable) nav ${nav}`] = []; continue }
    await navLink.click().catch(() => {})
    await skipTours(page, 2500)
    await record(nav)
    if (nav === 'quests') {
      const tabs = page.locator('.quest-floating-menu button')
      const n = await tabs.count()
      for (let i = 0; i < n; i++) {
        await tabs.nth(i).click().catch(() => {})
        await skipTours(page, 2000)
        await record(`quests tab ${i}`)
        const row = page.locator('.quest-gate-view__row').first()
        if (await row.isVisible().catch(() => false)) {
          await row.click().catch(() => {})
          await skipTours(page, 2000)
          await record(`quests tab ${i} first quest`)
          await closeOverlays()
        }
      }
    }
    await closeOverlays()
    await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
    await skipTours(page, 1000)
  }

  save()
  const total = Object.values(found).reduce((a, b) => a + b.length, 0)
  console.log(`[i18n-en/${testInfo.project.name}] Thai strings left: ${total}`)
  if (!process.env.I18N_REPORT_ONLY) expect(found).toEqual({})
})
