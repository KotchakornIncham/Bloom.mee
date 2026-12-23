import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-10 R2] แจ้งเตือนติดตาม / ติดตามกลับ / เพื่อนรดน้ำต้นไม้ (โหมดทดลอง · 360px · ไทย/อังกฤษ · สว่าง/มืด)
    ใส่กิจกรรมจำลองชนิดใหม่ + ชนิดที่ไม่รู้จัก → กระดิ่งมีตัวเลข → เปิดแผง = ตัวเลขหาย · ข้อความถูกภาษา
    · ชนิดที่ไม่รู้จักไม่แสดงและหน้าไม่พัง · ตัวเลขบนกระดิ่งไม่ทับปุ่มอื่น · แตะ "รดน้ำ" = กลับต้นไม้เรา
    ตัวแปร: NR_OUT (ค่าเริ่ม ../launch-run-10) · ภาพขึ้นต้น r10-r2- */

const OUT = process.env.NR_OUT ?? '../launch-run-10'

async function skipTours(page: Page, ms: number, esc = true) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const b = page.locator('.bloom-tour__skip')
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(300)
  }
  if (esc) for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
}

async function setup(page: Page, lang: 'th' | 'en', dark: boolean) {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.addInitScript(() => { localStorage.setItem('bloom:data-version', 'user-test-2026-10-06') })
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skipTours(page, 8000)
  await page.evaluate(({ lang, dark }) => {
    const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
    const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
    db.activity = [
      { id: 'r2-1', type: 'FOLLOWED_YOU', actorId: 'p3', actorName: 'พงศ์พล', createdAt: at(3), excerpt: null, postId: null },
      { id: 'r2-2', type: 'FOLLOWED_BACK', actorId: 'p4', actorName: 'Mint', createdAt: at(6), excerpt: null, postId: null },
      { id: 'r2-3', type: 'WATERED_YOUR_TREE', actorId: 'p3', actorName: 'พงศ์พล', createdAt: at(9), excerpt: null, postId: null },
      { id: 'r2-x', type: 'SOMETHING_NEW_FROM_BACKEND', actorId: 'p5', actorName: 'ZZ-UNKNOWN', createdAt: at(1), excerpt: null, postId: null },
    ]
    sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
    for (const store of [localStorage, sessionStorage]) {
      const s = JSON.parse(store.getItem('bloom:settings') || '{}'); s.darkMode = dark; store.setItem('bloom:settings', JSON.stringify(s))
      store.setItem('bloom:language', JSON.stringify(lang))
      store.removeItem('bloom:notif-last-seen'); store.removeItem('notif-last-seen')
    }
  }, { lang, dark })
  await page.reload()
  await skipTours(page, 8000)
}

const TEXT = {
  th: { follow: 'พงศ์พล เริ่มติดตามคุณ', back: 'Mint ติดตามคุณกลับแล้ว ตอนนี้เป็นเพื่อนกัน', water: 'พงศ์พล รดน้ำต้นไม้ให้คุณ 💧' },
  en: { follow: 'พงศ์พล started following you', back: "Mint followed you back. You're friends now", water: 'พงศ์พล watered your tree 💧' },
}

for (const lang of ['th', 'en'] as const) {
  for (const dark of [false, true]) {
    const theme = dark ? 'dark' : 'light'
    test(`R2 notifications · 360 ${lang} ${theme}`, async ({ page }) => {
      test.setTimeout(3 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await setup(page, lang, dark)

      const bell = page.locator('[data-tour="home-notif"]')
      const badge = bell.locator('.nav-badge')
      await expect(badge).toBeVisible({ timeout: 10_000 })
      const before = Number((await badge.textContent())?.replace('+', '') ?? 0)
      expect(before).toBeGreaterThanOrEqual(3)

      // ตัวเลขบนกระดิ่งต้องไม่ทับปุ่มอื่นใน .right-action-buttons และอยู่ในจอ
      const overlap = await page.evaluate(() => {
        const b = document.querySelector('[data-tour="home-notif"] .nav-badge')!.getBoundingClientRect()
        const hits: string[] = []
        for (const el of document.querySelectorAll<HTMLElement>('.right-action-buttons > *')) {
          if (el.matches('[data-tour="home-notif"]') || el.offsetParent === null) continue
          const r = el.getBoundingClientRect()
          if (r.width === 0) continue
          const ix = Math.min(b.right, r.right) - Math.max(b.left, r.left)
          const iy = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top)
          if (ix > 1 && iy > 1) hits.push(el.getAttribute('data-tour') ?? el.className)
        }
        return { hits, inside: b.left >= 0 && b.right <= window.innerWidth && b.top >= 0 }
      })
      expect(overlap.hits).toEqual([])
      expect(overlap.inside).toBe(true)
      await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r2-notif-1-badge-${lang}-${theme}.png` })

      await bell.click({ timeout: 5000 })
      const panel = page.locator('.notification-panel')
      await expect(panel).toBeVisible({ timeout: 5000 })
      await skipTours(page, 2500, false) // ทัวร์แผงแจ้งเตือนครั้งแรก — ห้าม Escape (จะปิดแผง)
      await expect(panel).toContainText(TEXT[lang].follow)
      await expect(panel).toContainText(TEXT[lang].back)
      await expect(panel).toContainText(TEXT[lang].water)
      await expect(panel).not.toContainText('ZZ-UNKNOWN')
      await expect(badge, 'เปิดแผงแล้วตัวเลขต้องหาย').toHaveCount(0)
      await page.waitForTimeout(900)
      await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r2-notif-2-panel-${lang}-${theme}.png` })

      // แตะ "รดน้ำ" → ปิดแผง กลับต้นไม้เรา
      await panel.getByText(TEXT[lang].water).click({ timeout: 5000 })
      await expect(panel).toHaveCount(0, { timeout: 5000 })

      // รีเฟรช → ยังไม่มีตัวเลข (เวลาที่อ่านล่าสุดเก็บในเครื่อง)
      await page.reload()
      await skipTours(page, 6000)
      await expect(bell).toBeVisible({ timeout: 10_000 })
      const after = await badge.count()
      writeFileSync(`${OUT}/r10-r2-notif-${lang}-${theme}.json`, JSON.stringify({ before, afterReloadBadge: after, overlap, errors }, null, 2))
      expect(after).toBe(0)
      expect(errors).toEqual([])
    })
  }
}

test('R2 follow notification opens that person\'s profile · 360 th', async ({ page }) => {
  test.setTimeout(2 * 60_000)
  await setup(page, 'th', false)
  await page.locator('[data-tour="home-notif"]').click({ timeout: 10_000 })
  await skipTours(page, 2500, false)
  await page.locator('.notification-panel').getByText(TEXT.th.follow).click({ timeout: 5000 })
  // โปรไฟล์ในหน้าสตอรี่ (หรือป็อปอัพโปรไฟล์ปิดถ้าเจ้าของปิดไว้) — ต้องไปที่ใดที่หนึ่ง ไม่ค้างที่แผง
  await expect(page.locator('.notification-panel')).toHaveCount(0, { timeout: 5000 })
  await expect(page.locator('.story-overlay, [data-testid="profile-denied"], .story-profile').first()).toBeVisible({ timeout: 10_000 })
  await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r2-notif-3-follow-opens-profile-th-light.png` })
})
