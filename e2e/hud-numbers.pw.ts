import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-8 P1] แถบสถานะด้านบน (4 ช่อง: เลเวล/EXP/เหรียญ/วันต่อเนื่อง) เมื่อตัวเลขยาว — โหมดทดลอง (mock)
    ตั้งค่าเหรียญ/วันใน sessionStorage 'bloom:mock-db' แล้วโหลดใหม่ วัด:
      - ข้อความในช่องถูกตัด (scrollWidth > clientWidth) หรือไม่
      - ช่องล้นจอ/ทับกัน/ทับปุ่มข้างเคียง (ปุ่มมุมขวาบน) หรือไม่
    ตัวแปร: HUD_OUT (ค่าเริ่ม ../launch-run-8) · HUD_TAG (before/after) · HUD_VP (เช่น 320,360) · HUD_STRICT=1 → ล้มเมื่อพบปัญหา */

const OUT = process.env.HUD_OUT ?? '../launch-run-8'
const TAG = process.env.HUD_TAG ?? 'after'
const STRICT = process.env.HUD_STRICT === '1'
const ALL_VP = [320, 360, 390, 430, 1280]
const VPS = process.env.HUD_VP ? process.env.HUD_VP.split(',').map(Number) : ALL_VP
const VALUES = [
  { coins: 12, streak: 2 },
  { coins: 999, streak: 99 },
  { coins: 12345, streak: 365 },
  { coins: 1234567, streak: 365 },
]

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /^(ข้าม|Skip)$/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

type Problem = { kind: string; detail: string }

async function measure(page: Page): Promise<{ texts: string[]; labels: (string | null)[]; problems: Problem[] }> {
  return page.evaluate(() => {
    const problems: { kind: string; detail: string }[] = []
    const pills = Array.from(document.querySelectorAll<HTMLElement>('.game-top-hud > .hud-pill')).filter((p) => getComputedStyle(p).display !== 'none')
    const texts = pills.map((p) => (p.textContent ?? '').replace(/\s+/g, ' ').trim())
    const labels = pills.map((p) => p.getAttribute('aria-label') ?? p.getAttribute('title'))
    const vw = window.innerWidth
    const rects = pills.map((p) => p.getBoundingClientRect())
    pills.forEach((p, i) => {
      const r = rects[i]
      if (r.left < 0 || r.right > vw) problems.push({ kind: 'off-screen', detail: `${texts[i]} ${Math.round(r.left)}..${Math.round(r.right)} / ${vw}` })
      for (const el of [p, ...Array.from(p.querySelectorAll<HTMLElement>('span'))]) {
        if (getComputedStyle(el).display === 'none') continue
        if (el.scrollWidth > el.clientWidth + 1) problems.push({ kind: 'truncated', detail: `"${(el.textContent ?? '').trim()}" ${el.scrollWidth}>${el.clientWidth}` })
      }
      for (let j = i + 1; j < rects.length; j++) {
        const o = rects[j]
        if (r.right > o.left + 1 && o.right > r.left + 1 && r.bottom > o.top && o.bottom > r.top) problems.push({ kind: 'pills-overlap', detail: `${texts[i]} × ${texts[j]}` })
      }
    })
    // ปุ่มข้างเคียง (คลัสเตอร์ขวา/มุม) ต้องไม่ถูกแถบทับ
    const others = Array.from(document.querySelectorAll<HTMLElement>('.dashboard__right-cluster button, .dashboard__corner-actions button, .dashboard__back-btn'))
      .filter((b) => { const s = getComputedStyle(b); const r = b.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 })
    for (const b of others) {
      const o = b.getBoundingClientRect()
      rects.forEach((r, i) => {
        if (r.right > o.left + 1 && o.right > r.left + 1 && r.bottom > o.top + 1 && o.bottom > r.top + 1) problems.push({ kind: 'covers-button', detail: `${texts[i]} × ${b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.className}` })
      })
    }
    return { texts, labels, problems }
  })
}

for (const vp of VPS) {
  for (const lang of ['th', 'en'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      const name = `${vp}-${lang}-${theme}`
      test(`P1 HUD long numbers ${name}`, async ({ page }) => {
        test.setTimeout(3 * 60_000)
        mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
        await page.setViewportSize({ width: vp, height: vp >= 1000 ? 800 : 740 })
        await page.addInitScript(({ l, dark }) => {
          localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
          localStorage.setItem('bloom:language', JSON.stringify(l))
          try {
            sessionStorage.setItem('bloom:language', JSON.stringify(l))
            const s = JSON.parse(sessionStorage.getItem('bloom:settings') || '{}')
            s.darkMode = dark
            sessionStorage.setItem('bloom:settings', JSON.stringify(s))
          } catch { /* storage ปิด */ }
        }, { l: lang, dark: theme === 'dark' })
        await page.goto('/login')
        await page.getByTestId('demo-start').click()
        await skip(page, 3000)
        await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
        await skip(page, 6000)
        await expect(page.locator('.game-top-hud')).toBeVisible({ timeout: 15_000 })
        // โหมดทดลองล้าง sessionStorage ตอนเริ่ม → ตั้งธีมหลังเข้าแล้ว (โหลดใหม่ในลูปด้านล่างจะใช้ค่านี้)
        await page.evaluate((dark) => {
          for (const st of [sessionStorage, localStorage]) {
            const s = JSON.parse(st.getItem('bloom:settings') || '{}')
            s.darkMode = dark
            st.setItem('bloom:settings', JSON.stringify(s))
          }
        }, theme === 'dark')

        const results: Record<string, unknown> = {}
        let total = 0
        for (const v of VALUES) {
          await page.evaluate(({ coins, streak }) => {
            const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
            // MBTI ที่ตัวอักษรกว้าง + เลเวล 2 หลัก ตามที่ผู้ใช้รายงาน ("ESFP L…")
            db.user = { ...db.user, coins, streak, mbtiType: 'ESFP', level: 12 }
            sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
          }, v)
          await page.reload()
          await skip(page, 1500)
          for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
          await expect(page.locator('.game-top-hud')).toBeVisible({ timeout: 15_000 })
          await expect(page.locator('[data-tour="home-coins"]')).toBeVisible()
          await page.waitForTimeout(1200)
          expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme)
          // ฉากรับต้นกล้า (PlantIntro) ซ่อนแถบไว้ระหว่างเล่น — รอให้แถบแสดงจริงก่อนวัด/ถ่ายภาพ
          await expect.poll(() => page.locator('.game-top-hud').evaluate((el) => getComputedStyle(el).opacity), { timeout: 20_000 }).toBe('1')
          const m = await measure(page)
          total += m.problems.length
          const key = `coins ${v.coins} · streak ${v.streak}`
          results[key] = m
          console.log(`[P1] ${TAG} ${name} ${key}: ${m.texts.join(' | ')} → ${m.problems.length ? m.problems.map((p) => `${p.kind} ${p.detail}`).join('; ') : 'OK'}`)
          await page.screenshot({ path: `${OUT}/qa-screenshots/p1-hud-${TAG}-${name}-${v.coins}.png`, clip: { x: 0, y: 0, width: vp, height: 90 } }).catch(() => {})
        }
        writeFileSync(`${OUT}/p1-hud-${TAG}-${name}.json`, JSON.stringify(results, null, 2))
        if (STRICT) expect(total, 'HUD problems (truncated / off-screen / overlap)').toBe(0)
      })
    }
  }
}
