import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-9 Q3] ปุ่ม "ดูโปรไฟล์" ตอนดูต้นไม้คนอื่น (โหมดทดลอง ไม่เรียก backend)
    - 320/360/390 × TH/EN × สว่าง/มืด: ปุ่มเห็นได้ สูง ≥44px ไม่มีอะไรทับ และไม่ไปทับปุ่ม/ป้ายอื่น (เก็บภาพทุกชุด)
    - เข้าต้นไม้ → ดูโปรไฟล์ → กลับ = กลับมาต้นไม้เดิม · ต้นไม้ตัวเองไม่มีปุ่ม
    - โปรไฟล์ส่วนตัว (ข้อมูลจำลอง p4 "วาสนา") = ข้อความสุภาพ ไม่เปิดโปรไฟล์ ไม่มีข้อมูล
    ตัวแปร: VPF_OUT (ค่าเริ่ม ../launch-run-9) · VPF_W (เช่น 360 = รันเฉพาะความกว้างนั้น) */

const OUT = process.env.VPF_OUT ?? '../launch-run-9'
const ONLY_W = process.env.VPF_W ? Number(process.env.VPF_W) : null

async function skip(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const b = page.locator('.bloom-tour__skip')
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(250)
  }
}

async function login(page: Page, lang: 'th' | 'en') {
  await page.addInitScript((l) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify(l))
    try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* ignore */ }
  }, lang)
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 9000)
}

async function setTheme(page: Page, dark: boolean) {
  await page.evaluate((d) => {
    for (const st of [localStorage, sessionStorage]) {
      const s = JSON.parse(st.getItem('bloom:settings') || '{}'); s.darkMode = d; st.setItem('bloom:settings', JSON.stringify(s))
    }
  }, dark)
  await page.reload()
  await skip(page, 8000)
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(dark ? 'dark' : 'light')
}

/** เปิดต้นไม้ของผู้เล่นจำลองจากกระดานจัดอันดับด้านซ้าย (กางกระดานก่อนถ้าพับอยู่) */
async function visitTree(page: Page, name: string) {
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  const row = page.locator('.dashboard__panel--left .leaderboard-row').filter({ hasText: name }).first()
  if (!(await row.isVisible().catch(() => false))) {
    await page.locator('.dashboard__panel--left button[aria-label]').first().click({ timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(500)
  }
  await row.click({ timeout: 10_000 })
  await skip(page, 2500)
  await expect(page.locator('.dashboard__viewing-name-pill')).toContainText(name, { timeout: 10_000 })
}

/** ปุ่มต้องไม่ถูกอะไรทับ (จุดสุ่ม 9 จุดในปุ่มต้องโดนตัวปุ่ม) และต้องไม่ไปทับปุ่ม/ลิงก์/ป้ายชื่ออื่นที่มองเห็น */
async function layoutIssues(page: Page) {
  return page.evaluate(() => {
    const btn = document.querySelector<HTMLElement>('[data-testid="view-profile-btn"]')
    if (!btn) return { rect: null, issues: ['missing'] }
    const r = btn.getBoundingClientRect()
    const issues: string[] = []
    if (r.height < 44) issues.push(`height ${r.height}`)
    if (r.left < 0 || r.right > innerWidth || r.top < 0) issues.push('off-screen')
    for (const fx of [0.15, 0.5, 0.85]) for (const fy of [0.2, 0.5, 0.8]) {
      const el = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)
      if (!el || !(el === btn || btn.contains(el))) issues.push(`covered@${fx},${fy} by ${el?.tagName}.${(el as HTMLElement | null)?.className}`)
    }
    const others = document.querySelectorAll<HTMLElement>('button, a, [role="button"], .dashboard__viewing-name-pill, .leaderboard-row')
    for (const o of others) {
      if (o === btn || btn.contains(o) || o.contains(btn)) continue
      const cs = getComputedStyle(o)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue
      const q = o.getBoundingClientRect()
      if (q.width < 2 || q.height < 2) continue
      const ix = Math.min(r.right, q.right) - Math.max(r.left, q.left)
      const iy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
      if (ix > 1 && iy > 1) issues.push(`overlaps ${o.tagName}.${o.className} "${(o.getAttribute('aria-label') || o.textContent || '').trim().slice(0, 20)}"`)
    }
    for (const t of document.querySelectorAll<HTMLElement>('.progress-feed')) {
      const q = t.getBoundingClientRect()
      const ix = Math.min(r.right, q.right) - Math.max(r.left, q.left)
      const iy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
      if (q.height > 0 && ix > 1 && iy > 1) issues.push('overlaps progress-feed')
    }
    return { rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }, issues }
  })
}

