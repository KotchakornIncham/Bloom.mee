import { expect, test, type Page } from '@playwright/test'

/*  [launch-run-5 J3 D4-07=A] เสียงเอฟเฟกต์ทั้งไฟล์และเสียงสังเคราะห์ ตามสไลเดอร์ "เสียงเอฟเฟกต์"
    ที่ 0 = ไม่มีเสียงเลย · ที่ 50 และ 100 = มีเสียง และ 100 ดังกว่า 50 (สัดส่วน 2 เท่า)
    วัดในเบราว์เซอร์: gain สูงสุดของ GainNode ที่เสียงสังเคราะห์ตั้ง + volume ของ media ที่สั่ง play() — โหมดทดลอง ไม่เรียก backend */

declare global {
  interface Window { __peakGain: number; __peakMedia: number; __osc: number }
}

async function instrument(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    window.__peakGain = 0
    window.__peakMedia = 0
    window.__osc = 0
    const origPlay = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      // เพลงพื้นหลัง (loop) ไม่นับ — วัดเฉพาะเสียงเอฟเฟกต์
      if (!this.loop && !this.muted) window.__peakMedia = Math.max(window.__peakMedia, this.volume)
      return origPlay.call(this)
    }
    const Orig = window.AudioContext
    if (!Orig) return
    const origOsc = Orig.prototype.createOscillator
    Orig.prototype.createOscillator = function (this: AudioContext) { window.__osc++; return origOsc.call(this) }
    const origGain = Orig.prototype.createGain
    Orig.prototype.createGain = function (this: AudioContext) {
      const node = origGain.call(this)
      const set = node.gain.setValueAtTime.bind(node.gain)
      node.gain.setValueAtTime = (v: number, t: number) => { window.__peakGain = Math.max(window.__peakGain, v); return set(v, t) }
      return node
    }
  })
}

async function skipTour(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip').or(page.getByRole('alertdialog').getByRole('button', { name: /^(ข้าม|Skip)$/ })).first()
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function setSfx(page: Page, value: string) {
  await page.locator('[data-tour="home-settings"]').first().click()
  const sfx = page.getByTestId('volume-sfx')
  await sfx.fill(value)
  await expect(sfx).toHaveValue(value)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
}

/** เล่นเสียงชุดเดียวกันทุกระดับ: เสียงสังเคราะห์ (uiSounds) ผ่าน dynamic import + คลิกปุ่มจริง (เสียงคลิกกลาง) */
async function makeSounds(page: Page) {
  await page.evaluate(() => { window.__peakGain = 0; window.__peakMedia = 0; window.__osc = 0 })
  await page.evaluate(async () => {
    const ui = await import('/src/utils/uiSounds.ts')
    ui.uiSounds.click(); ui.uiSounds.pop(); ui.uiSounds.cancel()
  })
  // ปุ่มจริงที่ไม่เปิดแผงใดๆ (แท็บกระดานจัดอันดับ) → เสียงคลิกกลางของทั้งระบบ
  await page.getByRole('button', { name: /^(ความรู้|Knowledge)$/ }).first().click({ timeout: 3000 }).catch(() => {})
  await page.getByRole('button', { name: /^(ระดับรวม|Overall|Total)/ }).first().click({ timeout: 3000 }).catch(() => {})
  await page.waitForTimeout(500)
  return page.evaluate(() => ({ gain: window.__peakGain, media: window.__peakMedia, osc: window.__osc }))
}

test('sound effects follow the SFX slider: 0 silent, 50 and 100 audible, 100 = 2 × 50 (D4-07)', async ({ page }) => {
  test.setTimeout(150_000)
  await instrument(page)
  await page.goto('/login')
  await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
  await skipTour(page, 4000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 })
  await skipTour(page, 5000)

  await setSfx(page, '0')
  const at0 = await makeSounds(page)
  expect(at0, 'at 0 nothing is synthesised or played').toEqual({ gain: 0, media: 0, osc: 0 })

  await setSfx(page, '50')
  const at50 = await makeSounds(page)
  await setSfx(page, '100')
  const at100 = await makeSounds(page)
  await setSfx(page, '80')
  const at80 = await makeSounds(page)
  console.log('[D4-07] peaks', JSON.stringify({ at0, at50, at80, at100 }))

  expect(at50.osc, 'at 50 synth sounds play').toBeGreaterThan(0)
  expect(at100.osc).toBeGreaterThan(0)
  // เสียงสังเคราะห์ uiSounds: ค่าเดิม pop 0.12 = สูงสุด → 80 (ค่าเริ่มต้น) ต้องได้ 0.12 เท่าเดิม
  expect(at80.gain).toBeCloseTo(0.12, 4)
  expect(at50.gain).toBeCloseTo(0.12 * 50 / 80, 4)
  expect(at100.gain).toBeCloseTo(0.12 * 100 / 80, 4)
  expect(at100.gain / at50.gain).toBeCloseTo(2, 3)
})
