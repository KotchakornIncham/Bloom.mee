import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-7 L2 / D6-04=C] ปุ่ม "รายงานปัญหา" ที่หน้าล็อกอิน/สมัครสมาชิก · จอ 360×740 · ไทย/อังกฤษ × สว่าง/มืด
    ต้องรัน dev server พร้อม VITE_FEEDBACK_FORM_URL (ค่าทดสอบ): ลิงก์ภายนอกถูกดักด้วย context.route ไม่ออกเน็ตจริง
    ตรวจ: ปุ่มอยู่ในจอ ≥44px ไม่ถูกบัง และ "ไม่บัง/ไม่ทับ" ช่องกรอกหรือปุ่มหลักใดๆ (กรอบไม่ซ้อนกัน + จุดกลางของแต่ละช่อง/ปุ่มยังเป็นตัวมันเอง)
    รอบ th-light ตรวจต่อ: คำเตือน → เปิดแท็บใหม่ URL ตรงตัว ไม่มี opener
    ไม่ได้ตั้ง URL → ข้อ "hidden" ตรวจว่าไม่มีปุ่ม · ผล: <ARP_OUT>/auth-report-problem.json + qa-screenshots/auth-report-*.png */

const FORM = process.env.VITE_FEEDBACK_FORM_URL ?? ''
const OUT = process.env.ARP_OUT ?? '../launch-run-7'
const COMBOS = (['th', 'en'] as const).flatMap((lang) => (['light', 'dark'] as const).map((theme) => ({ lang, theme })))

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })

async function prepare(page: Page, lang: 'th' | 'en', theme: 'light' | 'dark') {
  await page.addInitScript(({ l, dark }) => {
    // ต้องตั้งเวอร์ชันข้อมูลให้ตรง ไม่งั้นแอปล้าง localStorage ทั้งหมดตอนเริ่ม (resetLocalData.ts)
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify(l))
    const s = JSON.parse(localStorage.getItem('bloom:settings') || '{}')
    s.darkMode = dark
    localStorage.setItem('bloom:settings', JSON.stringify(s))
  }, { l: lang, dark: theme === 'dark' })
}

/** กรอบของปุ่มรายงานปัญหาต้องไม่ซ้อนกับช่องกรอก/ปุ่มหลัก และทุกช่อง/ปุ่มยังกดได้ (ไม่ถูกบัง) */
async function geometry(page: Page) {
  return page.evaluate(() => {
    const rp = document.querySelector('[data-testid="report-problem-btn"]') as HTMLElement | null
    const controls = Array.from(document.querySelectorAll('form input, form select, form button, form a')) as HTMLElement[]
    const vw = document.documentElement.clientWidth
    const rect = (el: Element) => el.getBoundingClientRect()
    const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    const r = rp ? rect(rp) : null
    const touching = r ? controls.filter((c) => { const b = rect(c); return b.width > 0 && overlap(r, b) }).map((c) => c.outerHTML.slice(0, 60)) : []
    // ควบคุมทุกตัวที่อยู่ในจอ: จุดกลางต้องเป็นตัวมันเอง (ไม่ถูกปุ่มหรือส่วนอื่นทับ)
    const covered: string[] = []
    for (const c of controls) {
      const b = rect(c)
      const cx = b.left + b.width / 2
      const cy = b.top + b.height / 2
      // นับเฉพาะตัวที่จุดกลางอยู่ในจอ (ตัวที่ล้นจอไม่มีจุดให้ทดสอบ)
      if (b.width === 0 || cy < 0 || cy > window.innerHeight || cx < 0 || cx > vw) continue
      const hit = document.elementFromPoint(cx, cy)
      if (!hit || !(hit === c || c.contains(hit) || hit.contains(c) || c.closest('label')?.contains(hit))) covered.push(`${c.tagName} ${(c.textContent ?? '').trim().slice(0, 30)} ← ${hit?.className?.toString().slice(0, 40)}`)
    }
    return {
      button: r ? { top: Math.round(r.top + window.scrollY), left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height) } : null,
      insideWidth: r ? r.left >= 0 && r.right <= vw + 1 : null,
      touching, covered,
      pageOverflowX: document.documentElement.scrollWidth > vw + 1,
    }
  })
}

