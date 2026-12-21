import { test, expect } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-8 P3] จอ 320×740 โหมดทดลอง: การ์ดทัวร์หน้าโปรไฟล์ (คลังไอเทม 1/2) อยู่ล่างจอ
    แถบ "โหมดทดลอง" (z 9999) ทับปุ่ม ข้าม/ถัดไป ของทัวร์ (z 1000) → คลิกโดนแถบแทน กดข้ามทัวร์ไม่ได้
    ตรวจ: ระหว่างทัวร์ จุดกลางปุ่ม "ข้าม" ต้องเป็นปุ่มนั้นเอง · แถบซ่อน · ข้ามแล้วแถบกลับมา
    ตัวแปร: DBT_OUT (ค่าเริ่ม ../launch-run-8) */

const OUT = process.env.DBT_OUT ?? '../launch-run-8'

for (const lang of ['th', 'en'] as const) {
  test(`demo banner does not cover the tour buttons at 320px (${lang})`, async ({ page }) => {
    test.setTimeout(150_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await page.setViewportSize({ width: 320, height: 740 })
    await page.addInitScript((l) => {
      localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
      localStorage.setItem('bloom:language', JSON.stringify(l))
    }, lang)
    await page.goto('/login')
    await page.getByTestId('demo-start').click()
    await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
    // ทัวร์หน้าแรกเปิดก่อน — ข้ามทุกครั้งที่โผล่ (ปุ่มอยู่บนจอ ไม่โดนแถบ)
    const skipBtn = page.locator('.bloom-tour__skip')
    const until = Date.now() + 12_000
    while (Date.now() < until) {
      if (await skipBtn.isVisible().catch(() => false)) await skipBtn.click({ timeout: 3000 }).catch(() => {})
      await page.waitForTimeout(300)
    }
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120) }
    await page.locator('[data-tour="nav-profile"] a').click({ timeout: 10_000 })
    await expect(page.locator('.bloom-tour')).toBeVisible({ timeout: 15_000 })
    // DBT_BEFORE=1 → จำลองก่อนแก้ (บังคับให้แถบแสดง) เพื่อยืนยันว่าเทสจับบั๊กได้จริง
    if (process.env.DBT_BEFORE) await page.addStyleTag({ content: '.demo-mode-banner { visibility: visible !important; }' })
    await page.waitForTimeout(800)

    const probe = await page.evaluate(() => {
      const btn = document.querySelector<HTMLElement>('.bloom-tour__skip')!
      const r = btn.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      const banner = document.querySelector<HTMLElement>('[data-testid="demo-banner"]')
      return {
        skipRect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
        hitIsSkip: !!hit && (hit === btn || btn.contains(hit)),
        hit: hit ? `${hit.tagName}.${hit.className}` : null,
        bannerVisibility: banner ? getComputedStyle(banner).visibility : 'absent',
      }
    })
    await page.screenshot({ path: `${OUT}/qa-screenshots/p3-demo-banner-tour-320-${lang}${process.env.DBT_BEFORE ? '-before' : ''}.png` })
    writeFileSync(`${OUT}/p3-demo-banner-tour-320-${lang}${process.env.DBT_BEFORE ? '-before' : ''}.json`, JSON.stringify(probe, null, 2))
    console.log(`[P3-tour] ${lang}`, JSON.stringify(probe))
    expect(probe.hitIsSkip).toBe(true)
    expect(probe.bannerVisibility).toBe('hidden')

    await skipBtn.click({ timeout: 5000 })
    await expect(page.locator('.bloom-tour')).toHaveCount(0, { timeout: 10_000 })
    await expect(page.getByTestId('demo-banner')).toBeVisible()
  })
}
