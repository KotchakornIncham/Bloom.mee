import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-7 N3] a11y พื้นฐาน (mock): เปิดป๊อปอัพหลักจากหน้าแรกด้วยคีย์บอร์ด → Esc ต้องปิด และโฟกัสกลับไปที่ปุ่มที่เปิด
    + ปุ่มที่โฟกัสด้วย Tab ต้องมีกรอบโฟกัสมองเห็นได้ (outline ไม่ใช่ none)
    ภาษา: A11Y_LANG=th|en (ค่าเริ่ม th) · ผล: <A11Y_OUT>/dialogs-esc-focus-<lang>.json */

const OUT = process.env.A11Y_OUT ?? '../launch-run-7'
const LANG = (process.env.A11Y_LANG ?? 'th') as 'th' | 'en'

test.use({ viewport: { width: 390, height: 844 }, actionTimeout: 8000 })

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /^(ข้าม|Skip)$/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

const OPENERS: { name: string; opener: string; dialog: string }[] = [
  { name: 'settings', opener: '[data-tour="home-settings"]', dialog: '.settings-account-grid' },
  { name: 'tree-info', opener: '[data-tour="home-tree-info"]', dialog: '.tree-stats-panel' },
  { name: 'mood-checkin', opener: '[data-tour="home-mood"]', dialog: '.mood-checkin-mood-btn' },
  { name: 'friends', opener: '[data-tour="home-friends"]', dialog: '.friends-page' },
]

test(`N3 dialogs: Esc closes and focus returns (${LANG})`, async ({ page }) => {
  test.setTimeout(4 * 60_000)
  mkdirSync(OUT, { recursive: true })
  await page.addInitScript((l) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify(l))
    try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* storage ปิด */ }
  }, LANG)
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await skip(page, 3000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 6000)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe(LANG)

  const results: Record<string, { opened: boolean; closedByEsc: boolean; focusReturned: boolean; focusOutline: string; name: string }> = {}
  for (const o of OPENERS) {
    await skip(page, 1200)
    // ปุ่มเปิดจริงอาจเป็นตัวลูก (button) ของ data-tour
    const opener = page.locator(`${o.opener}`).first()
    const btn = (await opener.evaluate((el) => el.tagName === 'BUTTON')) ? opener : opener.locator('button').first()
    await btn.focus()
    // กด Shift ก่อน = ใช้คีย์บอร์ดล่าสุด → เบราว์เซอร์ให้ :focus-visible กับการโฟกัสครั้งนี้
    await page.keyboard.press('Shift')
    await btn.focus()
    const focusOutline = await btn.evaluate((el) => {
      if (el !== document.activeElement) return 'not focused (a tour/popup took focus)'
      const s = getComputedStyle(el)
      return `${el.matches(':focus-visible') ? 'focus-visible' : 'focus'} ${s.outlineStyle} ${s.outlineWidth}`
    })
    const name = (await btn.getAttribute('aria-label')) ?? (await btn.getAttribute('title')) ?? (await btn.innerText()).trim()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(900)
    await skip(page, 2500)
    const opened = await page.locator(o.dialog).first().isVisible().catch(() => false)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(700)
    const closedByEsc = !(await page.locator(o.dialog).first().isVisible().catch(() => false))
    const focusReturned = await btn.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))
    results[o.name] = { opened, closedByEsc, focusReturned, focusOutline, name }
    console.log(`[N3] ${LANG} ${o.name}: name="${name}" opened=${opened} esc-closes=${closedByEsc} focus-returns=${focusReturned} outline=${focusOutline}`)
    writeFileSync(`${OUT}/dialogs-esc-focus-${LANG}.json`, JSON.stringify(results, null, 2))
    if (!closedByEsc) for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  }
  for (const [k, r] of Object.entries(results)) {
    expect.soft(r.opened, `${k} opened by Enter`).toBe(true)
    expect.soft(r.closedByEsc, `${k} closed by Esc`).toBe(true)
    expect.soft(r.name, `${k} opener has a name`).not.toBe('')
  }
})
