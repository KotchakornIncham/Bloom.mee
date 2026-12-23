import { expect, test, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

/*  [launch-run-6 K2] ปุ่ม "รายงานปัญหา" · โหมดทดลอง (mock) · จอ 360px
    ต้องรัน dev server พร้อม VITE_FEEDBACK_FORM_URL (ค่าทดสอบ ไม่ใช่ฟอร์มจริง):
      VITE_FEEDBACK_FORM_URL=https://example.com/bloom-feedback-test npx playwright test e2e/report-problem.pw.ts --workers=1
    ลิงก์ภายนอกถูกดักด้วย context.route → ไม่ออกเน็ตจริง · ตรวจ: ปุ่มขึ้น (ตั้งค่า + โปรไฟล์) อยู่ในจอ
    มีคำเตือนก่อน · กด "เปิดฟอร์ม" แล้วเปิดแท็บใหม่ที่ URL ตรงตัว (ไม่มี token/อีเมล/id) · window.opener = null
    RP_LANG=en สำหรับรอบอังกฤษ · ภาพ: <RP_OUT>/qa-screenshots/report-problem-*.png */

const FORM = process.env.VITE_FEEDBACK_FORM_URL ?? ''
const LANG = (process.env.RP_LANG ?? 'th') as 'th' | 'en'
const OUT = process.env.RP_OUT ?? '../launch-run-9'
const LABEL = LANG === 'en' ? 'Report a problem' : 'รายงานปัญหา'
const OPEN = LANG === 'en' ? 'Open form' : 'เปิดฟอร์ม'

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function checkAndOpen(page: Page, where: string) {
  // ทัวร์สอนใช้งานของหน้านั้นอาจขึ้นช้า (บังปุ่ม) → รอแล้วกดข้ามก่อน
  await skip(page, 3000)
  const btn = page.getByRole('button', { name: LABEL })
  await btn.scrollIntoViewIfNeeded()
  await expect(btn).toBeVisible()
  const box = await btn.boundingBox()
  expect(box, `${where}: button has a box`).not.toBeNull()
  expect(box!.x, `${where}: inside 360px (left)`).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width, `${where}: inside 360px (right)`).toBeLessThanOrEqual(361)
  expect(box!.height, `${where}: tap target ≥ 44px`).toBeGreaterThanOrEqual(44)
  // ไม่มีอะไรลอยบังปุ่ม (แถบเมนูล่าง / แถบโหมดทดลอง) — จุดกลางปุ่มต้องเป็นตัวปุ่มเอง
  await page.waitForTimeout(400)
  const covered = await btn.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return top && (top === el || el.contains(top)) ? null : (top?.className?.toString() ?? 'nothing')
  })
  expect(covered, `${where}: button is not covered by a floating bar`).toBeNull()
  // โฟกัสด้วยคีย์บอร์ดได้
  await btn.focus()
  await expect(btn).toBeFocused()
  await page.screenshot({ path: `${OUT}/qa-screenshots/report-problem-${LANG}-${where}-button.png` })

  await skip(page, 2000)
  await btn.click()
  const dialog = page.getByRole('dialog', { name: LABEL })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(LANG === 'en' ? 'Never enter your password' : 'ห้ามใส่รหัสผ่าน')
  await page.screenshot({ path: `${OUT}/qa-screenshots/report-problem-${LANG}-${where}-warning.png` })

  const link = dialog.getByRole('link', { name: OPEN })
  await expect(link).toHaveAttribute('href', FORM)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  const [popup] = await Promise.all([page.context().waitForEvent('page'), link.click()])
  // แท็บที่เปิดแบบ noopener เริ่มที่ about:blank แล้วค่อยนำทาง → รอ URL ของฟอร์ม
  await popup.waitForURL(FORM, { timeout: 10_000 })
  expect(popup.url(), `${where}: new tab opens the form URL as-is`).toBe(FORM)
  expect(await popup.evaluate(() => window.opener), `${where}: no opener`).toBeNull()
  await popup.close()
  await expect(dialog).toBeHidden()
}

test(`K2 report-a-problem button (${LANG}, 360px): settings + profile, warning, new tab`, async ({ page, context }) => {
  test.skip(!/^https:\/\//.test(FORM), 'ต้องตั้ง VITE_FEEDBACK_FORM_URL=https://… (ค่าทดสอบ) ตอนรัน')
  test.setTimeout(4 * 60_000)
  mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
  const external: string[] = []
  await context.route(/^https:\/\/example\.com\//, (route) => {
    external.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>form</title><h1>test form</h1>' })
  })
  await page.addInitScript((l) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify(l))
    try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* storage ปิด */ }
  }, LANG)

  await page.goto('/login')
  await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo/i }).first().click()
  await skip(page, 3000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 6000)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  // ทัวร์ของหน้าโปรไฟล์/ตั้งค่า (joyride) ขึ้นช้าและบังปุ่ม → ทำเครื่องหมายว่าดูแล้ว (โหมดทดลองเก็บใน sessionStorage)
  const marked = await page.evaluate(() => {
    const keys = Object.keys(sessionStorage).filter((k) => k.startsWith('bloom:tours-seen:'))
    for (const k of keys) {
      const seen = JSON.parse(sessionStorage.getItem(k) || '[]') as string[]
      sessionStorage.setItem(k, JSON.stringify([...new Set([...seen, 'profile', 'settings'])]))
    }
    return keys.length
  })
  console.log(`[K2] tour-seen keys marked: ${marked}`)

  // ── หน้าตั้งค่า ──
  await page.locator('[data-tour="home-settings"]').first().click()
  await skip(page, 2500)
  await checkAndOpen(page, 'settings')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')

  // ── หน้าโปรไฟล์ ──
  await page.locator('[data-tour="nav-profile"] a').click()
  await skip(page, 2500)
  await checkAndOpen(page, 'profile')

  expect(external.length, 'external form requests were intercepted').toBe(2)
  expect(external.every((u) => u === FORM), 'no user data appended to the form URL').toBe(true)
})

/* ไม่ได้ตั้ง VITE_FEEDBACK_FORM_URL (ค่าเริ่มต้นของ build) → ไม่มีปุ่มทั้งสองจุด และหน้าไม่พัง */
test(`K2 report-a-problem hidden when VITE_FEEDBACK_FORM_URL is unset (${LANG}, 360px)`, async ({ page }) => {
  test.skip(FORM !== '', 'รอบนี้ตั้ง VITE_FEEDBACK_FORM_URL ไว้ — ข้อนี้ใช้กับรอบที่ไม่ได้ตั้ง')
  test.setTimeout(3 * 60_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript((l) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify(l))
    try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* storage ปิด */ }
  }, LANG)
  await page.goto('/login')
  await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo/i }).first().click()
  await skip(page, 3000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 6000)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  await page.locator('[data-tour="home-settings"]').first().click()
  await skip(page, 2500)
  await expect(page.locator('.settings-root')).toBeVisible()
  await expect(page.getByTestId('report-problem-btn')).toHaveCount(0)
  await expect(page.locator('.settings-root')).not.toContainText('undefined')
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  await page.locator('[data-tour="nav-profile"] a').click()
  await skip(page, 2500)
  await expect(page.locator('.profile-page')).toBeVisible()
  await expect(page.getByTestId('report-problem-btn')).toHaveCount(0)
  await expect(page.locator('.profile-page')).not.toContainText('undefined')
  expect(errors).toEqual([])
})
