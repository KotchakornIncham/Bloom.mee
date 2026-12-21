import { expect, test, type Page } from '@playwright/test'
import { writeFileSync, mkdirSync } from 'node:fs'
import { findOverlaps, type OverlapIssue } from './overlapCheck'

/*  [launch-run-4 H5] แถบเมนูล่าง/แถบบน/โทสต์ ต้องไม่บังปุ่มหรือช่องกรอก — โหมดทดลอง (mock ไม่เรียก backend)
    viewport 360x740 · 390x844 (iPhone) · 430x932 × ไทย/อังกฤษ × สว่าง/มืด
    หน้าหลัก: หน้าแรก, ตั้งค่า, ร้านค้า, โปรไฟล์, สตอรี่ (ฟีด/เพื่อน/รายการแชท/ห้องแชท)
    เควสทุกอัน: OVERLAP_QUESTS=1 (เปิดหน้าเควสแต่ละอันแล้วตรวจ)
    กรองชุด: OVERLAP_ONLY="360x740-th-light" · ผล: ../launch-run-4/overlap-<ชุด>.json + ภาพหน้าที่พัง */

// [launch-run-6] OVERLAP_OUT เลือกโฟลเดอร์ผลได้ ไม่ทับหลักฐานรอบก่อน (ค่าเริ่มต้นคงเดิม)
const OUT = process.env.OVERLAP_OUT ?? '../launch-run-4'
const SHOTS = `${OUT}/qa-screenshots`
const VIEWPORTS = [{ w: 360, h: 740 }, { w: 390, h: 844 }, { w: 430, h: 932 }]
const COMBOS = VIEWPORTS.flatMap((vp) => (['th', 'en'] as const).flatMap((lang) => (['light', 'dark'] as const).map((theme) => ({ vp, lang, theme }))))
const ONLY = process.env.OVERLAP_ONLY?.split(',')
const WITH_QUESTS = process.env.OVERLAP_QUESTS === '1'
/** รันเฉพาะแท็บเควสเดียว (0,1,2…) — แบ่งรอบให้สั้น เครื่องหน่วยความจำน้อย · ข้ามหน้าหลักด้วย OVERLAP_SKIP_MAIN=1 */
const ONLY_TAB = process.env.OVERLAP_TAB !== undefined ? Number(process.env.OVERLAP_TAB) : null
const SKIP_MAIN = process.env.OVERLAP_SKIP_MAIN === '1'

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip')
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function escapeAll(page: Page) {
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120) }
}

async function goHome(page: Page) {
  await escapeAll(page)
  await page.locator('[data-tour="nav-home"] a').click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(400)
  await skip(page, 800)
}

