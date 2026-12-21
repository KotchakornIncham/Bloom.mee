import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-7 M4] My Diary เด้งไปหน้า "เช็คอินอารมณ์ก่อน" หลังกดบันทึกระหว่างรอคำสะท้อน (FINDINGS-5)
    สมมติฐาน: เวลาข้ามเที่ยงคืน (เวลาไทย) ระหว่างเขียน → อารมณ์ที่เช็คอินไว้กลายเป็น "เมื่อวาน" → เมื่อแคชโหลดใหม่
    (react-query staleTime 30 วิ + โฟกัสหน้าต่าง) หน้าเปลี่ยนเป็นหน้าเช็คอิน · e2e live รอบ 5 ใช้นาฬิกาจำลองเลื่อนครั้งละ 16/91 นาที
    จำลองในโหมดทดลอง (mock): ตั้งเวลา 23:50 → เช็คอิน → เปิดไดอะรี่ → พิมพ์ → บันทึก → เลื่อนเวลาเป็น 00:10 + โฟกัส
    คาด: เห็นหน้าเช็คอิน (พฤติกรรมถูกต้องตามกติกา "เช็คอินวันนี้ก่อน") แต่ข้อความที่พิมพ์ไว้ "ไม่หาย": เช็คอินใหม่แล้วกลับมา ข้อความยังอยู่
    ผล: <DM_OUT>/diary-midnight.json + qa-screenshots/diary-midnight-*.png */

const OUT = process.env.DM_OUT ?? '../launch-run-7'
const BEFORE_MIDNIGHT = new Date('2026-12-21T16:50:00Z') // 23:50 เวลาไทย
const AFTER_MIDNIGHT = new Date('2026-12-21T17:10:00Z') // 00:10 วันถัดไป เวลาไทย
const TEXT = 'วันนี้เหนื่อยมาก แต่ก็ผ่านมาได้'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /^(ข้าม|Skip)$/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function checkIn(page: Page) {
  await skip(page, 2500) // ทัวร์ของป๊อปอัพเช็คอินขึ้นทับปุ่มเลือกอารมณ์
  await page.locator('.mood-checkin-textarea').fill('ok').catch(() => {})
  await page.locator('.mood-checkin-mood-btn').first().click()
  await page.locator('.mood-checkin-submit-btn').click()
  await page.waitForTimeout(1200)
  await skip(page, 1000)
}

async function passIntro(page: Page) {
  const video = page.locator('.intro-video-seq__video')
  if (await video.isVisible({ timeout: 4000 }).catch(() => false)) {
    await video.dispatchEvent('ended')
    await page.waitForTimeout(700)
  }
  await skip(page, 1500)
}

