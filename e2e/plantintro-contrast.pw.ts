import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-8 D7-04] ข้อความขาวบนการ์ดกระจกฝ้าของฉากรับต้นกล้า — วัดจาก "พิกเซลจริง" เพราะพื้นเป็นกระจกเบลอ
    (contrastCheck วัดจาก DOM ไม่ได้ → unknown) วิธี: ซ่อนตัวอักษรชั่วคราว → ถ่ายภาพเฉพาะกรอบข้อความ → หาพิกเซลที่สว่างที่สุด
    (กรณีแย่สุด) แล้วคำนวณคอนทราสต์กับสีขาว · "ก่อน" = ฉีดพื้นเดิม rgba(255,255,255,.22) ทับชั่วคราว (ไม่แก้โค้ด)
    ตัวแปร: PIC_OUT (ค่าเริ่ม ../launch-run-8) */

const OUT = process.env.PIC_OUT ?? '../launch-run-8'
const OLD_BG = '.plant-intro__message { background: rgba(255, 255, 255, .22) !important; }'
const HIDE_TEXT = '.plant-intro__subtitle, .plant-intro__title { color: transparent !important; text-shadow: none !important; }'

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /^(ข้าม|Skip)$/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

/** ค่าสว่างสุด / มัธยฐาน ของพิกเซลในภาพ → คอนทราสต์ของสีขาวกับพิกเซลนั้น */
async function analyse(page: Page, png: Buffer) {
  return page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
    const lums: number[] = []
    for (let i = 0; i < d.length; i += 4) lums.push(0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]))
    lums.sort((a, b) => a - b)
    const ratio = (l: number) => Math.round((1.05 / (l + 0.05)) * 100) / 100
    // ตัด 1% บนสุดทิ้ง (ขอบโค้ง/เส้นขอบการ์ดที่สว่าง) — ใช้ค่าที่ percentile 99 เป็นกรณีแย่สุด
    return { worst: ratio(lums[Math.floor(lums.length * 0.99)]), median: ratio(lums[Math.floor(lums.length / 2)]), pixels: lums.length }
  }, png.toString('base64'))
}

for (const lang of ['th', 'en'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    const name = `${lang}-${theme}`
    test(`D7-04 PlantIntro text contrast (pixels) ${name}`, async ({ page }) => {
      test.setTimeout(3 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.clock.install()
      await page.addInitScript((l) => {
        localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
        localStorage.setItem('bloom:language', JSON.stringify(l))
        try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* storage ปิด */ }
      }, lang)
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
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 })
      const msg = page.locator('.plant-intro__message--show')
      await expect(msg).toBeVisible({ timeout: 20_000 })
      // หยุดตัวจับเวลาของฉาก (ไม่ให้ข้อความถูกซ่อนระหว่างวัด) แล้วรอแอนิเมชันเข้าจบ
      await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 100))
      await page.waitForTimeout(1200)
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme)
      const box = await page.locator('.plant-intro__subtitle').boundingBox()
      expect(box).not.toBeNull()
      const clip = { x: box!.x, y: box!.y, width: box!.width, height: box!.height }
      await page.screenshot({ path: `${OUT}/qa-screenshots/d704-plantintro-after-390-${name}.png` })

      const result: Record<string, unknown> = {}
      for (const variant of ['before', 'after'] as const) {
        const handles = []
        if (variant === 'before') handles.push(await page.addStyleTag({ content: OLD_BG }))
        if (variant === 'before') await page.screenshot({ path: `${OUT}/qa-screenshots/d704-plantintro-before-390-${name}.png` })
        handles.push(await page.addStyleTag({ content: HIDE_TEXT }))
        await page.waitForTimeout(300)
        result[variant] = await analyse(page, await page.screenshot({ clip }))
        for (const h of handles) await h.evaluate((el) => el.remove())
        await page.waitForTimeout(300)
      }
      console.log(`[D7-04] ${name}: ${JSON.stringify(result)}`)
      writeFileSync(`${OUT}/d704-plantintro-${name}.json`, JSON.stringify({ clip, ...result }, null, 2))
      expect((result.after as { worst: number }).worst, 'white text vs brightest background pixel').toBeGreaterThanOrEqual(4.5)
    })
  }
}
