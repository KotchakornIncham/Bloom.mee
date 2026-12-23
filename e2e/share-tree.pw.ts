import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

/*  [launch-run-9 Q1] ปุ่มแชร์ต้นไม้ต้องได้ "ภาพจริง" ไม่ใช่ขาว/โปร่งใส
    โหมดทดลอง · บังคับเส้นทางดาวน์โหลด (canShare = false) เพื่อดักไฟล์ที่สร้างจริง แล้ววัดพิกเซลของไฟล์นั้น
    ครอบ: desktop 1280 / มือถือ 360 × สว่าง/มืด × 4 สายพันธุ์ MBTI ที่เลเวลต่างกัน (16 ภาพ)
    [launch-run-10] + ชื่อผู้ใช้ (D9-01: ไทยยาว/อังกฤษ/อังกฤษยาว/อีโมจิ/ไม่มีชื่อ × สว่าง/มืด)
                    + ดินแห้ง/ต้นไม้เหี่ยวของโหมดจริงจัง (D9-06: ปกติ / ดินแห้ง / ดินแห้ง+เหี่ยว × หลายระดับต้นไม้)
    ตัวแปร: ST_OUT (ค่าเริ่ม ../launch-run-10) · ST_VP (1280,360) · ST_THEME (light,dark)
            ST_ONLY (basic|names|wilt — รันเฉพาะกลุ่ม) · ไฟล์ภาพรอบ 10 ขึ้นต้น r10- ไม่ทับของรอบ 9 */

const OUT = process.env.ST_OUT ?? '../launch-run-10'
const ONLY = process.env.ST_ONLY ?? null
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

async function measure(page: Page, path: string) {
  return page.evaluate(async (b64) => {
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
}

async function login(page: Page, vp: number) {
  await page.setViewportSize(vp >= 1000 ? { width: vp, height: 800 } : { width: vp, height: 740 })
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true })
  })
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skipTours(page, 10_000)
}

/** กดแชร์ → ดักไฟล์ดาวน์โหลด → บันทึก → วัดพิกเซล */
async function shareAndMeasure(page: Page, file: string) {
  const dl = page.waitForEvent('download', { timeout: 30_000 })
  await page.getByRole('button', { name: /^(แชร์|Share)$/ }).first().click({ timeout: 10_000 })
  const d = await dl
  const path = `${OUT}/qa-screenshots/${file}`
  await d.saveAs(path)
  return measure(page, path)
}

type MockSetup = { user?: Record<string, unknown>; dark: boolean; strict?: boolean; logsDaysAgo?: Partial<Record<'EMOTION' | 'HEALTH' | 'KNOWLEDGE', number>> }
async function applyMock(page: Page, setup: MockSetup) {
  await page.evaluate((st) => {
    const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
    db.user = { ...db.user, ...(st.user ?? {}) }
    if (st.logsDaysAgo) {
      // ล็อกเควสสำเร็จล่าสุดของแต่ละหมวด "n วันก่อน" — Dashboard คิดวันที่ไม่ได้ทำเควสจากตรงนี้ (เกณฑ์เดิม 5/10 วัน)
      db.questLogs = Object.entries(st.logsDaysAgo).map(([category, days], i) => {
        const at = new Date(Date.now() - (days as number) * 86_400_000 - 3_600_000).toISOString()
        return { id: `r10-log-${i}`, userId: db.user.id, questId: `q-${category}`, status: 'COMPLETED', completedAt: at, logDate: at.slice(0, 10), createdAt: at, quest: { code: `r10-${category}`, category, title: category } }
      })
    }
    sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
    for (const store of [localStorage, sessionStorage]) {
      const s = JSON.parse(store.getItem('bloom:settings') || '{}'); s.darkMode = st.dark; s.strictMode = !!st.strict; store.setItem('bloom:settings', JSON.stringify(s))
    }
  }, setup)
  await page.reload()
  await skipTours(page, 9000)
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(setup.dark ? 'dark' : 'light')
}

const NAMES = [
  { tag: 'th-long', name: 'ปิ่นปั้นผู้ยิ่งใหญ่ที่สุดในปฐพีนี้และตลอดกาลนานเท่านาน' },
  { tag: 'en', name: 'Mint' },
  { tag: 'en-long', name: 'Supercalifragilisticexpialidocious Wonderland Gardener' },
  { tag: 'emoji', name: 'น้ำใส 🌳👨‍👩‍👧✨' },
  { tag: 'noname', name: 'ผู้มาเยือน' },
]
for (const theme of THEMES) {
  if (ONLY && ONLY !== 'names') continue
  test(`share image with display names · ${theme}`, async ({ page }) => {
    test.setTimeout(5 * 60_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await login(page, 360)
    const rows: unknown[] = []
    for (const n of NAMES) {
      await applyMock(page, { user: { username: n.name, mbtiType: 'ENFP', knowledgeStack: 1000, emotionStack: 800, healthStack: 500 }, dark: theme === 'dark' })
      const file = `r10-d901-share-name-${n.tag}-${theme}.png`
      const stats = await shareAndMeasure(page, file)
      // แถบข้อความด้านบน (ชื่อ): นับพิกเซลตัวอักษร (ต่างจากสีฟ้ามาก) ในแถว y 105–160 → มีชื่อ = มีตัวอักษรตรงนั้น
      const nameInk = await page.evaluate(async (b64) => {
        const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
        const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0)
        let ink = 0, tot = 0
        for (let y = 105; y < 160; y += 2) {
          const ref = ctx.getImageData(4, y, 1, 1).data
          const row = ctx.getImageData(0, y, c.width, 1).data
          for (let x = 60; x < c.width - 60; x += 2) { tot++; const i = x * 4; if (Math.abs(row[i] - ref[0]) + Math.abs(row[i + 1] - ref[1]) + Math.abs(row[i + 2] - ref[2]) > 120) ink++ }
          // ขอบซ้าย/ขวาสุด 40px ต้องไม่มีตัวอักษร (ชื่อยาวไม่ล้นขอบ)
          for (const x of [10, 20, 30, c.width - 30, c.width - 20, c.width - 10]) { const i = x * 4; if (Math.abs(row[i] - ref[0]) + Math.abs(row[i + 1] - ref[1]) + Math.abs(row[i + 2] - ref[2]) > 120) return -1 }
        }
        return +(ink / tot).toFixed(4)
      }, readFileSync(`${OUT}/qa-screenshots/${file}`).toString('base64'))
      const row = { theme, tag: n.tag, file, nameInk, ...stats }
      rows.push(row)
      console.log('[D9-01]', JSON.stringify(row))
      writeFileSync(`${OUT}/r10-d901-share-names-${theme}.json`, JSON.stringify(rows, null, 2))
      expect(stats.w).toBe(1080)
      expect(stats.transparentRatio).toBe(0)
      expect(stats.blankRatio).toBeLessThan(0.05)
      expect(nameInk).not.toBe(-1) // ไม่ล้นขอบ
    }
  })
}

