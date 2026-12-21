import { expect, test, type Page } from '@playwright/test'

/*  [launch-run-4 H7] เลื่อนเสียงเพลง/เสียงเอฟเฟกต์เป็น 0 → เงียบจริงทันที และยังเงียบหลังโหลดหน้าใหม่
    วัดจากในเบราว์เซอร์: media element ที่ "ดังอยู่" (เล่นอยู่ ไม่ muted volume > 0) และจำนวน oscillator
    ของ Web Audio ที่ถูกสร้าง (เสียงคลิก/ป๊อป/ชิม สังเคราะห์) — โหมดทดลอง ไม่เรียก backend */

// [launch-run-6] VOLUME_OUT เลือกโฟลเดอร์ภาพได้ ไม่ทับหลักฐานรอบก่อน (ค่าเริ่มต้นคงเดิม)
const SHOTS = `${process.env.VOLUME_OUT ?? '../launch-run-4'}/qa-screenshots`

declare global {
  interface Window { __media: Set<HTMLMediaElement>; __osc: number; __audiblePlays: number }
}

async function instrument(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    window.__media = new Set()
    window.__osc = 0
    window.__audiblePlays = 0
    const origPlay = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      window.__media.add(this)
      if (!this.muted && this.volume > 0) window.__audiblePlays++
      return origPlay.call(this)
    }
    const Orig = window.AudioContext
    if (Orig) {
      const origOsc = Orig.prototype.createOscillator
      Orig.prototype.createOscillator = function (this: AudioContext) {
        window.__osc++
        return origOsc.call(this)
      }
    }
  })
}

/** media ที่ยังส่งเสียงได้จริงตอนนี้ (รวม <video> พื้นหลัง และ new Audio() ที่ไม่ได้อยู่ใน DOM) */
const audibleNow = (page: Page) =>
  page.evaluate(() => {
    const all = new Set<HTMLMediaElement>([...window.__media, ...document.querySelectorAll('audio, video')] as HTMLMediaElement[])
    return [...all].filter((m) => !m.paused && !m.muted && m.volume > 0).map((m) => m.currentSrc || m.src || m.tagName)
  })

async function skipTour(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip').or(page.getByRole('alertdialog').getByRole('button', { name: /^(ข้าม|Skip)$/ })).first()
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function clickAround(page: Page) {
  // ปุ่มทั่วไปหลายจุด — แต่ละครั้งมีเสียงคลิกกลางของทั้งระบบ (AudioProvider) ถ้าเสียงไม่เป็น 0
  for (const sel of ['[data-tour="home-notif"]', '[data-tour="home-settings"]']) {
    await page.locator(sel).first().click({ timeout: 3000 }).catch(() => {})
    await skipTour(page, 600) // แผงแจ้งเตือนเปิดครั้งแรกมีทัวร์สั้น
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
  }
}

test('volume 0 silences music and sound effects immediately and after reload (H7)', async ({ page }) => {
  test.setTimeout(180_000)
  await instrument(page)
  await page.goto('/login')
  await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
  await skipTour(page, 4000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 })
  await skipTour(page, 5000)

  // ค่าเริ่มต้น (เพลง 60 / เอฟเฟกต์ 80): คลิกแล้วต้องมีเสียงคลิก — ยืนยันว่าเครื่องมือวัดได้จริง
  await clickAround(page)
  const oscBaseline = await page.evaluate(() => window.__osc + window.__audiblePlays)
  expect(oscBaseline, 'baseline: clicks make sound at default volume').toBeGreaterThan(0)

  await page.locator('[data-tour="home-settings"]').first().click()
  const music = page.getByTestId('volume-music')
  const sfx = page.getByTestId('volume-sfx')
  await music.fill('0')
  await sfx.fill('0')
  await expect(music).toHaveValue('0')
  await expect(sfx).toHaveValue('0')
  // ทันที — ไม่ต้องรอหน้าโหลดใหม่หรือเสียงถัดไป
  await page.waitForTimeout(200)
  expect(await audibleNow(page), 'audible media right after setting 0').toEqual([])
  await page.screenshot({ path: `${SHOTS}/h7-volume-zero-settings.png` })
  await page.keyboard.press('Escape')

  await page.evaluate(() => { window.__osc = 0; window.__audiblePlays = 0 })
  await clickAround(page)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__osc), 'synth oscillators after clicks at 0').toBe(0)
  expect(await page.evaluate(() => window.__audiblePlays), 'audible play() calls at 0').toBe(0)
  expect(await audibleNow(page)).toEqual([])

  // บันทึกค่าไว้ → โหลดใหม่ยังเป็น 0 และยังเงียบ
  await page.reload()
  await skipTour(page, 3000)
  await page.evaluate(() => { window.__osc = 0; window.__audiblePlays = 0 })
  await clickAround(page)
  await page.mouse.click(5, 300) // คลิกแรกของหน้า = จังหวะที่เบราว์เซอร์ปลดล็อก autoplay
  await page.waitForTimeout(800)
  await page.keyboard.press('Escape')
  await page.locator('.tree-mbti-click-catcher').click({ timeout: 1000 }).catch(() => {})
  expect(await page.evaluate(() => window.__osc), 'synth oscillators after reload').toBe(0)
  expect(await page.evaluate(() => window.__audiblePlays), 'audible play() after reload').toBe(0)
  expect(await audibleNow(page)).toEqual([])
  await page.locator('[data-tour="home-settings"]').first().click()
  await expect(page.getByTestId('volume-music')).toHaveValue('0')
  await expect(page.getByTestId('volume-sfx')).toHaveValue('0')

  // เลื่อนเอฟเฟกต์กลับขึ้น → เสียงคลิกกลับมา
  await page.getByTestId('volume-sfx').fill('50')
  await page.keyboard.press('Escape')
  await page.evaluate(() => { window.__osc = 0; window.__audiblePlays = 0 })
  await clickAround(page)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__osc + window.__audiblePlays), 'clicks make sound again at 50').toBeGreaterThan(0)
})
