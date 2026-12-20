import { expect, type Page } from '@playwright/test'

/*  [launch-run-2 งาน D] ตัวช่วยร่วมของเทส i18n-en*.live.ts — หาตัวอักษรไทยที่มองเห็นบนจอ
    (ข้อความ + placeholder / aria-label / title / alt) ยกเว้นส่วนที่ผู้ใช้พิมพ์เอง [data-user-content] */

export const THAI = /[฀-๿]/

/** ข้อความที่ "ตั้งใจ" ให้เป็นไทยในโหมดอังกฤษ: ชื่อภาษาไทยในตัวเลือกภาษา (ต้องเป็นไทยเพื่อให้คนไทยหาเจอ) */
export const ALLOWED = [/^ไทย$/, /^ภาษาไทย$/, /^TH\b/, /^ไทย \(Thai\)$/]

export async function thaiOnScreen(page: Page): Promise<string[]> {
  const all = await page.evaluate((thaiSrc) => {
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
  return all.filter((s) => !ALLOWED.some((re) => re.test(s.replace(/^@\w+: /, ''))))
}

export async function skipTours(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await skip.isVisible().catch(() => false)) { await skip.click(); await page.waitForTimeout(300); continue }
    await page.waitForTimeout(300)
  }
}

/** เปิดแอปเป็นภาษาอังกฤษตั้งแต่โหลดครั้งแรก (ตั้งเวอร์ชันข้อมูลด้วย ไม่งั้น resetLocalData ล้างค่าภาษาทิ้ง)
    [launch-run-5 J1] ตั้งทั้ง localStorage และ sessionStorage — โหมดทดลอง (tester session) อ่านค่าจาก sessionStorage
    (appStorage) ถ้าตั้งแค่ localStorage ชุด "EN" อาจรันเป็นไทยโดยไม่มีใครรู้ (พบในรอบ 4 ตอนวัด H5) */
export async function forceEnglish(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify('en'))
    try { sessionStorage.setItem('bloom:language', JSON.stringify('en')) } catch { /* storage ปิดอยู่ */ }
  })
}

/** [launch-run-5 J1] ยืนยันว่าหน้าจอเป็นภาษาอังกฤษจริงก่อนเริ่มสแกน — <html lang="en"> และ (ถ้ามีแถบเมนู) ปุ่มหน้าแรกเขียนว่า Home
    เรียกหลังโหลดหน้า/ล็อกอินทุกชุด ถ้าไม่ใช่อังกฤษ ให้เทสล้มทันที (ไม่ใช่ "สแกนไม่เจอไทย" เพราะหน้าจอเป็นไทยทั้งหน้า) */
export async function assertEnglish(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.lang), { message: '<html lang> must be "en" before scanning', timeout: 10_000 }).toBe('en')
  const stored = await page.evaluate(() => ({
    local: localStorage.getItem('bloom:language'),
    session: sessionStorage.getItem('bloom:language'),
  }))
  expect(stored.local, 'localStorage bloom:language').toBe('"en"')
  expect(stored.session, 'sessionStorage bloom:language').toBe('"en"')
  const nav = page.locator('[data-tour="nav-home"]')
  if (await nav.isVisible().catch(() => false)) await expect(nav).toContainText(/Home/, { timeout: 5000 })
}
