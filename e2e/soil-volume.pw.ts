import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-9 Q2] เควสฟื้นฟูหน้าดิน (กล่อมนอน): ปุ่มลด/เพิ่มเสียงต้องเปลี่ยนความดังของเสียงที่เล่นอยู่จริง
    วัดในเบราว์เซอร์แบบเดียวกับ e2e volume-gain: ดัก GainNode ที่หน้าเควสสร้าง แล้วอ่าน gain.value จริง
    + สถานะ muted ของไฟล์เสียง (เสียงป่า) · โหมดทดลอง ไม่เรียก backend
    ตัวแปร: SV_OUT (ค่าเริ่ม ../launch-run-10) · [launch-run-10 D9-02] + ตั้งเสียงเอฟเฟกต์ 0 = เงียบสนิท (ฝน/ป่า) */

const OUT = process.env.SV_OUT ?? '../launch-run-10'

declare global {
  interface Window { __gains: GainNode[]; __media: HTMLMediaElement[] }
}

async function instrument(page: Page, sfxVolume: number | null) {
  await page.addInitScript((sfx) => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    if (sfx !== null) {
      const s = JSON.parse(localStorage.getItem('bloom:settings') || '{}'); s.sfxVolume = sfx; localStorage.setItem('bloom:settings', JSON.stringify(s))
    }
    window.__gains = []
    window.__media = []
    const Orig = window.AudioContext
    if (Orig) {
      const origGain = Orig.prototype.createGain
      Orig.prototype.createGain = function (this: AudioContext) { const n = origGain.call(this); window.__gains.push(n); return n }
      const origSrc = Orig.prototype.createMediaElementSource
      Orig.prototype.createMediaElementSource = function (this: AudioContext, el: HTMLMediaElement) { window.__media.push(el); return origSrc.call(this, el) }
    }
  }, sfxVolume)
}

async function skip(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const b = page.locator('.bloom-tour__skip')
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(250)
  }
}

async function openSoilQuest(page: Page, sfxAfterLogin: number | null) {
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 9000)
  if (sfxAfterLogin !== null) {
    // โหมดทดลองล้าง sessionStorage ตอนเริ่ม → ตั้งค่าเสียงเอฟเฟกต์หลังเข้าแล้วรีโหลด (แบบเดียวกับธีมใน e2e อื่น)
    await page.evaluate((sfx) => {
      for (const st of [localStorage, sessionStorage]) {
        const s = JSON.parse(st.getItem('bloom:settings') || '{}'); s.sfxVolume = sfx; st.setItem('bloom:settings', JSON.stringify(s))
      }
    }, sfxAfterLogin)
    await page.reload()
    await skip(page, 9000)
  }
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  const row = page.locator('.quest-gate-view__row').filter({ hasText: /ฟื้นฟูหน้าดิน|Soil Restoration/ })
  for (let tab = 0; tab < 3 && !(await row.isVisible().catch(() => false)); tab++) {
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
    await page.locator('[data-tour="nav-quests"] a').click({ timeout: 5000 }).catch(() => {})
    await page.locator('.quest-floating-menu button').nth(tab).click({ timeout: 5000 }).catch(() => {})
    await skip(page, 1500)
    const screening = page.getByRole('button', { name: /^(Skip for now|ขอข้ามไว้ก่อน)$/ })
    if (await screening.isVisible().catch(() => false)) { await screening.click({ timeout: 3000 }).catch(() => {}); await skip(page, 800) }
  }
  await row.first().click({ timeout: 10_000 })
  // หน้าต่างยืนยันก่อนเริ่มเควส (ถ้ามี)
  await skip(page, 1500)
  if (!(await page.locator('.soil-setup').isVisible().catch(() => false))) {
    const startBtn = page.getByRole('button', { name: /^(เริ่ม|เริ่มเลย|เริ่มภารกิจ|Start|Start quest)$/ })
    await startBtn.first().click({ timeout: 4000 }).catch(() => {})
    await skip(page, 1500)
  }
  await expect(page.locator('.soil-setup')).toBeVisible({ timeout: 15_000 })
}

