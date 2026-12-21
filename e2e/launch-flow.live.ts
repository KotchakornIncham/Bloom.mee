import { expect, test, type Page } from '@playwright/test'

/*  [launch ขั้น 4] flow หลักโหมด live กับ backend ท้องถิ่น (DB ทดสอบเท่านั้น — ดู playwright.live.config.ts)
    สมัคร (API) → ล็อกอิน (UI) → เลือก MBTI → หน้า Home → รีเฟรช → สลับบัญชีในเครื่องเดียวกัน (ข้อมูลไม่ปน)
    + ตรวจไม่มี error ใน console / ไม่มีแถบเซิร์ฟเวอร์ล้ม / จอ 360px ไม่ล้นแนวนอน
    ภาพหน้าจอ → ../launch-run/qa-screenshots/<project>-*.png */

// [launch-run-5] LIVE_SHOTS เลือกโฟลเดอร์ภาพได้ ไม่ทับหลักฐานรอบก่อน
const SHOTS = process.env.LIVE_SHOTS ?? '../launch-run-3/qa-screenshots'
const PASSWORD = 'LaunchPass123!'

async function registerViaApi(page: Page, tag: string) {
  const rand = Math.random().toString(36).slice(2, 8)
  const username = `e2e_${tag}_${rand}`
  const email = `${username}@example.com`
  const res = await page.request.post('/api/auth/register', { data: { email, username, password: PASSWORD } })
  expect(res.status(), await res.text()).toBe(201)
  return { username, email }
}

async function loginViaUi(page: Page, username: string) {
  await page.goto('/login')
  const inputs = page.locator('form input')
  await inputs.nth(0).fill(username)
  await inputs.nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
}

/** ทัวร์สอนใช้งานเด้งเองสำหรับผู้ใช้ใหม่ (ตั้งใจ) — กด "ข้าม" ให้หมดก่อนกดอย่างอื่น */
async function dismissTours(page: Page, waitMs = 3000) {
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await skip.isVisible().catch(() => false)) {
      await skip.click()
      await page.waitForTimeout(400)
      continue
    }
    await page.waitForTimeout(300)
  }
}

async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(scrollWidth, `page is ${scrollWidth}px wide on a ${innerWidth}px screen`).toBeLessThanOrEqual(innerWidth + 1)
}

test('สมัคร → ล็อกอิน → MBTI → Home → รีเฟรช → สลับบัญชี ข้อมูลไม่ปน', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`) })
  // 404/5xx ของ resource เก็บพร้อม URL (ข้อความ console ของเบราว์เซอร์ไม่บอก URL)
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${new URL(r.url()).pathname}`) })
  const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${testInfo.project.name}-${name}.png`, fullPage: false })

  const a = await registerViaApi(page, 'a')
  const b = await registerViaApi(page, 'b')

  // ── บัญชี A ──
  await loginViaUi(page, a.username)
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await dismissTours(page)
  await shot('01-mbti')
  if (testInfo.project.name === 'phone-360') await expectNoHorizontalOverflow(page)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await dismissTours(page, 15000)
  await shot('02-home-a')
  if (testInfo.project.name === 'phone-360') await expectNoHorizontalOverflow(page)

  // ข้อมูลจริงมาจาก backend: token ถูกเก็บ และ /users/me ตอบเป็นบัญชี A
  const meA = await page.evaluate(async () => {
    const token = localStorage.getItem('bloom:auth-token')
    const r = await fetch('/api/users/me', { headers: { Authorization: `Bearer ${token}` } })
    return r.json()
  })
  expect(meA.username).toBe(a.username)
  expect(meA.mbtiType).not.toBeNull()

  // รีเฟรชแล้วยังอยู่หน้า Home บัญชีเดิม
  await page.reload()
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.waitForTimeout(2000)

  // ── สลับเป็นบัญชี B ในเบราว์เซอร์เดียวกัน (ลบ token = ออกจากระบบฝั่งเครื่อง) ──
  await page.evaluate(() => localStorage.removeItem('bloom:auth-token'))
  await loginViaUi(page, b.username)
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 }) // B ยังไม่เลือก MBTI: ต้องไม่ได้ค่า MBTI ของ A มา
  await dismissTours(page)
  await page.locator('.mbti-select-card').nth(5).click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await dismissTours(page, 15000)
  await shot('03-home-b')
  // ชื่อ A อาจขึ้นในกระดานอันดับสาธารณะได้ (ถูกต้อง) แต่ต้องไม่อยู่ในส่วนที่เป็น "ของฉัน"
  // ตรวจจากข้อมูลจริงที่แอปใช้: /users/me ต้องเป็น B และ cache ของ A ต้องไม่ถูกใช้
  const meB = await page.evaluate(async () => {
    const token = localStorage.getItem('bloom:auth-token')
    const r = await fetch('/api/users/me', { headers: { Authorization: `Bearer ${token}` } })
    return r.json()
  })
  expect(meB.username).toBe(b.username)
  const bodyText = await page.locator('body').innerText()
  const idx = bodyText.indexOf(a.username)
  if (idx >= 0) console.log(`[info] A's name visible on B's home: …${bodyText.slice(Math.max(0, idx - 80), idx + 40).replace(/\s+/g, ' ')}…`)

  // ── ไม่มี error และไม่มีแถบ "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้" ──
  await expect(page.locator('[data-testid="server-wake-banner"][role="alert"]')).toHaveCount(0)
  // 404 ของ /screening/me/latest = "ยังไม่เคยทำแบบประเมิน" ตามสัญญา API (หน้าเว็บถือเป็นไม่มีข้อมูล)
  const relevant = errors.filter((e) => e !== 'http 404: /api/screening/me/latest')
  if (relevant.length) console.log('[errors]\n' + relevant.join('\n'))
  expect(relevant).toEqual([])
})

test('หน้าแรก/ล็อกอิน/สมัคร ไม่ล้นจอ และไม่มี error', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const path of ['/', '/login', '/register']) {
    await page.goto(path)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${SHOTS}/${testInfo.project.name}-page${path.replace(/\//g, '_') || '_root'}.png` })
    if (testInfo.project.name === 'phone-360') await expectNoHorizontalOverflow(page)
  }
  expect(errors).toEqual([])
})