const results: Record<string, unknown> = {}

for (const { lang, theme } of COMBOS) {
  for (const path of ['/login', '/register'] as const) {
    const name = `${path.slice(1)}-${lang}-${theme}`
    test(`L2 auth report button ${name} (360px)`, async ({ page, context }) => {
      test.skip(!/^https:\/\//.test(FORM), 'ต้องตั้ง VITE_FEEDBACK_FORM_URL=https://… (ค่าทดสอบ) ตอนรัน')
      test.setTimeout(2 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      await context.route(/^https:\/\/example\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>form</title>' }))
      await prepare(page, lang, theme)
      await page.goto(path)
      await expect(page.locator('form')).toBeVisible({ timeout: 15_000 })
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme)
      const label = lang === 'en' ? 'Report a problem' : 'รายงานปัญหา'
      const btn = page.getByRole('button', { name: label })
      await expect(btn).toHaveCount(1)
      const top = await geometry(page)
      await btn.scrollIntoViewIfNeeded()
      await page.waitForTimeout(300)
      const box = await btn.boundingBox()
      expect(box!.height, 'tap target ≥ 44px').toBeGreaterThanOrEqual(44)
      const g = await geometry(page)
      await page.screenshot({ path: `${OUT}/qa-screenshots/auth-report-${name}.png` })
      results[name] = { atTop: top, scrolledToButton: g }
      writeFileSync(`${OUT}/auth-report-problem.json`, JSON.stringify(results, null, 2))
      expect(g.insideWidth, 'button inside 360px').toBe(true)
      expect(g.touching, 'button box does not overlap any field or button').toEqual([])
      expect(top.covered, 'no field/button covered (initial view)').toEqual([])
      expect(g.covered, 'no field/button covered (scrolled to the report button)').toEqual([])
      expect(g.pageOverflowX).toBe(false)
      const self = await btn.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return !!hit && (hit === el || el.contains(hit))
      })
      expect(self, 'report button itself is not covered').toBe(true)
      await btn.focus()
      await expect(btn).toBeFocused()

      if (lang === 'th' && theme === 'light') {
        await btn.click()
        const dialog = page.getByRole('dialog', { name: label })
        await expect(dialog).toContainText('ห้ามใส่รหัสผ่าน')
        await page.screenshot({ path: `${OUT}/qa-screenshots/auth-report-${name}-warning.png` })
        const link = dialog.getByRole('link', { name: 'เปิดฟอร์ม' })
        await expect(link).toHaveAttribute('href', FORM)
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
        const [popup] = await Promise.all([context.waitForEvent('page'), link.click()])
        await popup.waitForURL(FORM, { timeout: 10_000 })
        expect(await popup.evaluate(() => window.opener)).toBeNull()
        await popup.close()
        // Esc ปิดป๊อปอัพได้ (เปิดใหม่แล้วกด Esc) และโฟกัสกลับมาที่ปุ่ม
        await btn.click()
        await expect(dialog).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(dialog).toBeHidden()
        await expect(btn).toBeFocused()
      }
    })
  }
}

test('L2 auth report button hidden when VITE_FEEDBACK_FORM_URL is unset (login + register)', async ({ page }) => {
  test.skip(FORM !== '', 'รอบนี้ตั้ง VITE_FEEDBACK_FORM_URL ไว้')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const path of ['/login', '/register']) {
    await page.goto(path)
    await expect(page.locator('form')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('report-problem-btn')).toHaveCount(0)
    expect(await page.locator('body').innerText()).not.toContain('undefined')
  }
  expect(errors).toEqual([])
})
