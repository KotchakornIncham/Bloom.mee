import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

/*  [launch-run-9 Q1] ปุ่มแชร์ต้นไม้ต้องได้ "ภาพจริง" ไม่ใช่ขาว/โปร่งใส
    โหมดทดลอง · บังคับเส้นทางดาวน์โหลด (canShare = false) เพื่อดักไฟล์ที่สร้างจริง แล้ววัดพิกเซลของไฟล์นั้น
    ครอบ: desktop 1280 / มือถือ 360 × สว่าง/มืด × 4 สายพันธุ์ MBTI ที่เลเวลต่างกัน (16 ภาพ)
    ตัวแปร: ST_OUT (ค่าเริ่ม ../launch-run-9) · ST_VP (1280,360) · ST_THEME (light,dark) */

const OUT = process.env.ST_OUT ?? '../launch-run-9'
const VPS = (process.env.ST_VP ?? '1280,360').split(',').map(Number)
const THEMES = (process.env.ST_THEME ?? 'light,dark').split(',') as ('light' | 'dark')[]
// knowledge/emotion/health stack → เลเวลภาพ (50 ต่อเลเวล) · health 0 = พื้นเรียบ (ผู้ใช้ใหม่)
const TREES = [
  { mbti: 'INTJ', k: 60, e: 60, h: 0 },
  { mbti: 'ENFP', k: 1000, e: 800, h: 500 },
  { mbti: 'ISTP', k: 2500, e: 2500, h: 2500 },
  { mbti: 'ESFJ', k: 5000, e: 5000, h: 5000 },
]

async function skipTours(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const b = page.locator('.bloom-tour__skip')
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(300)
  }
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
}

for (const vp of VPS) {
  for (const theme of THEMES) {
    test(`share image is a real picture · ${vp} · ${theme}`, async ({ page }) => {
      test.setTimeout(4 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      await page.setViewportSize(vp >= 1000 ? { width: vp, height: 800 } : { width: vp, height: 740 })
      await page.addInitScript(() => {
        localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
        Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true })
      })
      await page.goto('/login')
      await page.getByTestId('demo-start').click()
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
      await skipTours(page, 10_000)

      const results: unknown[] = []
      for (const tree of TREES) {
        await page.evaluate(({ tree, dark }) => {
          const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
          db.user = { ...db.user, mbtiType: tree.mbti, knowledgeStack: tree.k, emotionStack: tree.e, healthStack: tree.h }
          sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
          for (const st of [localStorage, sessionStorage]) {
            const s = JSON.parse(st.getItem('bloom:settings') || '{}'); s.darkMode = dark; st.setItem('bloom:settings', JSON.stringify(s))
          }
        }, { tree, dark: theme === 'dark' })
        await page.reload()
        await skipTours(page, 9000)
        expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme)

        const dl = page.waitForEvent('download', { timeout: 30_000 })
        await page.getByRole('button', { name: /^(แชร์|Share)$/ }).first().click({ timeout: 10_000 })
        const d = await dl
        const name = `q1-share-after-${vp}-${theme}-${tree.mbti}.png`
        const path = `${OUT}/qa-screenshots/${name}`
        await d.saveAs(path)
        const stats = await page.evaluate(async (b64) => {
          const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0)
          const all = ctx.getImageData(0, 0, c.width, c.height).data
          let blankish = 0, total = 0, transparent = 0
          for (let i = 0; i < all.length; i += 4 * 53) {
            total++
            if (all[i + 3] < 16) { transparent++; blankish++ } else if (all[i] > 245 && all[i + 1] > 245 && all[i + 2] > 245) blankish++
          }
          // พื้นที่ต้นไม้: แถบกลางภาพ — นับพิกเซลที่ "ไม่ใช่สีท้องฟ้า" (ต่างจากพิกเซลขอบซ้ายในแถวเดียวกันมาก)
          let treePx = 0, treeTotal = 0, green = 0, brown = 0
          for (let y = Math.round(c.height * 0.2); y < Math.round(c.height * 0.8); y += 6) {
            const ref = ctx.getImageData(8, y, 1, 1).data
            for (let x = Math.round(c.width * 0.3); x < Math.round(c.width * 0.7); x += 6) {
              const i = (y * c.width + x) * 4
              const r = all[i], g = all[i + 1], b = all[i + 2]
              treeTotal++
              if (Math.abs(r - ref[0]) + Math.abs(g - ref[1]) + Math.abs(b - ref[2]) > 60) treePx++
              if (g > r + 8 && g > b + 8) green++
              if (r > g + 10 && g > b && r < 200) brown++
            }
          }
          const sky = ctx.getImageData(Math.round(c.width / 2), 20, 1, 1).data
          return {
            w: img.width, h: img.height,
            blankRatio: +(blankish / total).toFixed(3), transparentRatio: +(transparent / total).toFixed(3),
            treeRatio: +(treePx / treeTotal).toFixed(3), greenRatio: +(green / treeTotal).toFixed(3), brownRatio: +(brown / treeTotal).toFixed(3),
            skyTop: [sky[0], sky[1], sky[2], sky[3]],
          }
        }, readFileSync(path).toString('base64'))
        const row = { vp, theme, mbti: tree.mbti, stacks: [tree.k, tree.e, tree.h], file: name, ...stats }
        results.push(row)
        console.log('[Q1]', JSON.stringify(row))
        writeFileSync(`${OUT}/q1-share-after-${vp}-${theme}.json`, JSON.stringify(results, null, 2))

        expect(stats.w).toBe(1080)
        expect(stats.h).toBe(1350)
        expect(stats.transparentRatio).toBe(0) // พื้นหลังทึบทั้งภาพ
        expect(stats.blankRatio).toBeLessThan(0.05) // ไม่ใช่ขาว/โปร่งใส
        expect(stats.skyTop[3]).toBe(255)
        // มีต้นไม้ตรงกลาง (ต้นเลเวล 1 เล็กสุดวัดได้ ~2.7% · ภาพว่าง = 0)
        expect(stats.treeRatio).toBeGreaterThan(0.01)
        expect(stats.greenRatio + stats.brownRatio).toBeGreaterThan(0.01)
      }
    })
  }
}
