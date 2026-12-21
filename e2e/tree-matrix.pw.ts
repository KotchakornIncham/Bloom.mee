import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/*  [launch-run-4 T-C] ภาพต้นไม้จริงบนหน้าแรก (ตัววาดเดียวกับผู้ใช้จริง) ครบ 16 MBTI × เลเวล 1/4/8 × จอคอม/มือถือ
    เลเวลภาพ n = ลำต้นขั้นโครงสร้าง n (เลเวลแรกของขั้น) + ใบ/ดอก และหญ้าที่เลเวลภาพ n (stack (n-1)×50)
    — ดู launch-run-4/TREE_SPEC.md · โหมดทดลอง (mock) แก้ค่าใน bloom:mock-db แล้วโหลดใหม่ ไม่เรียก backend
    ตรวจ: console error, รูปเสีย (naturalWidth 0), response 4xx/5xx ของไฟล์ภาพ/asset
    ภาพ: ../launch-run-4/qa-screenshots/tree/tree-<MBTI>-L<n>-<desktop|phone>.png + contact sheet
    กรอง: TREE_ONLY="INTJ,ESFP" · TREE_DEVICE=desktop|phone */

// [launch-run-7] เลือกโฟลเดอร์ผลได้ ไม่ทับหลักฐานรอบก่อน (ค่าเริ่มต้นคงเดิม)
const OUT = `${process.env.TREE_MATRIX_OUT ?? '../launch-run-4'}/qa-screenshots/tree`
const MBTI = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP']
const LEVELS = [1, 4, 8]
const TRUNK_STAGE_START = [1, 3, 6, 11, 21, 36, 56, 81]
const DEVICES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, isMobile: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true },
] as const
const ONLY = process.env.TREE_ONLY?.split(',')
const DEVICE = process.env.TREE_DEVICE