const WILT_TREES = [
  { mbti: 'INFP', k: 300, e: 300, h: 300 },
  { mbti: 'ISTP', k: 2500, e: 2500, h: 2500 },
  { mbti: 'ESFJ', k: 5000, e: 5000, h: 5000 },
]
const WILT_CASES: { tag: string; strict: boolean; logs: MockSetup['logsDaysAgo'] }[] = [
  { tag: 'normal', strict: true, logs: { EMOTION: 0, HEALTH: 0, KNOWLEDGE: 0 } },
  { tag: 'dry', strict: true, logs: { EMOTION: 0, HEALTH: 12, KNOWLEDGE: 0 } },
  { tag: 'dry-wilt', strict: true, logs: { EMOTION: 6, HEALTH: 12, KNOWLEDGE: 6 } },
  { tag: 'dry-dying', strict: true, logs: { EMOTION: 11, HEALTH: 12, KNOWLEDGE: 11 } },
  // โหมดปกติ (ไม่จริงจัง) ขาดเควสนานแค่ไหนก็ไม่เหี่ยว — ภาพต้องเหมือน normal
  { tag: 'casual-12days', strict: false, logs: { EMOTION: 12, HEALTH: 12, KNOWLEDGE: 12 } },
]
for (const theme of THEMES) {
  if (ONLY && ONLY !== 'wilt') continue
  test(`share image shows dry ground / wilting like the screen · ${theme}`, async ({ page }) => {
    test.setTimeout(8 * 60_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await login(page, 360)
    const rows: Record<string, unknown>[] = []
    for (const tree of WILT_TREES) {
      for (const c of WILT_CASES) {
        await applyMock(page, { user: { username: 'Mint', mbtiType: tree.mbti, knowledgeStack: tree.k, emotionStack: tree.e, healthStack: tree.h }, dark: theme === 'dark', strict: c.strict, logsDaysAgo: c.logs })
        // หน้าจอจริงในสภาพเดียวกัน: เก็บภาพไว้เทียบ + อ่าน filter ที่ canvas ลำต้น/ใบบนจอใช้อยู่
        const screenFilters = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLCanvasElement>('.dashboard__tree-capture-target canvas')).map((cv) => getComputedStyle(cv).filter).filter((f) => f && f !== 'none'))
        await page.screenshot({ path: `${OUT}/qa-screenshots/r10-d906-screen-${c.tag}-${tree.mbti}-${theme}.png` })
        const file = `r10-d906-share-${c.tag}-${tree.mbti}-${theme}.png`
        const stats = await shareAndMeasure(page, file)
        const row = { theme, case: c.tag, mbti: tree.mbti, file, screenFilters, ...stats }
        rows.push(row)
        console.log('[D9-06]', JSON.stringify(row))
        writeFileSync(`${OUT}/r10-d906-share-wilt-${theme}.json`, JSON.stringify(rows, null, 2))
        expect(stats.transparentRatio).toBe(0)
        expect(stats.blankRatio).toBeLessThan(0.05)
      }
      const by = (tag: string) => rows.find((r) => r.mbti === tree.mbti && r.case === tag) as { greenRatio: number; brownRatio: number; treeRatio: number }
      // ดินแห้ง+เหี่ยว: สีเขียวในแถบต้นไม้ลดลงเทียบกับปกติ · โหมดปกติขาดเควสนาน = เขียวเท่าปกติ (ไม่เหี่ยว)
      expect(by('dry-wilt').greenRatio).toBeLessThan(by('normal').greenRatio)
      expect(by('dry-dying').greenRatio).toBeLessThan(by('dry-wilt').greenRatio + 0.001)
      expect(Math.abs(by('casual-12days').greenRatio - by('normal').greenRatio)).toBeLessThan(0.01)
    }
  })
}

for (const vp of VPS) {
  for (const theme of THEMES) {
    if (ONLY && ONLY !== 'basic') continue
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
        const name = `r10-share-basic-${vp}-${theme}-${tree.mbti}.png`
        const path = `${OUT}/qa-screenshots/${name}`
        await d.saveAs(path)
        const stats = await measure(page, path)
        const row = { vp, theme, mbti: tree.mbti, stacks: [tree.k, tree.e, tree.h], file: name, ...stats }
        results.push(row)
        console.log('[Q1]', JSON.stringify(row))
        writeFileSync(`${OUT}/r10-share-basic-${vp}-${theme}.json`, JSON.stringify(results, null, 2))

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
