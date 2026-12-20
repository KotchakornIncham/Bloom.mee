import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { assertEnglish, forceEnglish, skipTours, thaiOnScreen } from './i18nScan'

/*  [launch-run-2 งาน D-2] โหมดภาษาอังกฤษ: เปิด "ทุกเควส" ในทุกแท็บของหน้าเควส แล้วตรวจว่าไม่มีตัวอักษรไทยหลงเหลือ
    (i18n-en.live.ts เปิดแค่เควสแรกของแต่ละแท็บ) — เช็คอินอารมณ์ก่อน เพื่อให้เควสสายจิตใจเปิดหน้าเล่นจริง
    ไม่ใช่หน้าชวนไปเช็คอิน · เควสที่ล็อกตามเลเวลกดไม่ได้ จะถูกข้าม (บันทึกไว้ในผลลัพธ์)
    ผลทั้งหมดเขียนไว้ที่ ../launch-run-2/i18n-en-quests-thai-left-<project>.json */

const PASSWORD = 'LaunchPass123!'
test.use({ actionTimeout: 6000 })

async function openQuestsTab(page: Page, tab: number) {
  await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
  await page.waitForTimeout(400)
  await page.locator('[data-tour="nav-quests"] a').click()
  await skipTours(page, 1200)
  await page.locator('.quest-floating-menu button').nth(tab).click().catch(() => {})
  await skipTours(page, 1200)
}

test('EN mode: no Thai left inside any quest screen', async ({ page }, testInfo) => {
  test.setTimeout(12 * 60_000)
  const found: Record<string, string[]> = {}
  const save = () => writeFileSync(`../launch-run-2/i18n-en-quests-thai-left-${testInfo.project.name}.json`, JSON.stringify(found, null, 2))
  const record = async (view: string) => {
    await page.waitForTimeout(900)
    const left = await thaiOnScreen(page)
    if (left.length) found[view] = left
    save()
  }

  await forceEnglish(page)
  const rand = Math.random().toString(36).slice(2, 8)
  const username = `enq_${rand}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  await page.goto('/login')
  const inputs = page.locator('form input')
  await inputs.nth(0).fill(username)
  await inputs.nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await skipTours(page, 2000)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 12_000)
  await assertEnglish(page)

  // เช็คอินอารมณ์ของวันนี้ (ปลดหน้าชวนเช็คอินของเควสสายจิตใจ)
  await page.locator('[data-tour="home-mood"]').first().click().catch(() => {})
  await page.waitForTimeout(800)
  const moodBtn = page.locator('.mood-checkin-mood-btn').first()
  if (await moodBtn.isVisible().catch(() => false)) {
    // ทัวร์/แอนิเมชันเปิด modal อาจบังปุ่มชั่วครู่ — ข้ามทัวร์ก่อนแล้วกดแบบไม่รอ actionability ซ้ำ
    await skipTours(page, 800)
    await moodBtn.click({ timeout: 10_000 }).catch(() => moodBtn.click({ force: true }))
    await page.locator('.mood-checkin-submit-btn').click({ timeout: 10_000 }).catch(() => {})
    await page.waitForTimeout(2000)
  } else {
    found['(mood check-in not reachable)'] = []
  }
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200) }

  await page.locator('[data-tour="nav-quests"] a').click()
  await skipTours(page, 2500)
  const tabCount = await page.locator('.quest-floating-menu button').count()
  expect(tabCount).toBeGreaterThan(0)

  for (let tab = 0; tab < tabCount; tab++) {
    await openQuestsTab(page, tab)
    await record(`tab ${tab}`)
    const itemSel = '.quest-gate-view__row, .learning-quest-map__node'
    const n = await page.locator(itemSel).count()
    for (let i = 0; i < n; i++) {
      if (i > 0) await openQuestsTab(page, tab)
      const item = page.locator(itemSel).nth(i)
      const name = ((await item.getAttribute('title').catch(() => null)) ?? (await item.innerText().catch(() => '')) ?? '').slice(0, 40).replace(/\s+/g, ' ')
      if (await item.isDisabled().catch(() => true)) { found[`(locked) tab ${tab} #${i} ${name}`] = []; continue }
      await item.click({ force: true }).catch(() => {})
      await skipTours(page, 1500)
      await record(`tab ${tab} #${i} ${name}`)
      for (let k = 0; k < 2; k++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200) }
    }
  }

  save()
  const total = Object.values(found).reduce((a, b) => a + b.length, 0)
  console.log(`[i18n-en-quests/${testInfo.project.name}] Thai strings left: ${total}`)
  if (!process.env.I18N_REPORT_ONLY) expect(Object.fromEntries(Object.entries(found).filter(([, v]) => v.length))).toEqual({})
})
