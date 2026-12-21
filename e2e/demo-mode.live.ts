import { expect, test } from '@playwright/test'

/*  [D-05] build แบบ live: ช่องล็อกอินว่าง + ปุ่ม "ลองเล่นแบบทดลอง" เปิดแอปด้วยข้อมูลจำลอง
    ต้องไม่มีคำขอไป /api เลยตลอดโหมดทดลอง · มีแถบ "โหมดทดลอง ข้อมูลไม่ถูกบันทึก" + ทางออกกลับหน้า Login
    ภาพหน้าจอ → ../launch-run-2/qa-screenshots/<project>-demo-*.png */

// [launch-run-5] LIVE_SHOTS เลือกโฟลเดอร์ภาพได้ ไม่ทับหลักฐานรอบก่อน
const SHOTS = process.env.LIVE_SHOTS ?? '../launch-run-3/qa-screenshots'

test('ปุ่มลองเล่นแบบทดลอง: ไม่เรียก backend มีแถบแจ้ง และออกกลับไปล็อกอินได้', async ({ page }, testInfo) => {
  const apiCalls: string[] = []
  page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api/')) apiCalls.push(`${r.method()} ${new URL(r.url()).pathname}`) })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${testInfo.project.name}-demo-${name}.png` })

  await page.goto('/login')
  const inputs = page.locator('form input')
  await expect(inputs.nth(0)).toHaveValue('')
  await expect(inputs.nth(1)).toHaveValue('')
  await expect(page.locator('body')).not.toContainText('tester@bloom.me')
  await expect(page.getByTestId('demo-start')).toBeVisible()
  await page.waitForTimeout(800)
  await shot('01-login')
  if (testInfo.project.name === 'phone-360') {
    const w = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(w).toBeLessThanOrEqual(361)
  }

  await page.getByTestId('demo-start').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await expect(page.getByTestId('demo-banner')).toContainText('โหมดทดลอง ข้อมูลไม่ถูกบันทึก')

  // ทัวร์สอนใช้งานเด้งเอง — ข้ามก่อน
  const skipTours = async (ms: number) => {
    const until = Date.now() + ms
    while (Date.now() < until) {
      const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
      if (await skip.isVisible().catch(() => false)) { await skip.click(); await page.waitForTimeout(300); continue }
      await page.waitForTimeout(300)
    }
  }
  await skipTours(2500)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(12_000)
  await expect(page.getByTestId('demo-banner')).toBeVisible()
  await shot('02-home')

  // รีเฟรชแล้วยังอยู่ในโหมดทดลอง (ข้อมูลของแท็บนี้)
  await page.reload()
  await expect(page.getByTestId('demo-banner')).toBeVisible({ timeout: 15_000 })

  expect(apiCalls, 'demo mode must not call the backend').toEqual([])
  const local = await page.evaluate(() => localStorage.getItem('bloom:auth-token'))
  expect(local).toBeNull()

  await page.getByTestId('demo-banner').getByRole('button').click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('demo-banner')).toHaveCount(0)
  const flag = await page.evaluate(() => sessionStorage.getItem('bloom:tester-session'))
  expect(flag).toBeNull()
  await shot('03-exit')
  expect(apiCalls).toEqual([])
  expect(errors).toEqual([])
})
