import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'

/*  [launch-run-2 งาน D] โหมดภาษาอังกฤษ: หน้าหลักทุกหน้าต้องไม่มีตัวอักษรไทยหลงเหลือ
    ยกเว้นข้อความที่ผู้ใช้พิมพ์เอง (ชื่อผู้ใช้ภาษาไทย/โพสต์/โพสอิท) — บัญชีทดสอบนี้ใช้ชื่ออังกฤษล้วน
    ตรวจทั้งข้อความที่มองเห็น และ placeholder / aria-label / title / alt
    รายการที่เจอทั้งหมดเขียนไว้ที่ ../launch-run-2/i18n-en-thai-left-<project>.json */

const PASSWORD = 'LaunchPass123!'
const THAI = /[฀-๿]/

/** ข้อความที่ "ตั้งใจ" ให้เป็นไทยในโหมดอังกฤษ: ชื่อภาษาในตัวเลือกภาษา (ภาษาไทย) */
// ชื่อภาษาไทยในตัวเลือกภาษา (ต้องเป็นไทยเพื่อให้คนไทยหาเจอ)
const ALLOWED = [/^ไทย$/, /^ภาษาไทย$/, /^TH\b/, /^ไทย \(Thai\)$/]

async function thaiOnScreen(page: Page): Promise<string[]> {
  return page.evaluate((thaiSrc) => {
    const thai = new RegExp(thaiSrc)
    const out = new Set<string>()
    const visible = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect?.()
      const s = window.getComputedStyle(el)
      return !!r && r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim()
      if (!text || !thai.test(text)) continue
      const el = n.parentElement
      if (!el || !visible(el) || el.closest('[data-user-content]')) continue
      out.add(text.replace(/\s+/g, ' ').slice(0, 120))
    }
    for (const el of Array.from(document.querySelectorAll('[placeholder],[aria-label],[title],img[alt]'))) {
      if (!visible(el) || el.closest('[data-user-content]')) continue
      for (const attr of ['placeholder', 'aria-label', 'title', 'alt']) {
        const v = el.getAttribute(attr)
        if (v && thai.test(v)) out.add(`@${attr}: ${v.slice(0, 120)}`)
      }
    }
    return [...out]
  }, THAI.source)
}

async function skipTours(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await skip.isVisible().catch(() => false)) { await skip.click(); await page.waitForTimeout(300); continue }
    await page.waitForTimeout(300)
  }
}

test.use({ actionTimeout: 6000 })

test('EN mode: no Thai left on the main pages', async ({ page }, testInfo) => {
  test.setTimeout(8 * 60_000)
  const found: Record<string, string[]> = {}
  const save = () => writeFileSync(`../launch-run-2/i18n-en-thai-left-${testInfo.project.name}.json`, JSON.stringify(found, null, 2))
  const record = async (view: string) => {
    await page.waitForTimeout(700)
    const left = (await thaiOnScreen(page)).filter((s) => !ALLOWED.some((re) => re.test(s.replace(/^@\w+: /, ''))))
    if (left.length) found[view] = left
    save()
  }
  const closeOverlays = async () => {
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
  }

  // ตั้งเวอร์ชันข้อมูลด้วย ไม่งั้น utils/resetLocalData.ts ล้าง localStorage (รวมภาษา) ตอนเปิดครั้งแรก
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify('en'))
  })
  for (const path of ['/', '/login', '/register']) {
    await page.goto(path)
    await page.waitForTimeout(1200)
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