const masterGain = (page: Page) => page.evaluate(() => {
  // master = GainNode ตัวที่ต่อเข้า destination — ตัวแรกที่หน้าเควสสร้างหลังกดเริ่ม (เสียงฝน: master สร้างก่อน swell)
  const g = window.__gains.find((n) => (n as GainNode & { __soil?: boolean }).__soil) ?? window.__gains[window.__soilIdx ?? 0]
  return g ? g.gain.value : null
})

declare global { interface Window { __soilIdx?: number } }

for (const sound of ['rain', 'forest'] as const) {
  test(`soil restoration volume buttons change the playing sound · ${sound}`, async ({ page }) => {
    test.setTimeout(3 * 60_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await page.setViewportSize({ width: 360, height: 740 })
    await instrument(page, null)
    await openSoilQuest(page, null)
    await page.locator('.soil-setup__chip').filter({ hasText: sound === 'rain' ? /เสียงฝนพรำ|rain/i : /เสียงป่า|forest/i }).first().click()
    await page.evaluate(() => { window.__soilIdx = window.__gains.length })
    await page.getByRole('button', { name: /^(เริ่มกล่อมนอน|Start sleep sounds|Start the sleep sounds)$/i }).first().click()
    await expect(page.locator('.soil-sleep')).toBeVisible({ timeout: 10_000 })
    await page.waitForTimeout(600)

    // HUD ซ่อนเองหลังไม่แตะจอ 4 วิ (ตั้งใจ) — ขยับเมาส์ให้ปุ่มกลับมาก่อนกดทุกครั้ง แบบเดียวกับผู้ใช้แตะจอ
    const tap = async (id: string) => {
      await page.mouse.move(180, 300); await page.mouse.move(182, 302)
      await page.waitForTimeout(150)
      const hit = await page.evaluate((tid) => {
        const el = document.querySelector<HTMLElement>(`[data-testid="${tid}"]`)
        if (!el) return 'missing'
        const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return top === el ? 'ok' : `${top?.tagName}.${(top as HTMLElement | null)?.className} hud-opacity=${getComputedStyle(el.closest('.soil-sleep__hud')!).opacity} rect=${Math.round(r.top)}`
      }, id)
      if (hit !== 'ok') console.log('[Q2-debug]', id, hit)
      await page.getByTestId(id).click({ timeout: 5000 })
    }
    const log: Record<string, unknown> = {}
    const read = async (label: string) => {
      await page.waitForTimeout(450) // ไล่ค่า 0.05 วิ → ~0.45 วิ ถึงค่าใหม่แน่นอน
      const v = await masterGain(page)
      const muted = await page.evaluate(() => window.__media.map((m) => m.muted))
      const level = await page.getByTestId('sleep-vol-level').innerText()
      log[label] = { gain: v, muted, level }
      return { v: v ?? -1, muted, level }
    }
    const start = await read('start')
    expect(start.v).toBeCloseTo(0.6, 2) // ค่าเริ่มต้น 0.6 × สไลเดอร์ค่าเริ่มต้น (80 → ×1) = เท่าเดิม
    expect(start.level).toBe('60%')

    // ปุ่มต้องกดได้ ≥44px และมี aria-label
    const box = await page.getByTestId('sleep-vol-down').boundingBox()
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
    expect(await page.getByTestId('sleep-vol-up').getAttribute('aria-label')).toBeTruthy()

    await tap('sleep-vol-up')
    const up = await read('up')
    expect(up.v).toBeCloseTo(0.7, 2)

    for (let i = 0; i < 7; i++) await tap('sleep-vol-down')
    const zero = await read('zero')
    expect(zero.v).toBe(0) // เงียบสนิท (gain 0 เป๊ะ)
    if (sound === 'forest') expect(zero.muted.every(Boolean)).toBe(true)
    expect(await page.getByTestId('sleep-vol-down').isDisabled()).toBe(true)
    await page.screenshot({ path: `${OUT}/qa-screenshots/q2-soil-volume-${sound}-zero-360.png` })

    await tap('sleep-vol-up')
    const back = await read('back-up')
    expect(back.v).toBeCloseTo(0.1, 2)
    if (sound === 'forest') expect(back.muted.some((m) => !m)).toBe(true)
    await page.screenshot({ path: `${OUT}/qa-screenshots/q2-soil-volume-${sound}-10pct-360.png` })

    writeFileSync(`${OUT}/q2-soil-volume-${sound}.json`, JSON.stringify(log, null, 2))
    console.log('[Q2]', sound, JSON.stringify(log))
  })
}

test('settings "sound effects" slider scales the soil sound (40 → ×0.5)', async ({ page }) => {
  test.setTimeout(3 * 60_000)
  await page.setViewportSize({ width: 360, height: 740 })
  await instrument(page, null)
  await openSoilQuest(page, 40)
  await page.locator('.soil-setup__chip').filter({ hasText: /เสียงฝนพรำ|rain/i }).first().click()
  await page.evaluate(() => { window.__soilIdx = window.__gains.length })
  await page.getByRole('button', { name: /^(เริ่มกล่อมนอน|Start sleep sounds|Start the sleep sounds)$/i }).first().click()
  await expect(page.locator('.soil-sleep')).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(800)
  const v = await masterGain(page)
  console.log('[Q2] sfx40 gain', v)
  writeFileSync(`${OUT}/q2-soil-volume-sfx40.json`, JSON.stringify({ gain: v }, null, 2))
  expect(v).toBeCloseTo(0.3, 2)
})

/* [launch-run-10 D9-02] ผู้ใช้ตัดสินแล้ว: ปุ่มเสียงเควสนี้ผูกกับ "เสียงเอฟเฟกต์" · ตั้ง 0 → เงียบจริงทั้งสองชนิดเสียง
   (gain 0 เป๊ะ และไฟล์เสียงป่า muted) ถึงจะกด + ในเควสก็ยังเงียบ เพราะตัวคูณจากตั้งค่า = 0 */
for (const sound of ['rain', 'forest'] as const) {
  test(`settings sound effects = 0 → soil sound is silent · ${sound}`, async ({ page }) => {
    test.setTimeout(3 * 60_000)
    mkdirSync(OUT, { recursive: true })
    await page.setViewportSize({ width: 360, height: 740 })
    await instrument(page, null)
    await openSoilQuest(page, 0)
    await page.locator('.soil-setup__chip').filter({ hasText: sound === 'rain' ? /เสียงฝนพรำ|rain/i : /เสียงป่า|forest/i }).first().click()
    await page.evaluate(() => { window.__soilIdx = window.__gains.length })
    await page.getByRole('button', { name: /^(เริ่มกล่อมนอน|Start sleep sounds|Start the sleep sounds)$/i }).first().click()
    await expect(page.locator('.soil-sleep')).toBeVisible({ timeout: 10_000 })
    await page.waitForTimeout(800)
    const start = await masterGain(page)
    await page.mouse.move(180, 300); await page.mouse.move(182, 302); await page.waitForTimeout(150)
    await page.getByTestId('sleep-vol-up').click({ timeout: 5000 })
    await page.waitForTimeout(450)
    const afterUp = await masterGain(page)
    const muted = await page.evaluate(() => window.__media.map((m) => m.muted))
    writeFileSync(`${OUT}/r10-d902-soil-sfx0-${sound}.json`, JSON.stringify({ start, afterUp, muted }, null, 2))
    console.log('[D9-02]', sound, JSON.stringify({ start, afterUp, muted }))
    expect(start).toBe(0)
    expect(afterUp).toBe(0)
    if (sound === 'forest') expect(muted.every(Boolean)).toBe(true)
  })
}
