import { test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-9 P] สแกน "ปุ่มตาย" ที่จอ 360px โหมดทดลอง: เปิดหน้าหลักทีละหน้า กดทุกปุ่มที่มองเห็น
    แล้วดูว่ามีผลที่สังเกตได้ไหม (DOM เปลี่ยนเกินระดับแอนิเมชันพื้นหลัง / URL เปลี่ยน / โฟกัสย้าย / ดาวน์โหลด / แท็บใหม่)
    และ console error ระหว่างกด · กดแล้วหน้าหลุด = เปิดหน้านั้นใหม่ก่อนกดปุ่มถัดไป
    ข้ามปุ่มที่ทำให้ออกจากระบบ/ลบข้อมูล/ออกจากโหมดทดลอง (ไม่ใช่ปุ่มตาย แค่ทำให้สแกนต่อไม่ได้)
    ตัวแปร: DB_OUT (ค่าเริ่ม ../launch-run-9) · DB_PAGE (home|settings|shop|profile|story|quests0|quests1|quests2|leaderboard) */

const OUT = process.env.DB_OUT ?? '../launch-run-9'
const ONLY = process.env.DB_PAGE ?? null
const SKIP_RE = /ออกจากระบบ|Log ?out|Sign out|ลบบัญชี|Delete account|ล้างข้อมูล|Clear data|Exit to log in|ออกไปเข้าสู่ระบบ|รีเซ็ต|Reset/i

async function skip(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const b = page.locator('.bloom-tour__skip')
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 2000 }).catch(() => {})
    await page.waitForTimeout(200)
  }
}
async function escapeAll(page: Page) { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(100) } }
async function goHome(page: Page) {
  await escapeAll(page)
  await page.locator('[data-tour="nav-home"] a').click({ timeout: 4000 }).catch(() => {})
  await page.waitForTimeout(300)
}

type Opener = { open: (p: Page) => Promise<void>; marker: string; scope: string }
const PAGES: Record<string, Opener> = {
  home: { open: async (p) => { await goHome(p) }, marker: '.dashboard__tree-capture-target', scope: 'body' },
  settings: { open: async (p) => { await goHome(p); await p.locator('[data-tour="home-settings"]').first().click({ timeout: 4000 }) }, marker: '.settings-modal, [role="dialog"]', scope: '.settings-modal, [role="dialog"]' },
  shop: { open: async (p) => { await goHome(p); await p.locator('[data-tour="nav-shop"] a').click({ timeout: 4000 }) }, marker: '.shop-page', scope: '.shop-page' },
  profile: { open: async (p) => { await goHome(p); await p.locator('[data-tour="nav-profile"] a').click({ timeout: 4000 }) }, marker: '.profile-page', scope: '.profile-page' },
  story: { open: async (p) => { await goHome(p); await p.locator('[data-tour="nav-story"] a').click({ timeout: 4000 }) }, marker: '.story-overlay', scope: '.story-overlay' },
  leaderboard: { open: async (p) => { await goHome(p); await p.locator('.dashboard__panel--left button[aria-label]').first().click({ timeout: 4000 }) }, marker: '.dashboard__panel--left .leaderboard-row', scope: '.dashboard__panel--left' },
}
for (const tab of [0, 1, 2]) {
  PAGES[`quests${tab}`] = {
    open: async (p) => {
      await goHome(p)
      await p.locator('[data-tour="nav-quests"] a').click({ timeout: 4000 }).catch(() => {})
      await p.locator('.quest-floating-menu button').nth(tab).click({ timeout: 4000 })
      await skip(p, 800)
    },
    marker: '.quest-section-root',
    scope: '.quest-section-root',
  }
}

