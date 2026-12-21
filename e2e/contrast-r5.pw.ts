import { test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { findContrastIssues, type ContrastResult } from './contrastCheck'

/*  [launch-run-5 J2] คอนทราสต์ WCAG หน้าที่รอบ 4 ยังไม่ได้วัด (โหมดทดลอง ไม่ต้องมี backend) — รายงานอย่างเดียว ไม่ทำให้ล้ม
    เลือกชุดด้วย env (รันทีละชุดตามกติกาหน่วยความจำ):
      C5_THEME=light|dark · C5_LANG=th|en · C5_VP=390|desktop · C5_SET=pages|main|quests-0|quests-1|quests-2
      C5_TAG=before|after (ชื่อไฟล์ผล) · C5_OUT=../launch-run-5
    pages     = MBTI, กระดานอันดับ (เต็มจอ + แผงหน้าแรก), แชท (รายการ + ห้อง), ตั้งค่า (หมายเหตุที่เคยใช้ --n300), โปรไฟล์, ร้านค้า
    main      = หน้าหลัก (home/settings/shop/profile/quests/story) — ใช้กับ desktop
    quests-N  = เปิดทุกเควสในแท็บ N แล้ววัดหน้าแรกของเควส
    ผล: <OUT>/j2-contrast-<set>-<vp>-<lang>-<theme>-<tag>.json · ภาพของหน้าที่มีจุดไม่ผ่าน → <OUT>/qa-screenshots/j2-… */

const OUT = process.env.C5_OUT ?? '../launch-run-5'
const THEME = (process.env.C5_THEME ?? 'light') as 'light' | 'dark'
const LANG = (process.env.C5_LANG ?? 'th') as 'th' | 'en'
const VP = process.env.C5_VP ?? '390'
const SET = process.env.C5_SET ?? 'pages'
const TAG = process.env.C5_TAG ?? 'after'
const NAME = `${SET}-${VP}-${LANG}-${THEME}-${TAG}`

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip')
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}
async function escape(page: Page, n = 3) {
  for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120) }
}
async function goHome(page: Page) {
  await escape(page)
  await page.locator('[data-tour="nav-home"] a').click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(400)
  await skip(page, 800)
}

test.use(VP === 'desktop'
  ? { viewport: { width: 1280, height: 800 }, actionTimeout: 8000 }
  : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })

test(`J2 contrast · ${NAME}`, async ({ page }) => {
  test.setTimeout(8 * 60_000)
  await page.addInitScript((l) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify(l))
    try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* ไม่มี storage */ }
  }, LANG)
  const results: Record<string, ContrastResult> = {}
  const check = async (label: string) => {
    await page.waitForTimeout(700)
    results[label] = await findContrastIssues(page)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    writeFileSync(`${OUT}/j2-contrast-${NAME}.json`, JSON.stringify(results, null, 2))
    const r = results[label]
    console.log(`[J2] ${NAME} ${label}: checked ${r.checked}, unknown ${r.unknown}, below WCAG ${r.issues.length}`)
    // [launch-run-7] C5_SHOTS=all → เก็บภาพทุกหน้า (ใช้ทำภาพก่อน/หลัง) · ค่าเริ่ม: เฉพาะหน้าที่มีจุดไม่ผ่าน
    if (r.issues.length || process.env.C5_SHOTS === 'all') await page.screenshot({ path: `${OUT}/qa-screenshots/j2-${NAME}-${label.replace(/[^\w-]+/g, '_')}.png` }).catch(() => {})
  }

  await page.goto('/login')
  await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
  await skip(page, 4000)
  // ธีมต้องตั้งก่อนวัดหน้า MBTI → ตั้งใน storage ทั้งสองที่แล้วโหลดใหม่ (โหมดทดลองอ่าน sessionStorage)
  await page.evaluate(({ dark, l }) => {
    const s = JSON.parse(sessionStorage.getItem('bloom:settings') || localStorage.getItem('bloom:settings') || '{}')
    s.darkMode = dark
    sessionStorage.setItem('bloom:settings', JSON.stringify(s)); localStorage.setItem('bloom:settings', JSON.stringify(s))
    sessionStorage.setItem('bloom:language', JSON.stringify(l)); localStorage.setItem('bloom:language', JSON.stringify(l))
  }, { dark: THEME === 'dark', l: LANG })
  await page.reload()
  await skip(page, 3000)
  if (SET === 'pages') await check('mbti')
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 5000)
  await escape(page)
  const actualTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  const actualLang = await page.evaluate(() => document.documentElement.lang)
  if (actualTheme !== THEME || actualLang !== LANG) throw new Error(`theme/lang not applied: ${actualTheme}/${actualLang}`)

  if (SET === 'pages' || SET === 'main') {
    await check('home')
    if (SET === 'pages') {
      // กระดานอันดับ: แผงซ้ายของหน้าแรก (ถ้าแสดง) + เต็มจอ
      await page.locator('[data-tour="home-friends"]').first().click().catch(() => {})
      await skip(page, 2000)
      await check('leaderboard')
      await goHome(page)
      // แผงข้อมูล MBTI/ต้นไม้ (TreeSummaryModal — เคยใช้ --n300)
      await page.locator('[data-tour="home-tree-info"]').first().click().catch(() => {})
      await skip(page, 1500)
      await check('tree-info')
      await goHome(page)
    }
    await page.locator('[data-tour="home-settings"]').first().click().catch(() => {})
    await skip(page, 1200)
    await check('settings')
    if (SET === 'pages') {
      // หมายเหตุใน Settings ที่เคยใช้ --n300 อยู่ในหน้าย่อย (เสียง/ภาษา/ความเป็นส่วนตัว ฯลฯ) — เปิดทีละปุ่มในแผงตั้งค่า
      // ปุ่มในหมวดบัญชี: 0 โปรไฟล์ (หมายเหตุอีเมล/MBTI ล็อก) · 1 แจ้งเตือน (หมายเหตุบันทึกอัตโนมัติ) · 2 ความเป็นส่วนตัว
      for (const [i, sub] of [[0, 'profile'], [1, 'notifications'], [2, 'privacy']] as const) {
        const b = page.locator('.settings-account-grid button').nth(i)
        await b.scrollIntoViewIfNeeded().catch(() => {})
        await b.click({ timeout: 3000 }).catch(() => {})
        await page.waitForTimeout(800)
        await check(`settings › ${sub}`)
        await page.locator('[data-testid="submodal-close"]').click({ timeout: 2000 }).catch(() => page.keyboard.press('Escape'))
        await page.waitForTimeout(400)
        if (!(await page.locator('.settings-account-grid').first().isVisible().catch(() => false))) {
          await page.locator('[data-tour="home-settings"]').first().click().catch(() => {})
          await page.waitForTimeout(600)
        }
      }
    }
    await goHome(page)
    await page.locator('[data-tour="nav-shop"] a').click().catch(() => {})
    await skip(page, 1200)
    await check('shop')
    await goHome(page)
    await page.locator('[data-tour="nav-profile"] a').click().catch(() => {})
    await skip(page, 1200)
    await check('profile')
    await goHome(page)
    if (SET === 'main') {
      await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
      await page.locator('.quest-floating-menu button').first().click().catch(() => {})
      await skip(page, 1200)
      await check('quests')
      await goHome(page)
    }
    await page.locator('[data-tour="nav-story"] a').click().catch(() => {})
    await skip(page, 1500)
    await check('story-feed')
    if (SET === 'pages') {
      // แชท: เมนูของหน้าเรื่องราว → แชท (มือถือต้องเปิด ☰ ก่อน)
      const grid = page.locator('.story-grid-btn', { hasText: /^(แชท|Chat)/ }).first()
      const onScreen = await grid.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth }).catch(() => false)
      if (!onScreen) await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click().catch(() => {})
      await grid.click().catch(() => {})
      await skip(page, 1200)
      await check('chat-list')
      const row = page.locator('[data-testid="chat-list-row"]').first()
      if (await row.isVisible().catch(() => false)) await row.click().catch(() => {})
      else await page.locator('.story-chat-new__item').first().click().catch(() => {})
      await page.waitForTimeout(1200)
      await check('chat-room')
    }
  }

  const qm = SET.match(/^quests-(\d)$/)
  if (qm) {
    const tab = Number(qm[1])
    const openTab = async () => {
      await goHome(page)
      await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
      await skip(page, 1200)
      await page.locator('.quest-floating-menu button').nth(tab).click().catch(() => {})
      await skip(page, 1500)
      // แท็บเรียนรู้: เควสเสริม 5 อันอยู่ในแผงข้าง — เปิดแผงไว้ด้วย
      if (tab === 0) { await page.locator('[data-tour="learning-side-toggle"]').click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(500) }
    }
    // แท็บสุขภาพจิต: เช็คอินอารมณ์ก่อน ไม่งั้นไพ่ทิพย์/ไดอารี่เป็นหน้า "เช็คอินก่อน"
    if (tab === 2) {
      await page.locator('[data-tour="home-mood"]').first().click().catch(() => {})
      await skip(page, 2500)
      await page.locator('.mood-checkin-mood-btn').first().click({ timeout: 8000 }).catch(() => {})
      await page.locator('.mood-checkin-submit-btn').click({ timeout: 8000 }).catch(() => {})
      await page.waitForTimeout(1500)
    }
    await openTab()
    await check(`tab ${tab} list`)
    const itemSel = '.quest-gate-view__row, .learning-quest-map__node, .learning-quest-map__side-item'
    const count = await page.locator(itemSel).count()
    for (let i = 0; i < count; i++) {
      if (i > 0) await openTab()
      const close = page.locator('.screening__close')
      if (await close.isVisible().catch(() => false)) { await close.click().catch(() => {}); await page.waitForTimeout(300) }
      const item = page.locator(itemSel).nth(i)
      const name = (((await item.getAttribute('title').catch(() => null)) || (await item.innerText().catch(() => ''))) ?? '').replace(/\s+/g, ' ').slice(0, 28)
      await item.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {})
      await item.click({ force: true }).catch(() => {})
      await skip(page, 2500)
      await check(`tab ${tab} #${i} ${name}`)
    }
  }

  const total = Object.values(results).reduce((a, r) => ({ c: a.c + r.checked, u: a.u + r.unknown, i: a.i + r.issues.length }), { c: 0, u: 0, i: 0 })
  console.log(`[J2] ${NAME} TOTAL: checked ${total.c}, unknown ${total.u}, below WCAG ${total.i}`)
})