for (const w of [320, 360, 390]) {
  if (ONLY_W !== null && ONLY_W !== w) continue
  for (const lang of ['th', 'en'] as const) {
    test(`view-profile button layout ${w}px ${lang} light+dark`, async ({ page }) => {
      test.setTimeout(4 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      await page.setViewportSize({ width: w, height: 740 })
      await login(page, lang)
      const results: Record<string, unknown> = {}
      for (const theme of ['light', 'dark'] as const) {
        await setTheme(page, theme === 'dark')
        await visitTree(page, 'ธนาวัฒน์')
        const btn = page.getByTestId('view-profile-btn')
        await expect(btn).toBeVisible()
        await expect(btn).toHaveText(lang === 'th' ? 'ดูโปรไฟล์' : 'View profile')
        await expect(btn.locator('img')).toHaveCount(1)
        const res = await layoutIssues(page)
        results[theme] = res
        await page.screenshot({ path: `${OUT}/qa-screenshots/q3-view-profile-${w}-${lang}-${theme}.png` })
        console.log('[Q3]', w, lang, theme, JSON.stringify(res))
        expect(res.issues, `${w} ${lang} ${theme}`).toEqual([])
        await page.locator('[data-tour="friend-back"]').click({ timeout: 5000 })
      }
      writeFileSync(`${OUT}/q3-view-profile-layout-${w}-${lang}.json`, JSON.stringify(results, null, 2))
    })
  }
}

test('visit tree → view profile → back returns to that tree · own tree has no button', async ({ page }) => {
  test.setTimeout(4 * 60_000)
  mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
  await page.setViewportSize({ width: 360, height: 740 })
  await login(page, 'th')
  // ต้นไม้ตัวเอง: ไม่มีปุ่ม
  await expect(page.locator('.dashboard__tree-capture-target')).toBeVisible()
  await expect(page.getByTestId('view-profile-btn')).toHaveCount(0)

  await visitTree(page, 'พงศ์พล')
  const pre = await layoutIssues(page)
  console.log('[Q3] flow layout', JSON.stringify(pre))
  await page.screenshot({ path: `${OUT}/qa-screenshots/q3-view-profile-flow-before-360.png` })
  await page.getByTestId('view-profile-btn').click({ timeout: 5000 })
  const profile = page.locator('.story-subpage')
  await expect(profile).toBeVisible({ timeout: 10_000 })
  await expect(profile).toContainText('พงศ์พล')
  await skip(page, 1500)
  await page.screenshot({ path: `${OUT}/qa-screenshots/q3-view-profile-opened-360.png` })

  await profile.locator('.story-subpage__back').click({ timeout: 5000 })
  await expect(page.locator('.story-overlay')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator('.dashboard__viewing-name-pill')).toContainText('พงศ์พล')
  await expect(page.getByTestId('view-profile-btn')).toBeVisible()
  await page.screenshot({ path: `${OUT}/qa-screenshots/q3-view-profile-back-360.png` })

  // กลับบ้าน = ต้นไม้ตัวเอง ไม่มีปุ่มอีก
  await page.locator('[data-tour="friend-back"]').click({ timeout: 5000 })
  await expect(page.getByTestId('view-profile-btn')).toHaveCount(0)
})

for (const lang of ['th', 'en'] as const) {
  test(`private profile → polite message, no profile data · ${lang}`, async ({ page }) => {
    test.setTimeout(3 * 60_000)
    await page.setViewportSize({ width: 360, height: 740 })
    await login(page, lang)
    await visitTree(page, 'วาสนา')
    await page.getByTestId('view-profile-btn').click({ timeout: 5000 })
    const dlg = page.getByTestId('profile-denied')
    await expect(dlg).toBeVisible({ timeout: 10_000 })
    await expect(dlg).toContainText(lang === 'th' ? 'โปรไฟล์นี้ไม่เปิดให้ดู' : "This profile isn't open for viewing")
    await expect(page.locator('.story-subpage')).toHaveCount(0)
    await expect(page.getByTestId('other-profile-bio')).toHaveCount(0)
    await page.screenshot({ path: `${OUT}/qa-screenshots/q3-view-profile-private-360-${lang}.png` })
    await dlg.getByRole('button').click()
    await expect(dlg).toHaveCount(0)
    // ยังอยู่หน้าต้นไม้เดิม ไม่พัง
    await expect(page.locator('.dashboard__viewing-name-pill')).toContainText('วาสนา')
  })
}
