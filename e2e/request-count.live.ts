import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'

/*  [launch-run-2 งาน C] นับคำขอ /api ต่อเส้นทาง ตอนผู้ใช้ปกติเปิดหน้า Home ค้างไว้ 2 นาที
    (ใช้งานเบาๆ: เปิดเควส/ร้านค้า/อันดับ แล้วกลับ Home) + ตรวจว่าไม่มี 429 ตลอด 5 นาที
    ผล → ../launch-run-2/request-counts-<REQ_LABEL>-<project>.json (REQ_LABEL=before|after)
    รันเฉพาะเมื่อตั้ง REQ_COUNT=1 (ใช้เวลานาน ไม่อยู่ในชุด e2e ปกติ) */

test.skip(!process.env.REQ_COUNT, 'set REQ_COUNT=1 to run the request-count measurement')
test.setTimeout(10 * 60_000)

const PASSWORD = 'LaunchPass123!'
const OUT = '../launch-run-2'

async function setup(page: Page, tag: string) {
  const rand = Math.random().toString(36).slice(2, 8)
  const username = `rq_${tag}_${rand}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  await page.goto('/login')
  const inputs = page.locator('form input')
  await inputs.nth(0).fill(username)
  await inputs.nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await skipTours(page, 2500)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 12_000)
}

async function skipTours(page: Page, ms: number) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const skip = page.locator('.bloom-tour').getByRole('button', { name: /ข้าม|Skip/ })
    if (await skip.isVisible().catch(() => false)) { await skip.click(); await page.waitForTimeout(300); continue }
    await page.waitForTimeout(300)
  }
}

function normalize(pathname: string) {
  return pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id').replace(/\/\d+(?=\/|$)/g, '/:n')
}

/** ใช้งานเบาๆ แบบผู้ใช้จริง: เปิดเมนูล่างทีละอันแล้วกลับหน้าแรก */
async function browseLightly(page: Page) {
  for (const nav of ['nav-quests', 'nav-shop', 'nav-story', 'nav-profile', 'nav-home']) {
    const link = page.locator(`[data-tour="${nav}"] a, [data-tour="${nav}"] button`).first()
    if (await link.isVisible().catch(() => false)) {
      await link.click().catch(() => {})
      await skipTours(page, 1500)
    }
  }
}

test('จำนวนคำขอต่อเส้นทางใน 2 นาที และไม่มี 429 ใน 5 นาที', async ({ page }, testInfo) => {
  await setup(page, testInfo.project.name.replace(/\W/g, ''))

  const counts: Record<string, number> = {}
  const statuses: Record<number, number> = {}
  let measuring = true
  page.on('response', (r) => {
    const u = new URL(r.url())
    if (!u.pathname.startsWith('/api/')) return
    statuses[r.status()] = (statuses[r.status()] ?? 0) + 1
    if (!measuring) return
    const key = `${r.request().method()} ${normalize(u.pathname)}`
    counts[key] = (counts[key] ?? 0) + 1
  })

  // ── 2 นาที: รีโหลด Home (เหมือนเปิดแอปใหม่) แล้วใช้งานเบาๆ ช่วงต้น จากนั้นเปิดค้างไว้ ──
  const started = Date.now()
  await page.reload()
  await skipTours(page, 5000)
  await browseLightly(page)
  await page.waitForTimeout(Math.max(0, 120_000 - (Date.now() - started)))
  measuring = false
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const sorted = Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]))
  const label = process.env.REQ_LABEL ?? 'run'
  writeFileSync(`${OUT}/request-counts-${label}-${testInfo.project.name}.json`, JSON.stringify({ windowSec: 120, total, perRoute: sorted }, null, 2))
  console.log(`[${label}/${testInfo.project.name}] total /api requests in 120s = ${total}\n` + JSON.stringify(sorted, null, 2))

  // ── อีก 3 นาที (รวม 5 นาที) ใช้งานต่อเป็นระยะ: ต้องไม่มี 429 เลย ──
  const until = Date.now() + 180_000
  while (Date.now() < until) {
    await browseLightly(page)
    await page.waitForTimeout(20_000)
  }
  console.log(`[${label}/${testInfo.project.name}] status counts over 5 min: ${JSON.stringify(statuses)}`)
  expect(statuses[429] ?? 0).toBe(0)
})
