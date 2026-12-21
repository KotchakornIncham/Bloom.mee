import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { assertEnglish, forceEnglish, thaiOnScreen } from './i18nScan'

/*  [launch-run-6 K1] โหมดอังกฤษ · โหมดทดลอง (mock ไม่ต้องมี backend) · จอ 360px
    เควสแคลอรี่: หน้าเริ่ม → เลือกเมนู (ทุกหมวด) → ค้นหาอังกฤษ/ไทย → จานนี้ → บันทึก (toast) → ประวัติ + รายละเอียดมื้อ
    สแกนอักษรไทยที่มองเห็นทุกขั้น + ตรวจว่าแถวเมนูไม่ล้นจอ 360px
    [launch-run-7 L3] โหมดทดลองไม่มีขั้นถ่ายรูปแล้ว (requiresPhotos 0) → แตะบันทึกมื้อแล้วไปหน้าเลือกเมนูทันที
    ผล: <FE_OUT>/food-en-scan.json · ภาพ: <FE_OUT>/qa-screenshots/food-en-*.png */

const OUT = process.env.FE_OUT ?? '../launch-run-6'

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

test('K1 food quest in English (360px): no Thai, bilingual search, no overflow', async ({ page }) => {
  test.setTimeout(7 * 60_000)
  mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
  const found: Record<string, string[]> = {}
  const overflow: Record<string, string[]> = {}
  const steps: string[] = []
  const save = () => writeFileSync(`${OUT}/food-en-scan.json`, JSON.stringify({ steps, thaiLeft: found, overflow }, null, 2))
  const scan = async (step: string, shot = false) => {
    await page.waitForTimeout(350)
    steps.push(step)
    const left = await thaiOnScreen(page)
    if (left.length) found[step] = left
    // แถวเมนู/จาน/ประวัติ ต้องไม่ล้นขอบขวาของจอ 360px
    const wide = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth
      const out: string[] = []
      for (const el of Array.from(document.querySelectorAll('.food-picker__item, .food-picker__plate-line, .balanced-nutrients__history-row, .food-picker__chip'))) {
        const r = el.getBoundingClientRect()
        if (r.width === 0) continue
        const own = (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1
        // ชิปหมวดอยู่ในแถบเลื่อนแนวนอน — ตรวจแค่ว่าข้อความในชิปไม่ล้นตัวชิป
        if (el.classList.contains('food-picker__chip') ? own : (r.right > vw + 1 || own)) out.push(`${(el.textContent ?? '').trim().slice(0, 50)} (right ${Math.round(r.right)} / vw ${vw})`)
      }
      if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrollWidth ${document.documentElement.scrollWidth} > ${vw}`)
      return out
    })
    if (wide.length) overflow[step] = wide
    console.log(`[food-en] ${step}: thai ${left.length}, overflow ${wide.length}`)
    save()
    if (shot) await page.screenshot({ path: `${OUT}/qa-screenshots/food-en-${step}.png` }).catch(() => {})
  }

  await forceEnglish(page)
  await page.goto('/login')
  await page.getByRole('button', { name: /Try the demo|ลองเล่นแบบทดลอง/i }).first().click()
  await skip(page, 3000)
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skip(page, 6000)
  await assertEnglish(page)

  await openFoodQuest(page)
  await assertEnglish(page)
  await scan('quest-start', true)

  // ── มื้อที่ 1: [launch-run-7 L3] ไม่มีขั้นถ่ายรูปแล้ว (requiresPhotos 0) → ไปหน้าเลือกเมนูทันที ──
  await page.getByTestId('food-log-meal').click()
  await expect(page.locator('.food-picker')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.camera-fullscreen-container'), 'demo mode: no camera step').toHaveCount(0)
  await scan('picker-all', true)

  // ทุกหมวด
  const chips = page.locator('.food-picker__chip')
  const nChips = await chips.count()
  for (let i = 0; i < nChips; i++) {
    const label = ((await chips.nth(i).textContent()) ?? `chip-${i}`).trim()
    await chips.nth(i).click()
    // เลื่อนรายการลงจนสุดเพื่อให้ทุกแถวถูกวัด (แถวที่อยู่นอกจอยังมีขนาด จึงสแกนได้อยู่แล้ว)
    await scan(`chip-${i}-${label.replace(/[^\w]+/g, '_')}`, i < 2)
  }

  // ค้นหาอังกฤษ (ตัวพิมพ์ใหญ่) และไทย
  const field = page.locator('.food-picker__search .food-picker__field')
  await field.fill('SOM TAM')
  await expect(page.locator('.food-picker__item-name', { hasText: 'Som tam Thai (papaya salad)' })).toBeVisible()
  await scan('search-en', true)
  await field.fill('ส้มตำ')
  await expect(page.locator('.food-picker__item-name', { hasText: 'Som tam Thai (papaya salad)' })).toBeVisible()
  await scan('search-th')
  // [launch-run-7 L4] ตัวสะกดแบบอื่น ค้นเจอ แต่ชื่อที่แสดงยังเป็นชื่อเดิม
  for (const [q, shown] of [['Kaprao-Kai', 'Kra pao gai (basil chicken, rice)'], ['tom yam kung', 'Tom yum goong (clear)'], ['laab', 'Larb moo (minced pork salad)']] as const) {
    await field.fill(q)
    await expect(page.locator('.food-picker__item-name', { hasText: shown }).first(), `alias "${q}"`).toBeVisible()
  }
  await scan('search-alias', true)
  await field.fill('steamed rice')
  await page.locator('.food-picker__item', { hasText: 'Steamed rice' }).first().click()
  await page.locator('.food-picker__item', { hasText: 'Steamed rice' }).first().click()
  await field.fill('kra pao moo + fried egg')
  await page.locator('.food-picker__item').first().click()
  await field.fill('')
  await scan('plate', true)
  await expect(page.locator('.food-picker__plate-line', { hasText: 'Steamed rice' }).locator('.food-picker__stepper')).toContainText('2 scoops')
  await page.locator('.food-picker__actions .lb-btn:not(.lb-btn--ghost)').click()
  await expect(page.locator('.food-picker')).toHaveCount(0, { timeout: 10_000 })
  await scan('after-save-toast', true)

  // ประวัติวันนี้ + รายละเอียดมื้อ
  await page.waitForTimeout(3500)
  await page.locator('.balanced-nutrients__history-link').click()
  await expect(page.locator('.balanced-nutrients__history-row').first()).toBeVisible({ timeout: 5000 })
  await scan('history', true)
  await page.locator('.balanced-nutrients__history-row').first().click()
  await expect(page.locator('.balanced-nutrients__meal-detail')).toBeVisible()
  await scan('meal-detail', true)
  const detail = await page.locator('.balanced-nutrients__meal-detail-list').innerText()
  expect(detail).toContain('Steamed rice 2 scoops') // [launch-run-7 L5] ผันพหูพจน์
  expect(detail).toMatch(/Kra pao moo \+ fried egg \(rice\) 1 plate(?!s)/)

  // ข้อมูลที่เก็บในเครื่องยังเป็นชื่อไทยเดิม
  const stored = await page.evaluate(() => {
    const keys = [...Object.keys(sessionStorage), ...Object.keys(localStorage)].filter((k) => k.startsWith('bloom.meals.'))
    return keys.map((k) => sessionStorage.getItem(k) ?? localStorage.getItem(k) ?? '').join('\n')
  })
  expect(stored).toContain('ข้าวสวย ×2')

  save()
  expect(found, 'EN mode: no Thai on food quest screens').toEqual({})
  expect(overflow, '360px: food rows fit the screen').toEqual({})
})