async function skipTour(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip').or(page.getByRole('alertdialog').getByRole('button', { name: /^(ข้าม|Skip)$/ })).first()
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function setTree(page: Page, mbti: string, n: number) {
  await page.evaluate(({ mbti, n, trunkStart }) => {
    const stacks = { mbtiType: mbti, knowledgeStack: (trunkStart - 1) * 50, emotionStack: (n - 1) * 50, healthStack: Math.max(1, (n - 1) * 50) }
    for (const store of [sessionStorage, localStorage]) {
      const raw = store.getItem('bloom:mock-db')
      if (!raw) continue
      const db = JSON.parse(raw)
      db.user = { ...db.user, ...stacks }
      if (db.activeAccountId && db.profiles?.[db.activeAccountId]?.user) {
        db.profiles[db.activeAccountId].user = { ...db.profiles[db.activeAccountId].user, ...stacks }
      }
      store.setItem('bloom:mock-db', JSON.stringify(db))
    }
  }, { mbti, n, trunkStart: TRUNK_STAGE_START[n - 1] })
}

for (const device of DEVICES) {
  if (DEVICE && DEVICE !== device.name) continue
  test.describe(`tree matrix ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile, hasTouch: device.isMobile, deviceScaleFactor: device.isMobile ? 2 : 1 })
    test(`16 MBTI × L1/L4/L8 · ${device.name}`, async ({ page }) => {
      test.setTimeout(20 * 60_000)
      mkdirSync(OUT, { recursive: true })
      const consoleErrors: string[] = []
      const badResponses: string[] = []
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)) })
      page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message.slice(0, 200)}`))
      page.on('response', (r) => {
        const url = r.url()
        if (r.status() >= 400 && !url.includes('/api/')) badResponses.push(`${r.status()} ${decodeURI(url)}`)
      })
      await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))
      await page.goto('/login')
      await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
      await skipTour(page, 4000)
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 })
      await skipTour(page, 5000)

      const results: { mbti: string; level: number; file: string; brokenImages: number; canvas: boolean }[] = []
      for (const mbti of MBTI) {
        if (ONLY && !ONLY.includes(mbti)) continue
        for (const n of LEVELS) {
          await setTree(page, mbti, n)
          await page.reload()
          await skipTour(page, 1200)
          await page.keyboard.press('Escape')
          const tree = page.locator('.tree-of-life').first()
          await tree.waitFor({ state: 'visible', timeout: 15_000 })
          await page.waitForTimeout(900) // ให้ canvas วาดเสร็จ (ลมไหวเป็นแอนิเมชันเล็กน้อย)
          const brokenImages = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src).length)
          const canvas = await page.evaluate(() => {
            const c = document.querySelector('.tree-of-life canvas') as HTMLCanvasElement | null
            return !!c && c.width > 0 && c.height > 0
          })
          const file = `tree-${mbti}-L${n}-${device.name}.png`
          await page.screenshot({ path: `${OUT}/${file}` })
          results.push({ mbti, level: n, file, brokenImages, canvas })
        }
      }
      writeFileSync(`${OUT}/../../tree-matrix-${device.name}.json`, JSON.stringify({ results, consoleErrors, badResponses }, null, 2))
      console.log(`[T-C] ${device.name}: ${results.length} shots · console errors ${consoleErrors.length} · bad responses ${badResponses.length} · broken images ${results.reduce((s, r) => s + r.brokenImages, 0)}`)

      // contact sheet: ภาพทั้งหมดของอุปกรณ์นี้ในหน้าเดียว (16 แถว × 3 เลเวล)
      const cell = device.name === 'desktop' ? 240 : 120
      const rows = [...new Set(results.map((r) => r.mbti))].map((m) =>
        `<tr><th>${m}</th>${LEVELS.map((n) => `<td><img src="${OUT.replace(/^.*\/qa-screenshots\//, '')}/tree-${m}-L${n}-${device.name}.png" style="height:${cell * (device.name === 'desktop' ? 0.625 : 2.16)}px"></td>`).join('')}</tr>`).join('')
      const html = `<html><body style="font:12px sans-serif;background:#fff"><h3>Bloom tree matrix · ${device.name}</h3><table><tr><th></th>${LEVELS.map((n) => `<th>L${n}</th>`).join('')}</tr>${rows}</table></body></html>`
      const sheetPath = `${OUT}/../tree-contact-${device.name}.html`
      writeFileSync(sheetPath, html)
      const sheet = await page.context().newPage()
      await sheet.setViewportSize({ width: 1400, height: 900 })
      await sheet.goto(`file:///${resolve(sheetPath).replace(/\\/g, '/')}`)
      await sheet.waitForTimeout(500)
      await sheet.screenshot({ path: `${OUT}/../tree-contact-${device.name}.png`, fullPage: true })
      await sheet.close()

      expect(results.filter((r) => !r.canvas).map((r) => r.file), 'tree canvas missing').toEqual([])
      expect(results.reduce((s, r) => s + r.brokenImages, 0), 'broken images').toBe(0)
      expect(badResponses, '4xx/5xx asset responses').toEqual([])
      expect(consoleErrors, 'console errors').toEqual([])
    })
  })
}

test('reduced motion: the tree does not keep animating (T-B/T-C)', async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    ;(window as unknown as { __raf: number }).__raf = 0
    const orig = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (cb) => { (window as unknown as { __raf: number }).__raf++; return orig(cb) }
  })
  await page.goto('/login')
  await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
  await skipTour(page, 4000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 })
  await skipTour(page, 5000)
  await setTree(page, 'INFP', 8)

  const rafOver2s = async () => {
    await page.reload()
    await skipTour(page, 1500)
    await page.keyboard.press('Escape')
    await page.locator('.tree-of-life').first().waitFor({ state: 'visible' })
    await page.waitForTimeout(1500)
    const a = await page.evaluate(() => (window as unknown as { __raf: number }).__raf)
    await page.waitForTimeout(2000)
    return (await page.evaluate(() => (window as unknown as { __raf: number }).__raf)) - a
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const normal = await rafOver2s()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await rafOver2s()
  console.log(`[T-C] rAF calls in 2s: normal ${normal}, reduced-motion ${reduced}`)
  // ตัวเลขทั้งหน้า (รวมพื้นหลัง/อนิเมชันอื่น) — ต้นไม้ต้องหยุดลมไหว จึงต้องลดลงชัดเจน
  expect(reduced).toBeLessThan(normal)
})
