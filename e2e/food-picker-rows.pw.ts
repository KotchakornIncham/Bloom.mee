import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { forceEnglish } from './i18nScan'

/*  [launch-run-7 M1] หน้าเลือกเมนูที่ 360×740: นับแถวเมนูที่ "มองเห็นเต็มแถว" (อยู่ในกรอบรายการ อยู่ในจอ และไม่มีอะไรบัง)
    โหมดทดลอง (mock) · ภาษา FPR_LANG=th|en · ชื่อผล FPR_TAG=before|after
    วัด 2 สภาพ: จานว่าง และจานที่มี 2 เมนู · ผ่านเมื่อเห็น ≥ FPR_MIN แถว (ค่าเริ่ม 4; ตั้ง 0 เพื่อวัดอย่างเดียว)
    ผล: <FPR_OUT>/food-picker-rows-<lang>-<tag>.json · ภาพ: <FPR_OUT>/qa-screenshots/food-picker-rows-<lang>-<tag>-*.png */

const OUT = process.env.FPR_OUT ?? '../launch-run-7'
const LANG = (process.env.FPR_LANG ?? 'th') as 'th' | 'en'
const TAG = process.env.FPR_TAG ?? 'after'
const MIN = Number(process.env.FPR_MIN ?? 4)

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, actionTimeout: 8000 })

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip')
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

async function openFoodQuest(page: Page) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await skip(page, 1200)
    for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')
    await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
    await page.waitForTimeout(400)
    await page.locator('[data-tour="nav-quests"] a').click().catch(() => {})
    await skip(page, 2000)
    await page.locator('.quest-floating-menu button').nth(1).click({ timeout: 3000 }).catch(() => {})
    await skip(page, 2000)
    const row = page.locator('.quest-gate-view__row:has(img[alt*="Balanced"]), .quest-gate-view__row:has(img[alt*="BMI"]), .quest-gate-view__row:has-text("BMI")').first()
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {})
    await row.click({ timeout: 3000 }).catch(() => {})
    await skip(page, 2500)
    if (await page.getByTestId('food-log-meal').isVisible().catch(() => false)) return
  }
  await expect(page.getByTestId('food-log-meal')).toBeVisible({ timeout: 5000 })
}

/** จำนวนแถวที่เห็นเต็มแถว + ข้อมูลประกอบ */
async function measure(page: Page) {
  await page.waitForTimeout(400)
  return page.evaluate(() => {
    const list = document.querySelector('.food-picker__list') as HTMLElement | null
    if (!list) return { visible: -1, total: 0, listHeight: 0, footerTop: 0 }
    const lr = list.getBoundingClientRect()
    const vh = window.innerHeight
    const rows = Array.from(list.querySelectorAll('.food-picker__item')) as HTMLElement[]
    let visible = 0
    for (const r of rows) {
      const b = r.getBoundingClientRect()
      if (b.height === 0 || b.top < lr.top - 1 || b.bottom > lr.bottom + 1 || b.top < 0 || b.bottom > vh) continue
      // จุดบน/กลาง/ล่างของแถวต้องเป็นตัวแถวเอง (ไม่ถูกส่วนท้าย/แถบเมนูบัง)
      const xs = b.left + b.width / 2
      const ok = [b.top + 3, b.top + b.height / 2, b.bottom - 3].every((y) => {
        const hit = document.elementFromPoint(xs, y)
        return !!hit && (hit === r || r.contains(hit))
      })
      if (ok) visible++
    }
    const footer = document.querySelector('.food-picker__footer')?.getBoundingClientRect()
    return { visible, total: rows.length, listHeight: Math.round(lr.height), footerTop: Math.round(footer?.top ?? 0), footerHeight: Math.round(footer?.height ?? 0) }
  })
}

test(`M1 food picker shows enough rows at 360×740 (${LANG}, ${TAG})`, async ({ page }) => {
  test.setTimeout(5 * 60_000)
  mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
  if (LANG === 'en') await forceEnglish(page)
  else await page.addInitScript(() => { localStorage.setItem('bloom:language', JSON.stringify('th')) })
  await page.goto('/login')
  await page.getByRole('button', { name: /Try the demo|ลองเล่นแบบทดลอง/i }).first().click()
  await skip(page, 3000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 6000)
  await openFoodQuest(page)
  await page.getByTestId('food-log-meal').click()
  await expect(page.locator('.food-picker')).toBeVisible({ timeout: 10_000 })

  const empty = await measure(page)
  await page.screenshot({ path: `${OUT}/qa-screenshots/food-picker-rows-${LANG}-${TAG}-empty.png` })
  // ใส่ 2 เมนูลงจาน (แถวแรก 2 แถว) แล้วเลื่อนรายการกลับขึ้นบนสุด
  await page.locator('.food-picker__item').nth(0).click()
  await page.locator('.food-picker__item').nth(1).click()
  await page.locator('.food-picker__list').evaluate((el) => { el.scrollTop = 0 })
  const withPlate = await measure(page)
  await page.screenshot({ path: `${OUT}/qa-screenshots/food-picker-rows-${LANG}-${TAG}-plate.png` })
  // ทุกส่วนยังอยู่ครบ (ไม่ตัดข้อมูล): ยอดรวม ปุ่มยกเลิก/บันทึก หมายเหตุ ลิงก์เพิ่มเมนูเอง ใช้ได้
  const footerOk = {
    total: await page.locator('.food-picker__total').isVisible(),
    save: await page.locator('.food-picker__actions .lb-btn:not(.lb-btn--ghost)').isVisible(),
    cancel: await page.locator('.food-picker__actions .lb-btn--ghost').isVisible(),
    noteInDom: await page.locator('.food-picker__note').count(),
    customLink: await page.locator('.food-picker__link').count(),
  }
  const result = { lang: LANG, tag: TAG, viewport: '360x740', empty, withPlate, footerOk }
  writeFileSync(`${OUT}/food-picker-rows-${LANG}-${TAG}.json`, JSON.stringify(result, null, 2))
  console.log(`[M1] ${LANG}/${TAG}: visible rows empty=${empty.visible} plate=${withPlate.visible}`, JSON.stringify(footerOk))

  expect(footerOk.total && footerOk.save && footerOk.cancel).toBe(true)
  expect(footerOk.noteInDom).toBe(1)
  if (MIN > 0) {
    expect(empty.visible, 'rows visible with an empty plate').toBeGreaterThanOrEqual(MIN)
    expect(withPlate.visible, 'rows visible with 2 items on the plate').toBeGreaterThanOrEqual(MIN)
  }
})
