import { expect, test, type Page } from '@playwright/test'

/*  [launch-run-2 งาน F4/F5] โหมด live กับ backend ท้องถิ่น (DB ทดสอบเท่านั้น — ดู playwright.live.config.ts)
    F5: รีเฟรชทุก route ต้องไม่จอขาว · URL ที่ไม่มีอยู่จริงต้องขึ้นหน้า 404 ของแอป (ไม่ใช่หน้าว่าง/เด้งเงียบ)
    F4: โพสอิทจากเช็คอินอารมณ์ต้องยังอยู่หลังรีเฟรชหน้า (มาจาก backend จริง ไม่ใช่ state ในหน่วยความจำ)
    ภาพหน้าจอ → ../launch-run-2/qa-screenshots/<project>-route-*.png */

// [launch-run-5] LIVE_SHOTS เลือกโฟลเดอร์ภาพได้ ไม่ทับหลักฐานรอบก่อน
const SHOTS = process.env.LIVE_SHOTS ?? '../launch-run-3/qa-screenshots'
const PASSWORD = 'LaunchPass123!'

test.use({ actionTimeout: 8000 })

async function dismissTours(page: Page, waitMs = 3000) {
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await skip.isVisible().catch(() => false)) {
      await skip.click().catch(() => {})
      await page.waitForTimeout(400)
      continue
    }
    await page.waitForTimeout(300)
  }
}

/** จอไม่ขาว = #root มีข้อความหรือปุ่มให้เห็นจริง */
async function expectNotBlank(page: Page, label: string) {
  await expect.poll(async () => page.evaluate(() => {
    const root = document.getElementById('root')
    return (root?.innerText.trim().length ?? 0) + (root?.querySelectorAll('button, a, input').length ?? 0)
  }), { message: `${label} is blank`, timeout: 15_000 }).toBeGreaterThan(0)
}

test('รีเฟรชทุก route ไม่จอขาว + URL มั่วขึ้นหน้า 404 ของแอป', async ({ page }, testInfo) => {
  const pageErrors: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))

  for (const path of ['/', '/login', '/register', '/forgot-password', '/reset-password', '/mbti', '/dashboard']) {
    await page.goto(path)
    await page.reload()
    await expectNotBlank(page, `${path} (logged out, after reload)`)
  }

  for (const path of ['/no-such-page', '/dashboard/extra', '/quests']) {
    await page.goto(path)
    await expect(page.getByTestId('not-found'), path).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`))
  }
  await page.screenshot({ path: `${SHOTS}/${testInfo.project.name}-route-404.png` })
  await page.getByTestId('not-found').getByRole('link').click()
  await expect(page).toHaveURL(/\/$/)
  expect(pageErrors).toEqual([])
})

test('โพสอิทจากเช็คอินอารมณ์ยังอยู่หลังรีเฟรช + รีเฟรช /dashboard ตอนล็อกอินอยู่', async ({ page }, testInfo) => {
  const rand = Math.random().toString(36).slice(2, 8)
  const username = `e2e_pi_${rand}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)

  await page.goto('/login')
  await page.locator('form input').nth(0).fill(username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await dismissTours(page)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await dismissTours(page, 15_000)

  // ล็อกอินอยู่ → รีเฟรช /dashboard ต้องอยู่หน้าเดิม (ไม่เด้งออก)
  await page.reload()
  await expect(page).toHaveURL(/\/dashboard$/)
  await dismissTours(page, 4000)
  await expectNotBlank(page, '/dashboard (logged in, after reload)')

  // เช็คอินอารมณ์พร้อมข้อความ → กลายเป็นโพสอิท
  const note = `note ${rand}`
  await page.locator('[data-tour="home-mood"]').first().click()
  await dismissTours(page, 2500)
  await page.locator('.mood-checkin-textarea').fill(note)
  await page.locator('.mood-checkin-mood-btn').first().click()
  await page.locator('.mood-checkin-submit-btn').click()
  const postIt = page.locator('.postit-layer__note', { hasText: note.slice(0, 18) })
  await expect(postIt).toBeVisible({ timeout: 15_000 })

  await page.reload()
  await dismissTours(page, 4000)
  await expect(postIt, 'post-it should still be there after reload').toBeVisible({ timeout: 15_000 })
  await page.screenshot({ path: `${SHOTS}/${testInfo.project.name}-route-postit-after-reload.png` })

  // backend เก็บจริง
  const saved = await page.evaluate(async () => {
    const token = localStorage.getItem('bloom:auth-token')
    const r = await fetch('/api/postit/me', { headers: { Authorization: `Bearer ${token}` } })
    return r.json()
  })
  expect(JSON.stringify(saved)).toContain(note)
})
