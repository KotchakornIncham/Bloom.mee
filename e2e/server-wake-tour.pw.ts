import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-9 P / F8-09] แถบ "กำลังปลุกเซิร์ฟเวอร์" (ServerWakeBanner, fixed บนสุด z 10000) ทับปุ่มทัวร์ไหม
    จำลองในโหมดทดลอง: เรียก store serverWake ตัวเดียวกับแอป (Vite dev เสิร์ฟโมดูล URL เดียวกัน = instance เดียวกัน)
    แล้วไล่ทุกขั้นของทัวร์แรก ตรวจว่าปุ่ม "ข้าม/ถัดไป/ย้อน" ของทัวร์ไม่ถูกแถบทับ (จุดกลางปุ่มต้องโดนตัวปุ่ม)
    ตัวแปร: SWT_OUT (ค่าเริ่ม ../launch-run-9) · SWT_TAG (ชื่อไฟล์ผล เช่น before/after) */

const OUT = process.env.SWT_OUT ?? '../launch-run-9'
const TAG = process.env.SWT_TAG ?? 'after'

async function setWake(page: Page, mode: 'waking' | 'failed') {
  await page.evaluate(async (m) => {
    const mod = await import(/* @vite-ignore */ '/src/services/serverWake.ts')
    mod.serverWake.reset()
    mod.serverWake.retryStarted()
    if (m === 'failed') mod.serverWake.retryFinished(false)
  }, mode)
}

async function tourButtonsCovered(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    for (const b of document.querySelectorAll<HTMLElement>('.bloom-tour button')) {
      const r = b.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!el || !(el === b || b.contains(el))) out.push(`${(b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 16)} ← ${el?.closest('[data-testid]')?.getAttribute('data-testid') ?? el?.tagName}`)
    }
    return out
  })
}

for (const w of [320, 360]) {
  for (const mode of ['waking', 'failed'] as const) {
    test(`server-wake banner vs tour buttons ${w}px ${mode}`, async ({ page }) => {
      test.setTimeout(3 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      await page.setViewportSize({ width: w, height: 740 })
      await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))
      await page.goto('/login')
      await page.getByTestId('demo-start').click()
      const tour = page.locator('.bloom-tour')
      // ทัวร์เลือก MBTI ขึ้นก่อน → ข้ามไป เลือกต้นไม้ → ทัวร์หน้าแรก (ยาวสุด) ใช้ตรวจ
      await expect(tour).toBeVisible({ timeout: 20_000 })
      await page.locator('.bloom-tour__skip').click({ timeout: 5000 }).catch(() => {})
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 })
      await expect(tour).toBeVisible({ timeout: 60_000 })
      await setWake(page, mode)
      await expect(page.getByTestId('server-wake-banner')).toHaveCount(1)

      const steps: Record<string, string[]> = {}
      const overlaps: { bannerH: number; cardOverlapPx: number; spotOverlapPx: number }[] = []
      for (let step = 0; step < 14; step++) {
        if (!(await tour.isVisible().catch(() => false))) break
        await page.waitForTimeout(500)
        const covered = await tourButtonsCovered(page)
        const ov = await page.evaluate(() => {
          const banEl = document.querySelector<HTMLElement>('[data-testid="server-wake-banner"]')
          // แถบที่ซ่อนด้วย visibility ยังมีกรอบ แต่มองไม่เห็น/กดไม่โดน = ไม่นับว่าทับ
          const ban = banEl && getComputedStyle(banEl).visibility !== 'hidden' ? banEl.getBoundingClientRect() : undefined
          const card = document.querySelector('.bloom-tour')?.getBoundingClientRect()
          const spot = document.querySelector('.react-joyride__spotlight, [data-test-id="spotlight"]')?.getBoundingClientRect()
          const inter = (a?: DOMRect, b?: DOMRect) => (a && b ? Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) * (Math.min(a.right, b.right) > Math.max(a.left, b.left) ? 1 : 0) : 0)
          return { bannerH: Math.round(ban?.height ?? 0), cardOverlapPx: Math.round(inter(ban, card)), spotOverlapPx: Math.round(inter(ban, spot)) }
        })
        overlaps.push(ov)
        const title = (await page.locator('.bloom-tour').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 30)
        const cardTop = await page.locator('.bloom-tour').first().boundingBox().then((b) => (b ? Math.round(b.y) : -1)).catch(() => -1)
        steps[`step${step} y${cardTop} ${title}`] = covered
        if (step === 0) await page.screenshot({ path: `${OUT}/qa-screenshots/p-serverwake-${TAG}-${w}-${mode}-first.png` })
        if (covered.length) await page.screenshot({ path: `${OUT}/qa-screenshots/p-serverwake-${TAG}-${w}-${mode}-step${step}.png` })
        const next = page.locator('.bloom-tour button').filter({ hasText: /^(ถัดไป|Next|เสร็จสิ้น|Done|เริ่มเลย|Got it|เข้าใจแล้ว)/ }).last()
        if (!(await next.isVisible().catch(() => false))) break
        await next.click({ timeout: 3000, force: true }).catch(() => {})
      }
      const total = Object.values(steps).reduce((n, l) => n + l.length, 0)
      writeFileSync(`${OUT}/p-serverwake-${TAG}-${w}-${mode}.json`, JSON.stringify({ total, steps, overlaps }, null, 2))
      console.log('[F8-09]', TAG, w, mode, 'buttons covered', total, 'banner∩card', JSON.stringify(overlaps.map((o) => `${o.bannerH}/${o.cardOverlapPx}/${o.spotOverlapPx}`)))
      // หลังทัวร์จบ แถบต้องกลับมาให้เห็น (ไม่ได้หายไปถาวร)
      await page.locator('.bloom-tour__skip').click({ timeout: 3000 }).catch(() => {})
      await expect(tour).toHaveCount(0, { timeout: 10_000 })
      await expect(page.getByTestId('server-wake-banner')).toBeVisible()
      expect(total).toBe(0)
      if (TAG !== 'before') expect(overlaps.every((o) => o.cardOverlapPx === 0)).toBe(true)
    })
  }
}
