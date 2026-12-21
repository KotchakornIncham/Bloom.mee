import { test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { findContrastIssues, type ContrastResult } from './contrastCheck'

/*  [launch-run-4 H1] ตรวจคอนทราสต์ WCAG หน้าหลักทั้งโหมดสว่าง/มืด (โหมดทดลอง ไม่ต้องมี backend)
    รายงานอย่างเดียว (ไม่ทำให้เทสล้ม) — ผลไปที่ launch-run-4/h1-contrast-<theme>.json
    เลือกธีมด้วย CONTRAST_THEME=light|dark (ค่าเริ่ม: ทั้งสอง) · รันทีละธีมเพื่อประหยัดหน่วยความจำ */

// [launch-run-7] เลือกโฟลเดอร์ผลได้ ไม่ทับหลักฐานรอบก่อน (ค่าเริ่มต้นคงเดิม)
const OUT = process.env.CONTRAST_OUT ?? '../launch-run-4'
const THEMES = (process.env.CONTRAST_THEME ?? 'light,dark').split(',') as ('light' | 'dark')[]

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip')
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}
async function goHome(page: Page) {
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120) }
  await page.locator('[data-tour="nav-home"] a').click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(400)
  await skip(page, 800)
}

for (const theme of THEMES) {
  test.describe(`contrast ${theme}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })
    test(`WCAG contrast report · ${theme}`, async ({ page }) => {
      test.setTimeout(6 * 60_000)
      await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))
      await page.goto('/login')
      const results: Record<string, ContrastResult> = {}
      const check = async (label: string) => {
        await page.waitForTimeout(700)
        results[label] = await findContrastIssues(page)
        mkdirSync(OUT, { recursive: true })
        writeFileSync(`${OUT}/h1-contrast-${theme}.json`, JSON.stringify(results, null, 2))
        const r = results[label]
        console.log(`[H1] ${theme} ${label}: checked ${r.checked}, unknown ${r.unknown}, below WCAG ${r.issues.length}`)
      }
      await check('login')

      await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
      await skip(page, 4000)
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
      await skip(page, 4000)
      await page.evaluate((dark) => {
        const s = JSON.parse(sessionStorage.getItem('bloom:settings') || localStorage.getItem('bloom:settings') || '{}')
        s.darkMode = dark
        sessionStorage.setItem('bloom:settings', JSON.stringify(s)); localStorage.setItem('bloom:settings', JSON.stringify(s))
      }, theme === 'dark')
      await page.reload()
      await skip(page, 3000)

      await check('home')
      await page.locator('[data-tour="home-settings"]').first().click().catch(() => {})
      await skip(page, 1200)
      await check('settings')
      await goHome(page)
      await page.locator('[data-tour="nav-shop"] a').click().catch(() => {})
      await skip(page, 1200)
      await check('shop')
      await goHome(page)
      await page.locator('[data-tour="nav-profile"] a').click().catch(() => {})
      await skip(page, 1200)
      await check('profile')
      await goHome(page)
      await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
      await page.locator('.quest-floating-menu button').first().click().catch(() => {})
      await skip(page, 1200)
      await check('quests')
      await goHome(page)
      await page.locator('[data-tour="nav-story"] a').click().catch(() => {})
      await skip(page, 1500)
      await check('story-feed')

      const total = Object.values(results).reduce((a, r) => ({ c: a.c + r.checked, u: a.u + r.unknown, i: a.i + r.issues.length }), { c: 0, u: 0, i: 0 })
      console.log(`[H1] ${theme} TOTAL: checked ${total.c}, unknown ${total.u}, below WCAG ${total.i}`)
    })
  })
}
