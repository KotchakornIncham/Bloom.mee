import { test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { assertEnglish, forceEnglish, skipTours as skipToursStrict, thaiOnScreen } from './i18nScan'

/** ข้ามทัวร์ — ไม่ล้มถ้าปุ่มข้ามหายไประหว่างกด (ทัวร์ปิดเองพอดี) */
const skipTours = (page: Page, ms: number) => skipToursStrict(page, ms).catch(() => page.waitForTimeout(300))

/*  [launch-run-7 N1] สแกนภาษาไทยที่หลงเหลือในโหมดอังกฤษ — หน้าหลักทั้งหมด จอ 360 px · โหมดทดลอง (mock ไม่เรียก backend)
    แทน i18n-en.live.ts (รอบนี้ห้ามรัน e2e live) · ไม่ล้มเมื่อพบ: บันทึกรายการลง <I18N_OUT>/i18n-en-mock-<tag>.json
    เพื่อให้รู้ว่าต้องแปลอะไร (ตั้ง I18N_STRICT=1 → ล้มถ้ายังมีไทย) */

const OUT = process.env.I18N_OUT ?? '../launch-run-9'
const TAG = process.env.I18N_TAG ?? 'after'
const STRICT = process.env.I18N_STRICT === '1'

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })

async function escape(page: Page, n = 3) {
  for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120) }
}
async function goHome(page: Page) {
  await escape(page)
  await page.locator('[data-tour="nav-home"] a').click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(400)
  await skipTours(page, 800)
}

test('N1 English mode: no leftover Thai on main pages at 360px (mock)', async ({ page }) => {
  test.setTimeout(7 * 60_000)
  mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
  await forceEnglish(page)
  const found: Record<string, string[]> = {}
  const scan = async (label: string) => {
    await page.waitForTimeout(700)
    const t = await thaiOnScreen(page)
    found[label] = t
    writeFileSync(`${OUT}/i18n-en-mock-${TAG}.json`, JSON.stringify(found, null, 2))
    console.log(`[N1] ${label}: ${t.length}${t.length ? ' → ' + t.slice(0, 4).join(' | ') : ''}`)
    if (t.length) await page.screenshot({ path: `${OUT}/qa-screenshots/i18n-en-mock-${TAG}-${label.replace(/[^\w-]+/g, '_')}.png` }).catch(() => {})
  }

  await page.goto('/login')
  await skipTours(page, 1000)
  await scan('login')
  await page.goto('/register')
  await skipTours(page, 1000)
  await scan('register')
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await skipTours(page, 3000)
  await scan('mbti')
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skipTours(page, 5000)
  await escape(page)
  await assertEnglish(page)
  await scan('home')

  const openHome = async (sel: string, label: string, wait = 1500) => {
    await page.locator(sel).first().click().catch(() => {})
    await skipTours(page, wait)
    await scan(label)
    await goHome(page)
  }
  await openHome('[data-tour="home-friends"]', 'leaderboard', 2000)
  await openHome('[data-tour="home-tree-info"]', 'tree-info')
  await openHome('[data-tour="home-mood"]', 'mood-checkin', 2500)

  await page.locator('[data-tour="home-settings"]').first().click().catch(() => {})
  await skipTours(page, 1200)
  await scan('settings')
  for (const [i, sub] of [[0, 'profile'], [1, 'notifications'], [2, 'privacy']] as const) {
    const b = page.locator('.settings-account-grid button').nth(i)
    await b.scrollIntoViewIfNeeded().catch(() => {})
    await b.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(800)
    await scan(`settings › ${sub}`)
    await page.locator('[data-testid="submodal-close"]').click({ timeout: 2000 }).catch(() => page.keyboard.press('Escape'))
    await page.waitForTimeout(400)
    if (!(await page.locator('.settings-account-grid').first().isVisible().catch(() => false))) {
      await page.locator('[data-tour="home-settings"]').first().click().catch(() => {})
      await page.waitForTimeout(600)
    }
  }
  await goHome(page)

  for (const [nav, label] of [['nav-shop', 'shop'], ['nav-profile', 'profile']] as const) {
    await page.locator(`[data-tour="${nav}"] a`).click().catch(() => {})
    await skipTours(page, 1500)
    await scan(label)
    await goHome(page)
  }

  // เควส: ทุกแท็บ (หน้ารายการ)
  await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
  await skipTours(page, 2000)
  const tabs = await page.locator('.quest-floating-menu button').count()
  for (let tab = 0; tab < tabs; tab++) {
    if (tab > 0) {
      await goHome(page)
      await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
      await skipTours(page, 1200)
    }
    await page.locator('.quest-floating-menu button').nth(tab).click().catch(() => {})
    await skipTours(page, 1500)
    const screeningSkip = page.getByRole('button', { name: /^(Skip for now|ขอข้ามไว้ก่อน)$/ })
    if (await screeningSkip.isVisible().catch(() => false)) {
      await scan(`quests-tab${tab} (screening popup)`)
      await screeningSkip.click().catch(() => {})
      await skipTours(page, 1200)
    }
    await scan(`quests-tab${tab}`)
  }
  await goHome(page)

  // เรื่องราว: ฟีด → แชท
  await page.locator('[data-tour="nav-story"] a').click().catch(() => {})
  await skipTours(page, 1500)
  await scan('story-feed')
  const grid = page.locator('.story-grid-btn', { hasText: /^(แชท|Chat)/ }).first()
  const onScreen = await grid.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth }).catch(() => false)
  if (!onScreen) await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click().catch(() => {})
  await grid.click().catch(() => {})
  await skipTours(page, 1200)
  await scan('chat-list')

  const total = Object.values(found).reduce((n, v) => n + v.length, 0)
  console.log(`[N1] total leftover Thai strings: ${total} across ${Object.keys(found).length} screens`)
  if (STRICT && total) throw new Error(`leftover Thai: ${total}`)
})