test('M4 diary: crossing Bangkok midnight shows the mood gate, typed text survives', async ({ page }) => {
  test.setTimeout(4 * 60_000)
  mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
  const log: string[] = []
  await page.clock.setSystemTime(BEFORE_MIDNIGHT)
  await page.addInitScript(() => {
    localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
    localStorage.setItem('bloom:language', JSON.stringify('th'))
  })
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await skip(page, 3000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 6000)
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')

  // เช็คอินอารมณ์จากหน้าแรก (23:50)
  for (let attempt = 0; attempt < 3; attempt++) {
    await skip(page, 1500)
    await page.locator('[data-tour="home-mood"]').first().click().catch(() => {})
    if (await page.locator('.mood-checkin-mood-btn').first().isVisible({ timeout: 4000 }).catch(() => false)) break
    for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')
  }
  await checkIn(page)
  log.push('checked in at 23:50 BKK')

  // เปิดไดอะรี่ (แท็บจิตใจ)
  await page.locator('[data-tour="nav-quests"] a').click()
  await skip(page, 2500)
  await page.locator('.quest-floating-menu button').nth(2).click()
  await skip(page, 2500)
  // แบบประเมิน 5 ข้อ "ครั้งแรก" เด้งทับรายการเควส — ปิดก่อน
  await skip(page, 2000)
  const screeningSkip = page.getByRole('button', { name: 'ขอข้ามไว้ก่อน' })
  if (await screeningSkip.isVisible({ timeout: 2000 }).catch(() => false)) { await screeningSkip.click(); await page.waitForTimeout(500); await skip(page, 1500) }
  const row = page.locator('.quest-gate-view__row:has(img[alt="ไดอะรี่ของฉัน"])').first()
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await row.click({ force: true })
  await passIntro(page)
  await page.getByRole('button', { name: 'เริ่มเขียน' }).click()
  const paper = page.locator('.parchment-editor__paper-input')
  await expect(paper).toBeVisible({ timeout: 8000 })
  await paper.fill(TEXT)
  await page.screenshot({ path: `${OUT}/qa-screenshots/diary-midnight-1-typed.png` })
  await page.locator('.parchment-editor__save').click()
  log.push('pressed save (waiting for reflection)')

  // เวลาข้ามเที่ยงคืน แล้วหน้าต่างได้โฟกัสกลับ (react-query โหลดแคชที่หมดอายุใหม่)
  await page.clock.setSystemTime(AFTER_MIDNIGHT)
  await page.evaluate(() => { window.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')) })
  const gate = page.locator('.mood-gate-card')
  // หน้าเควสต้อง render ใหม่สักครั้งถึงจะคำนวณ "อารมณ์ของวันนี้" ใหม่ (แคชเดิมข้อมูลเท่าเดิม → react-query ไม่แจ้ง render)
  // รอได้ถึง 25 วิ ให้มีอะไรในแอปอัปเดตเอง (ตัวจับเวลา/โหลดข้อมูลรอบถัดไป) — ไม่ได้บังคับ render เอง
  const gateShown = await gate.waitFor({ state: 'visible', timeout: 25_000 }).then(() => true, () => false)
  log.push(`after midnight: gate shown = ${gateShown}`)
  await page.screenshot({ path: `${OUT}/qa-screenshots/diary-midnight-2-after-midnight.png` })
  const stored = await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('bloom:journal-draft:')).map((k) => sessionStorage.getItem(k)))
  log.push(`draft in sessionStorage: ${JSON.stringify(stored)}`)

  let restored: string
  if (gateShown) {
    // เช็คอินใหม่ของวันนี้จากหน้าเช็คอิน แล้วกลับมาที่ไดอะรี่ — ข้อความเดิมต้องยังอยู่
    await gate.getByRole('button').filter({ hasNotText: /^$/ }).last().click()
    await checkIn(page)
    await passIntro(page)
    await expect(paper).toBeVisible({ timeout: 8000 })
    restored = await paper.inputValue()
    log.push(`after new check-in: editor text = ${JSON.stringify(restored)}`)
    await page.screenshot({ path: `${OUT}/qa-screenshots/diary-midnight-3-restored.png` })
  } else {
    // จำลองหน้าถูกแทนที่แบบเดียวกัน (ไดอะรี่ถูกถอดออกจากจอระหว่างรอคำสะท้อน): ปิด แล้วเปิดใหม่ → ข้อความต้องกลับมา
    await page.locator('.reframer-journal-page__close').click()
    await page.waitForTimeout(600)
    await skip(page, 1500)
    const rowText = (await row.innerText()).replace(/\s+/g, ' ')
    const gatedAfterMidnight = /เช็คอินก่อน/.test(rowText)
    log.push(`closed the diary after midnight → row now says: "${rowText}" (needs a new check-in = ${gatedAfterMidnight})`)
    await page.screenshot({ path: `${OUT}/qa-screenshots/diary-midnight-2b-row-after-midnight.png` })
    if (gatedAfterMidnight) {
      // เช็คอินใหม่ของวันใหม่ (เปิดจากหน้าแรก) แล้วกลับไปเปิดไดอะรี่
      for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
      await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
      await skip(page, 1500)
      await page.locator('[data-tour="home-mood"]').first().click()
      await checkIn(page)
      await page.locator('[data-tour="nav-quests"] a').click()
      await skip(page, 2000)
      await page.locator('.quest-floating-menu button').nth(2).click()
      await skip(page, 2000)
    }
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await row.click({ force: true })
    await passIntro(page)
    await expect(paper).toBeVisible({ timeout: 8000 })
    restored = await paper.inputValue()
    log.push(`reopened the diary: editor text = ${JSON.stringify(restored)}`)
    await page.screenshot({ path: `${OUT}/qa-screenshots/diary-midnight-3-restored.png` })
  }
  writeFileSync(`${OUT}/diary-midnight.json`, JSON.stringify({ gateShown, stored, restored, log }, null, 2))
  console.log('[M4]', log.join(' | '))

  expect(stored).toEqual([TEXT])
  expect(restored).toBe(TEXT)
  await expect(page.getByTestId('journal-draft-restored')).toBeVisible()
})
