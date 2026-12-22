import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-8 D7-07] ช่องกรอกที่เคยปิด outline แบบ inline ต้องมีกรอบโฟกัสมองเห็นได้เมื่อใช้คีย์บอร์ด (mock)
    ตรวจ: ช่องในตั้งค่า › โปรไฟล์ (SettingsModal) และช่องข้อความเช็คอินอารมณ์ (MoodCheckIn) × สว่าง/มืด
    ผล: <FR_OUT>/focus-rings.json + ภาพ (ค่าเริ่ม ../launch-run-8) */

const OUT = process.env.FR_OUT ?? '../launch-run-8'

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /^(ข้าม|Skip)$/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

const ringOf = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => {
  const s = getComputedStyle(el)
  return { focused: el === document.activeElement, style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor }
})

for (const theme of ['light', 'dark'] as const) {
  test(`D7-07 focus rings on text fields (${theme})`, async ({ page }) => {
    test.setTimeout(3 * 60_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => {
      localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
      localStorage.setItem('bloom:language', JSON.stringify('th'))
    })
    await page.goto('/login')
    await page.getByTestId('demo-start').click()
    await skip(page, 3000)
    await page.evaluate((dark) => {
      for (const st of [sessionStorage, localStorage]) {
        const s = JSON.parse(st.getItem('bloom:settings') || '{}')
        s.darkMode = dark
        st.setItem('bloom:settings', JSON.stringify(s))
      }
    }, theme === 'dark')
    await page.reload()
    await skip(page, 3000)
    await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
    await skip(page, 8000)
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme)

    const results: Record<string, unknown> = {}
    // 1) ตั้งค่า › โปรไฟล์ (ช่อง inline outline:'none' ใน SettingsModal)
    await page.locator('[data-tour="home-settings"]').first().click()
    // ทัวร์หน้าตั้งค่า (1 ขั้น) โผล่ช้าได้และบังปุ่ม — ข้ามจนไม่เหลือ แล้วค่อยกด (มีเวลาจำกัด ไม่รอไม่สิ้นสุด)
    await skip(page, 3500)
    await expect(page.locator('.bloom-tour')).toHaveCount(0, { timeout: 10_000 })
    await page.locator('.settings-account-grid button').first().click({ timeout: 15_000 })
    // หน้าย่อยย้ายโฟกัสไปปุ่ม "ปิด" เองหลังเปิด — รอให้เสร็จก่อน แล้วค่อยโฟกัสช่องกรอก
    await page.waitForTimeout(1800)
    const field = 'input[name="username"]'
    // คลิกช่อง (ช่องข้อความได้ :focus-visible ทั้งคลิกและคีย์บอร์ด) — ลองซ้ำถ้าหน้ายังโหลดไม่เสร็จแล้วโฟกัสหลุด
    for (let i = 0; i < 6; i++) {
      await page.locator(field).first().click()
      await page.waitForTimeout(400)
      if (await page.locator(field).first().evaluate((el) => el === document.activeElement)) break
    }
    results['settings › profile input'] = await ringOf(page, field)
    await page.screenshot({ path: `${OUT}/qa-screenshots/d707-focus-settings-${theme}.png` })
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
    await skip(page, 1200)

    // 2) เช็คอินอารมณ์ (MoodCheckIn: outline: none ใน <style>)
    await page.locator('[data-tour="home-mood"]').first().click()
    await skip(page, 2500)
    await page.keyboard.press('Shift')
    await page.locator('.mood-checkin-textarea').focus()
    await page.waitForTimeout(300)
    results['mood check-in textarea'] = await ringOf(page, '.mood-checkin-textarea')
    await page.screenshot({ path: `${OUT}/qa-screenshots/d707-focus-mood-${theme}.png` })

    console.log(`[D7-07] ${theme}: ${JSON.stringify(results)}`)
    writeFileSync(`${OUT}/focus-rings-${theme}.json`, JSON.stringify(results, null, 2))
    for (const [k, r] of Object.entries(results) as [string, { focused: boolean; style: string; width: string }][]) {
      expect.soft(r.focused, `${k} focused`).toBe(true)
      expect.soft(r.style, `${k} outline style`).toBe('solid')
      expect.soft(parseFloat(r.width), `${k} outline width`).toBeGreaterThanOrEqual(2)
    }
  })
}