async function installProbe(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __mut: number; __mo?: MutationObserver }
    w.__mo?.disconnect()
    w.__mut = 0
    // แอนิเมชันพื้นหลังที่เปลี่ยน DOM ตลอดเวลา (ข่าวเพื่อน, หิ่งห้อย, วิดีโอ) ไม่นับ
    const AMBIENT = '.progress-feed, .fireflies, video, canvas, .bloom-tour, [aria-live="polite"]'
    w.__mo = new MutationObserver((list) => {
      for (const m of list) {
        const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement) as Element | null
        if (el && el.closest(AMBIENT)) continue
        if (m.type === 'attributes' && m.attributeName === 'style' && el && getComputedStyle(el).animationName !== 'none') continue
        w.__mut += 1
      }
    })
    w.__mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
  })
}
const mutations = (page: Page) => page.evaluate(() => (window as unknown as { __mut: number }).__mut)

async function listButtons(page: Page, scope: string) {
  return page.evaluate(({ scope, skipSrc }) => {
    const skipRe = new RegExp(skipSrc, 'i')
    const roots = Array.from(document.querySelectorAll(scope))
    const seen = new Set<Element>()
    const out: { key: string; nth: number; label: string }[] = []
    const counts: Record<string, number> = {}
    for (const root of roots) {
      for (const b of root.querySelectorAll<HTMLElement>('button, [role="button"], a[href]')) {
        if (seen.has(b)) continue
        seen.add(b)
        const r = b.getBoundingClientRect()
        const cs = getComputedStyle(b)
        if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue
        if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || Number(cs.opacity) < 0.05) continue
        if (b.closest('.progress-feed')) continue // ข่าวเพื่อนที่เด้งชั่วคราว หายเองตามเวลา
        if ((b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true') continue
        const label = (b.getAttribute('aria-label') || b.textContent || b.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 40)
        if (skipRe.test(label)) continue
        const key = label || `${b.tagName}.${String(b.className).split(' ')[0]}`
        counts[key] = (counts[key] ?? 0) + 1
        out.push({ key, nth: counts[key] - 1, label })
      }
    }
    return out
  }, { scope, skipSrc: SKIP_RE.source })
}

for (const [name, opener] of Object.entries(PAGES)) {
  if (ONLY && ONLY !== name) continue
  test(`dead buttons 360 · ${name}`, async ({ page, context }) => {
    test.setTimeout(8 * 60_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await page.setViewportSize({ width: 360, height: 740 })
    await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))
    const consoleErrors: string[] = []
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)) })
    page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message.slice(0, 200)}`))
    page.on('dialog', (d) => { void d.dismiss() })
    await page.goto('/login')
    await page.getByTestId('demo-start').click()
    await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
    await skip(page, 9000)

    const ensureOpen = async () => {
      await skip(page, 600)
      if (await page.locator(opener.marker).first().isVisible().catch(() => false)) return true
      for (let k = 0; k < 2; k++) {
        await opener.open(page).catch(() => {})
        await skip(page, 1500)
        if (await page.locator(opener.marker).first().isVisible().catch(() => false)) return true
      }
      return page.locator(opener.marker).first().isVisible().catch(() => false)
    }
    if (!(await ensureOpen())) throw new Error(`cannot open ${name}`)
    await page.screenshot({ path: `${OUT}/qa-screenshots/p-deadbtn-${name}-360.png` })
    const buttons = (await listButtons(page, opener.scope)).slice(0, 70)
    const results: { label: string; effect: boolean; why: string; errors: string[] }[] = []
    const started = Date.now()
    for (const b of buttons) {
      if (Date.now() - started > 6.5 * 60_000) { results.push({ label: '(time budget reached)', effect: true, why: 'stopped', errors: [] }); break }
      if (!(await ensureOpen())) break
      // ทัวร์ของหน้า/แผงที่เพิ่งเปิดอาจโผล่มาบัง → ข้ามก่อน (ไม่ใช่ปุ่มตาย)
      for (let k = 0; k < 4 && (await page.locator('.bloom-tour__skip').isVisible().catch(() => false)); k++) {
        await page.locator('.bloom-tour__skip').click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(300)
      }
      // หาใหม่ตามลำดับเดิม (ชื่อ+ลำดับที่ซ้ำ) — DOM เปลี่ยนหลังกดได้
      const handle = await page.evaluateHandle(({ scope, key, nth }) => {
        let i = 0
        for (const root of document.querySelectorAll(scope)) for (const el of root.querySelectorAll<HTMLElement>('button, [role="button"], a[href]')) {
          const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 40)
          const k = label || `${el.tagName}.${String(el.className).split(' ')[0]}`
          if (k === key) { if (i === nth) return el; i++ }
        }
        return null
      }, { scope: opener.scope, key: b.key, nth: b.nth })
      const el = handle.asElement()
      if (!el) { results.push({ label: b.key, effect: true, why: 'gone-before-click', errors: [] }); continue }
      // ระดับแอนิเมชันพื้นหลังของหน้านี้ใน 700ms
      await installProbe(page)
      await page.waitForTimeout(700)
      const ambient = await mutations(page)
      await installProbe(page)
      const url0 = page.url()
      const focus0 = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? '')
      const errs0 = consoleErrors.length
      const popup = context.waitForEvent('page', { timeout: 900 }).then(() => true).catch(() => false)
      const dl = page.waitForEvent('download', { timeout: 900 }).then(() => true).catch(() => false)
      let clicked: true | string = await el.click({ timeout: 2500 }).then(() => true as const).catch((e: Error) => e.message.split('\n')[0].slice(0, 80))
      if (clicked !== true) {
        // กดไม่โดน (มีอะไรค้างบัง จากปุ่มก่อนหน้า/ทัวร์) → โหลดหน้าใหม่ เปิดหน้าเดิม แล้วลองอีกครั้งก่อนตัดสิน
        await page.reload(); await skip(page, 6000)
        await ensureOpen()
        const h2 = await page.evaluateHandle(({ scope, key, nth }) => {
          let i = 0
          for (const root of document.querySelectorAll(scope)) for (const el of root.querySelectorAll<HTMLElement>('button, [role="button"], a[href]')) {
            const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 40)
            const k = label || `${el.tagName}.${String(el.className).split(' ')[0]}`
            if (k === key) { if (i === nth) return el; i++ }
          }
          return null
        }, { scope: opener.scope, key: b.key, nth: b.nth })
        const el2 = h2.asElement()
        if (el2) {
          await installProbe(page)
          clicked = await el2.click({ timeout: 2500 }).then(() => true as const).catch((e: Error) => `retry: ${e.message.split('\n')[0].slice(0, 70)}`)
        }
      }
      await page.waitForTimeout(700)
      const m = await mutations(page)
      const url1 = page.url()
      const focus1 = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? '')
      const [newPage, download] = await Promise.all([popup, dl])
      const why = clicked !== true ? `click-failed: ${clicked}`
        : url1 !== url0 ? 'url' : newPage ? 'popup' : download ? 'download' : m > ambient * 1.5 + 2 ? `dom ${m} vs ambient ${ambient}` : focus1 !== focus0 ? 'focus' : 'none'
      results.push({ label: b.key, effect: why !== 'none' && !why.startsWith('click-failed'), why, errors: consoleErrors.slice(errs0) })
      if (why === 'none' || why.startsWith('click-failed')) await page.screenshot({ path: `${OUT}/qa-screenshots/p-deadbtn-${name}-${results.length}.png` }).catch(() => {})
      writeFileSync(`${OUT}/p-deadbtn-${name}.partial.json`, JSON.stringify(results, null, 2))
      // กดแล้วเปิดหน้าซ้อน (โมดัล/เมนู) → ปิดก่อนกดปุ่มถัดไป ถ้าหน้าหลักหลุดจะเปิดใหม่ใน ensureOpen
      if (name !== 'home') { await page.keyboard.press('Escape'); await page.waitForTimeout(200) } else { await goHome(page) }
    }
    const dead = results.filter((r) => !r.effect)
    const errored = results.filter((r) => r.errors.length)
    writeFileSync(`${OUT}/p-deadbtn-${name}.json`, JSON.stringify({ total: results.length, dead, errored, results }, null, 2))
    console.log(`[P] ${name}: pressed ${results.length}, no-effect ${dead.length}, console-errors ${errored.length}`)
    for (const d of dead) console.log(`   dead: ${d.label} (${d.why})`)
    for (const e of errored) console.log(`   error: ${e.label} → ${e.errors[0]}`)
  })
}