for (const { vp, lang, theme } of COMBOS) {
  const name = `${vp.w}x${vp.h}-${lang}-${theme}`
  if (ONLY && !ONLY.includes(name)) continue
  test.describe(`overlap ${name}`, () => {
    test.use({ viewport: { width: vp.w, height: vp.h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, actionTimeout: 8000 })
    test(`no fixed bar covers controls · ${name}`, async ({ page }) => {
      test.setTimeout(WITH_QUESTS ? 15 * 60_000 : 5 * 60_000)
      await page.addInitScript((l) => {
        localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
        localStorage.setItem('bloom:language', JSON.stringify(l))
      }, lang)
      const results: Record<string, OverlapIssue[]> = {}
      const partSuffix = `${WITH_QUESTS ? '-quests' : ''}${ONLY_TAB !== null ? `-tab${ONLY_TAB}` : ''}`
      const check = async (label: string) => {
        console.log(`[H5] checking ${label}`)
        await page.waitForTimeout(500)
        const issues = await findOverlaps(page)
        results[label] = issues
        // บันทึกทุกหน้า — ถ้าถูกปิดกลางคัน (หน่วยความจำ) ยังรู้ว่าตรวจถึงไหนแล้ว
        mkdirSync(OUT, { recursive: true })
        writeFileSync(`${OUT}/overlap-${name}${partSuffix}.partial.json`, JSON.stringify(results, null, 2))
        if (issues.length) await page.screenshot({ path: `${SHOTS}/h5-${name}-${label.replace(/[^\w-]+/g, '_')}.png` }).catch(() => {})
      }

      await page.goto('/login')
      await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
      await skip(page, 4000)
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 })
      await skip(page, 5000)
      // ธีม: ตั้งผ่าน settings ที่แอปเก็บ (bloom:settings.darkMode) แล้วโหลดใหม่
      // โหมดทดลอง = tester session เก็บค่าใน sessionStorage (appStorage) → ตั้งทั้งสองที่ แล้วโหลดใหม่
      await page.evaluate(({ dark, l }) => {
        const s = JSON.parse(sessionStorage.getItem('bloom:settings') || localStorage.getItem('bloom:settings') || '{}')
        s.darkMode = dark
        const raw = JSON.stringify(s)
        sessionStorage.setItem('bloom:settings', raw)
        localStorage.setItem('bloom:settings', raw)
        sessionStorage.setItem('bloom:language', JSON.stringify(l))
        localStorage.setItem('bloom:language', JSON.stringify(l))
      }, { dark: theme === 'dark', l: lang })
      await page.reload()
      await skip(page, 3000)
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme)
      // ยืนยันว่าภาษาเปลี่ยนจริง (รอบก่อนชุด EN อาจรันเป็นไทย เพราะตั้งแค่ localStorage)
      await expect(page.locator('[data-tour="nav-home"]')).toContainText(lang === 'en' ? /Home/ : /หน้าแรก/, { timeout: 5000 })

      if (!SKIP_MAIN) {
      await check('home')

      await page.locator('[data-tour="home-settings"]').first().click().catch(() => {})
      await skip(page, 1500)
      await check('settings')
      await goHome(page)

      await page.locator('[data-tour="nav-shop"] a').click().catch(() => {})
      await skip(page, 1500)
      await check('shop')
      await goHome(page)

      await page.locator('[data-tour="nav-profile"] a').click().catch(() => {})
      await skip(page, 1500)
      await check('profile')
      await goHome(page)

      await page.locator('[data-tour="nav-story"] a').click().catch(() => {})
      await skip(page, 1500)
      await check('story-feed')
      const menu = async (label: RegExp) => {
        await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click().catch(() => {})
        await page.waitForTimeout(300)
        await page.locator('.story-sidebar .story-grid-btn', { hasText: label }).first().click().catch(() => {})
        await skip(page, 1000)
      }
      await menu(/^(เพื่อน|Friends)/)
      await check('story-friends')
      await menu(/^(แชท|Chat)/)
      await check('story-chat-list')
      await page.locator('.story-chat-new__item, [data-testid="chat-list-row"]').first().click().catch(() => {})
      await skip(page, 800)
      await check('story-chat-thread')
      await goHome(page)
      }

      if (WITH_QUESTS) {
        const openTab = async (tab: number) => {
          // เมนูเควสลอยเป็นปุ่มสลับ (กดซ้ำ = ปิด) → ลองจนกว่าหน้าเควสหมวดนั้นจะเปิดจริง
          for (let attempt = 0; attempt < 3; attempt++) {
            await goHome(page)
            await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
            const btn = page.locator('.quest-floating-menu button').nth(tab)
            if (!(await btn.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false))) {
              await skip(page, 800)
              continue
            }
            await btn.click().catch(() => {})
            if (await page.locator('.quest-section-root').waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) break
          }
          await skip(page, 1500)
          await page.locator('[data-tour="learning-side-toggle"]').click({ timeout: 1000 }).catch(() => {})
        }
        await page.locator('[data-tour="nav-quests"] a').click()
        await skip(page, 1500)
        const tabCount = await page.locator('.quest-floating-menu button').count()
        const itemSel = '.quest-gate-view__row, .learning-quest-map__node, .learning-quest-map__side-item'
        for (let tab = 0; tab < tabCount; tab++) {
          if (ONLY_TAB !== null && tab !== ONLY_TAB) continue
          await openTab(tab)
          await check(`quests-tab${tab}`)
          await page.screenshot({ path: `${SHOTS}/h5-${name}-quests-tab${tab}-overview.png` }).catch(() => {})
          const count = await page.locator(itemSel).count()
          console.log(`[H5] tab ${tab}: ${count} quest entries`)
          for (let i = 0; i < count; i++) {
            if (i > 0) await openTab(tab)
            const item = page.locator(itemSel).nth(i)
            if (await item.isDisabled().catch(() => true)) continue
            const title = ((await item.getAttribute('title').catch(() => null)) || (await item.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 24)
            await item.click({ force: true }).catch(() => {})
            await skip(page, 1200)
            await check(`quest-t${tab}-${i}-${title}`)
          }
        }
      }

      mkdirSync(OUT, { recursive: true })
      writeFileSync(`${OUT}/overlap-${name}${partSuffix}.json`, JSON.stringify(results, null, 2))
      const total = Object.values(results).reduce((n, l) => n + l.length, 0)
      console.log(`[H5] ${name}: ${Object.keys(results).length} screens, ${total} issues`)
      for (const [label, list] of Object.entries(results)) for (const it of list) console.log(`  ${label}: ${it.kind} ${it.target} ← ${it.by} @${it.rect}`)
      if (process.env.OVERLAP_REPORT_ONLY !== '1') expect(total, 'fixed bars covering controls').toBe(0)
    })
  })
}
