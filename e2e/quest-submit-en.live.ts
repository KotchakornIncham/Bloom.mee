import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'

/** รูป JPEG 1x1 สำหรับเควสถ่ายรูป (อัปโหลดถูกจำลองด้วย page.route — backend ตรวจแค่ prefix path) */
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')
import { assertEnglish, forceEnglish, skipTours, thaiOnScreen } from './i18nScan'

/*  [launch-run-3 งาน A] โหมดอังกฤษ: "ส่งจริง" ทุกเควสในทุกแท็บ แล้วสแกนภาษาไทยในหน้าผลลัพธ์/รางวัล/feedback/toast/modal
    (รอบก่อนสแกนแค่หน้าจอก่อนส่ง) — ตัวขับอัตโนมัติ: กรอกช่องว่างด้วยข้อความอังกฤษ เลือกตัวเลือก กดปุ่มดำเนินการ
    และใช้ปุ่ม "ข้ามตัวจับเวลา" ของเควส (ไม่ใช้ page.clock เพราะจำลอง requestAnimationFrame ทำให้แอนิเมชันค้าง) จนเจอหน้ารางวัลหรือครบจำนวนขั้น
    ตรวจทั้งข้อความ + placeholder/aria-label/title/alt + document.title ยกเว้น [data-user-content]
    หลังส่งครบ เปิดหน้าประวัติทุกหน้า (ไดอารี่ คำขอบคุณ บันทึกเสียง โพสอิท ฯลฯ) ด้วย
    ผล: ../launch-run-3/quest-submit-en-<project>.json (ไทยที่เหลือ + เควสไหนไปถึงหน้ารางวัล) */

const PASSWORD = 'LaunchPass123!'
// โฟลเดอร์ผลลัพธ์ของรอบนั้น (ค่าเริ่ม launch-run-3 เหมือนเดิม) — รอบ 4: QSE_RUN=launch-run-4
const RUN_DIR = `../${process.env.QSE_RUN ?? 'launch-run-3'}`
const SHOTS = `${RUN_DIR}/qa-screenshots`
// [launch-run-5 J1] แบ่งรันทีละแท็บ/ทีละเควส (คำสั่งเดียวรันทั้ง 21 เควสเกิน 10 นาที) — QSE_TAB=2 QSE_ITEMS=3,4
const ONLY_TAB = process.env.QSE_TAB !== undefined ? Number(process.env.QSE_TAB) : null
const ONLY_ITEMS = process.env.QSE_ITEMS ? process.env.QSE_ITEMS.split(',').map(Number) : null
const PART = `${ONLY_TAB !== null ? `-tab${ONLY_TAB}` : ''}${ONLY_ITEMS ? `-q${ONLY_ITEMS.join('_')}` : ''}`
test.use({ actionTimeout: 5000 })

/** ปุ่มที่ "พาไปข้างหน้า" — เรียงตามความสำคัญ */
const FORWARD = /skip the timer|claim|collect|finish|done|confirm|submit|save|pin today|release|burn|take the|got it|open (the )?(chest|capsule|first-aid)|start|begin|drop anchor|do the task|spread|set this|book review|add to plate|update today|i'm back|ok\b|continue|next|^\+ ?add|reveal|draw|water/i
/** ปุ่มที่ห้ามกด (ออก/ยกเลิก/ไปที่อื่น/ล้างข้อมูล) */
const AVOID = /close|back|history|cancel|later|leave|stop|change destination|start over|log ?out|sign out|delete|remove|clear|hide|minimi|previous|skip task|skip for now|view|search|share|turn (the )?screen|switch to|not now|remind me/i

async function documentTitleThai(page: Page) {
  const title = await page.title()
  return /[฀-๿]/.test(title) ? [`@document.title: ${title}`] : []
}

async function fillVisibleFields(page: Page) {
  const fields = page.locator('textarea:visible, input:visible')
  const n = await fields.count()
  for (let i = 0; i < n; i++) {
    const f = fields.nth(i)
    const type = (await f.getAttribute('type').catch(() => null)) ?? 'text'
    if (['checkbox', 'radio', 'file', 'range', 'hidden', 'submit', 'button', 'password', 'email'].includes(type)) continue
    if (await f.isDisabled().catch(() => true)) continue
    if (await f.evaluate((el) => !!el.closest('[data-tour^="nav-"], .bloom-tour, .story-search')).catch(() => true)) continue
    const value = await f.inputValue().catch(() => 'x')
    if (value) continue
    if (type === 'number') await f.fill('3').catch(() => {})
    else if (type === 'date') await f.fill('2026-12-25').catch(() => {})
    else if (type === 'time') await f.fill('09:30').catch(() => {})
    else await f.fill('Today I am grateful for my friend who helped me study SQL joins and photosynthesis').catch(() => {})
  }
}

async function pickChoices(page: Page) {
  // ตัวเลือกแบบชิป/ดาว/คำตอบ: กดตัวแรกที่ยังไม่ถูกเลือกในแต่ละกลุ่ม
  for (const sel of ['.qg-chips', '.qg-stars', '.screening__choices', '.mirror-reactions', '[role="radiogroup"]']) {
    const groups = page.locator(`${sel}:visible`)
    const n = await groups.count()
    for (let i = 0; i < n; i++) {
      const g = groups.nth(i)
      if (await g.locator('.is-active, [aria-pressed="true"], [aria-checked="true"]').count()) continue
      await g.locator('button:visible').first().click({ timeout: 1500 }).catch(() => {})
    }
  }
  // การ์ด/ไพ่/วิว/เสียง: กดตัวแรกถ้ามี
  for (const sel of ['.oracle-card:visible', '.destination-picker__card:visible:not([disabled])', '.food-menu-picker__item:visible', '.mood-checkin-mood-btn:visible']) {
    const el = page.locator(sel).first()
    if (await el.isVisible().catch(() => false)) await el.click({ timeout: 1500 }).catch(() => {})
  }
}

async function clickForward(page: Page): Promise<string | null> {
  const buttons = page.locator('button:visible')
  const n = await buttons.count()
  const candidates: { i: number; text: string; rank: number }[] = []
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i)
    if (await b.isDisabled().catch(() => true)) continue
    const inChrome = await b.evaluate((el) => !!el.closest('[data-tour^="nav-"], .bloom-tour, .postit-layer, .quest-floating-menu')).catch(() => true)
    if (inChrome) continue
    const text = ((await b.innerText().catch(() => '')) || (await b.getAttribute('aria-label').catch(() => '')) || '').trim().replace(/\s+/g, ' ')
    if (!text || AVOID.test(text)) continue
    const m = FORWARD.exec(text)
    if (!m) continue
    candidates.push({ i, text, rank: FORWARD.source.indexOf(m[0].toLowerCase().slice(0, 4)) })
  }
  if (!candidates.length) return null
  candidates.sort((a, b) => a.rank - b.rank)
  const pick = candidates[0]
  await buttons.nth(pick.i).click({ timeout: 2500 }).catch(() => {})
  return pick.text
}

async function rewardVisible(page: Page) {
  return page.locator('.reward-burst, .chest-scroll, .diary-scroll').first().isVisible().catch(() => false)
}

test('EN mode: submit every quest and scan results for Thai', async ({ page }, testInfo) => {
  test.setTimeout(30 * 60_000)
  const found: Record<string, string[]> = {}
  const reached: Record<string, string> = {}
  const blocked: Record<string, string> = {}
  const steps: Record<string, string[]> = {}
  // [launch-run-5 J1] จำนวนบันทึกอารมณ์ที่ backend เห็น (หลังเช็คอิน / ตอนจบแต่ละเควส) — ใช้หาสาเหตุเควสที่เด้งกลับไปหน้า "เช็คอินก่อน"
  const moodOnServer: Record<string, unknown> = {}
  const countMood = () => page.evaluate(async () => {
    const t = localStorage.getItem('bloom:auth-token')
    const r = await fetch('/api/mood/me?pageSize=50', { headers: { Authorization: `Bearer ${t}` } })
    const j = await r.json().catch(() => null) as { data?: { createdAt?: string }[] } | null
    return { status: r.status, count: j?.data?.length ?? null, latest: j?.data?.[0]?.createdAt ?? null }
  }).catch((e) => ({ error: String(e).slice(0, 80) }))
  const save = () => writeFileSync(`${RUN_DIR}/quest-submit-en-${testInfo.project.name}${PART}.json`, JSON.stringify({ reached, blocked, steps, moodOnServer, found }, null, 2))
  const record = async (view: string) => {
    await page.waitForTimeout(500)
    const left = [...(await thaiOnScreen(page)), ...(await documentTitleThai(page))]
    if (left.length) found[view] = [...new Set([...(found[view] ?? []), ...left])]
    save()
  }

  await forceEnglish(page)
  const rand = Math.random().toString(36).slice(2, 8)
  const username = `qs_${rand}`
  const res = await page.request.post('/api/auth/register', { data: { email: `${username}@example.com`, username, password: PASSWORD } })
  expect(res.status()).toBe(201)
  const reg = await res.json() as { user?: { id?: string }; id?: string }
  const userId = reg.user?.id ?? reg.id ?? 'unknown'
  let photoN = 0
  await page.route('**/api/quests/photo-upload-url', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedUrl: 'http://localhost:5300/__fake-upload', path: `${userId}/e2e-${++photoN}.jpg` }) }))
  await page.route('**/__fake-upload', (route) => route.fulfill({ status: 200, body: '' }))
  await page.goto('/login')
  await page.locator('form input').nth(0).fill(username)
  await page.locator('form input').nth(1).fill(PASSWORD)
  await page.locator('form button[type="submit"]').click()
  await expect(page).toHaveURL(/\/mbti$/, { timeout: 30_000 })
  await skipTours(page, 2000)
  await page.locator('.mbti-select-card').first().click()
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 30_000 })
  await skipTours(page, 12_000)
  await assertEnglish(page)
  // เช็คอินอารมณ์ก่อน (ปลดเควสสายจิตใจ) — มีโน้ต → สร้างโพสอิท
  await page.locator('[data-tour="home-mood"]').first().click().catch(() => {})
  await skipTours(page, 3000)
  await page.locator('.mood-checkin-textarea').fill('feeling okay today').catch(() => {})
  await page.locator('.mood-checkin-mood-btn').first().click({ timeout: 8000 }).catch(() => {})
  await page.locator('.mood-checkin-submit-btn').click({ timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(2000)
  await record('mood check-in result')
  moodOnServer['after check-in'] = await countMood()
  // ทุกคำตอบ /api/mood ที่หน้าเว็บได้รับหลังเช็คอิน (เวลา, สถานะ, จำนวน) — หาว่า todaysMoodEntry หายเพราะอะไร
  const moodResponses: string[] = []
  moodOnServer['page responses'] = moodResponses
  const t0 = Date.now()
  page.on('response', async (r) => {
    if (!/\/api\/mood/.test(r.url())) return
    const body = await r.json().catch(() => null) as { data?: unknown[] } | null
    moodResponses.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s ${r.request().method()} ${r.status()} ${new URL(r.url()).pathname} n=${body?.data?.length ?? '-'}`)
  })
  page.on('console', (m) => { if (m.type() === 'error') moodResponses.push(`console.error: ${m.text().slice(0, 140)}`) })
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200) }
  // นาฬิกาจำลอง (ติดตั้งหลังทัวร์หน้าแรก) — ยังเดินตามจริง แต่ fastForward ข้ามตัวจับเวลา 90 นาที/15 นาทีได้
  // [launch-run-5 J1] QSE_NO_CLOCK=1 → ไม่ติดตั้งนาฬิกาจำลอง: เควสเขียนบันทึก (ไดอารี่/ขอบคุณ) ใช้ AnimatePresence mode="wait"
  // ของ framer-motion ซึ่งค้างระหว่างเปลี่ยนขั้นเมื่อ rAF ถูกจำลอง (เห็นเป็นจอเปล่า) — เควสพวกนี้ไม่มีตัวจับเวลาให้ข้าม
  if (!process.env.QSE_NO_CLOCK) await page.clock.install()

  const openTab = async (tab: number) => {
    await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
    await page.waitForTimeout(400)
    for (let i = 0; i < 2; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150) }
    await page.locator('[data-tour="nav-quests"] a').click()
    await skipTours(page, 3000)
    await page.locator('.quest-floating-menu button').nth(tab).click().catch(() => {})
    await skipTours(page, 2500)
  }

  // นับแท็บตอนเมนูเปิด (กดหมวดแล้วเมนูจะปิด)
  await page.locator('[data-tour="nav-quests"] a').click()
  await skipTours(page, 3000)
  await page.screenshot({ path: `${SHOTS}/submit-en-${testInfo.project.name}-quests-page.png` }).catch(() => {})
  const tabCount = await page.locator('.quest-floating-menu button').count()
  expect(tabCount, 'quest tabs found').toBeGreaterThan(0)
  for (let tab = 0; tab < tabCount; tab++) {
    if (ONLY_TAB !== null && tab !== ONLY_TAB) continue
    await openTab(tab)
    // เควสเสริมของแท็บเรียนรู้อยู่ในแผงข้าง — เปิดแผงไว้ด้วย
    await page.locator('[data-tour="learning-side-toggle"]').click({ timeout: 1500 }).catch(() => {})
    const itemSel = '.quest-gate-view__row, .learning-quest-map__node, .learning-quest-map__side-item'
    const count = await page.locator(itemSel).count()
    for (let i = 0; i < count; i++) {
      if (ONLY_ITEMS && !ONLY_ITEMS.includes(i)) continue
      if (i > 0 || ONLY_ITEMS) {
        await openTab(tab)
        await page.locator('[data-tour="learning-side-toggle"]').click({ timeout: 1500 }).catch(() => {})
      }
      const item = page.locator(itemSel).nth(i)
      const name = (((await item.getAttribute('title').catch(() => null)) || (await item.innerText().catch(() => ''))) ?? '').replace(/\s+/g, ' ').slice(0, 40)
      const label = `tab ${tab} #${i} ${name}`
      if (await item.isDisabled().catch(() => true)) { reached[label] = 'locked'; continue }
      // [launch-run-5 J1] แถวล่างสุดอาจอยู่ใต้แถบเมนูล่าง (จอ 1280×720) — เลื่อนให้เห็นก่อน แล้วบันทึกว่าจุดกดมีอะไรบังไหม
      // แบบประเมิน 5 ข้อ "ครั้งแรก" (GameplayFrame) เด้งทับรายการเควสได้ — ปิดก่อน (ปุ่ม X = onDismiss) ไม่งั้นกดโดนปุ่มเริ่มตอบ
      const screeningClose = page.locator('.screening__close')
      if (await screeningClose.isVisible().catch(() => false)) { await screeningClose.click().catch(() => {}); await page.waitForTimeout(400) }
      // รายการเลื่อนได้และเว้นที่ให้แถบเมนูแล้ว (--gpf-safe-bottom) แต่ scrollIntoViewIfNeeded ถือว่าใต้แถบ "มองเห็น" → เลื่อนมากลางเอง
      await item.evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {})
      await page.waitForTimeout(300)
      const coveredBy = await item.evaluate((el) => {
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return top && !el.contains(top) ? `${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}` : null
      }).catch(() => null)
      if (coveredBy) blocked[label] = coveredBy
      await item.click({ force: true }).catch(() => {})
      await skipTours(page, 1500)
      await page.screenshot({ path: `${SHOTS}/submit-en-${testInfo.project.name}-t${tab}-${i}-open.png` }).catch(() => {})
      await record(`${label} · open`)
      reached[label] = 'opened'
      for (let step = 0; step < 18; step++) {
        if (await rewardVisible(page)) {
          await record(`${label} · reward`)
          reached[label] = 'reward'
          await page.screenshot({ path: `${SHOTS}/submit-en-${testInfo.project.name}-t${tab}-${i}-reward.png` }).catch(() => {})
          await page.locator('.reward-burst__ok, .chest-scroll button, .diary-scroll button').first().click({ timeout: 2000 }).catch(() => {})
          await page.waitForTimeout(800)
          await record(`${label} · after reward`)
          break
        }
        await fillVisibleFields(page)
        const fileInputs = page.locator('input[type="file"]')
        for (let k = 0; k < await fileInputs.count(); k++) {
          await fileInputs.nth(k).setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: JPEG }).catch(() => {})
        }
        await pickChoices(page)
        const clicked = await clickForward(page)
        // ข้ามตัวจับเวลา/แอนิเมชันด้วยนาฬิกาจำลอง
        await page.waitForTimeout(clicked ? 900 : 600)
        if (!clicked) await page.clock.fastForward('16:00').catch(() => {})
        await skipTours(page, 600)
        steps[label] = [...(steps[label] ?? []), clicked ? clicked.slice(0, 40) : '(no forward button)']
        await record(`${label} · step ${step}${clicked ? ` (${clicked.slice(0, 30)})` : ''}`)
        if (!clicked && step > 3) {
          await page.clock.fastForward('91:00').catch(() => {})
          // [launch-run-5 J1] รอได้ถึง 10 วิ (เดิม 1 วิ) — เควสเขียนบันทึกรอคำสะท้อน 1.2–2.1 วิ + แอนิเมชันพิมพ์ทีละตัว
          // ก่อนปุ่ม "Take the energy" จะโผล่ รอแค่ 1 วิทำให้เลิกก่อนถึงหน้ารางวัล
          let moved = false
          for (let w = 0; w < 10 && !moved; w++) {
            await page.waitForTimeout(1000)
            if (await rewardVisible(page)) { moved = true; break }
            const late = await clickForward(page)
            if (late) { moved = true; steps[label] = [...(steps[label] ?? []), `${late.slice(0, 40)} (after ${w + 1}s)`] }
          }
          if (!moved) break
        }
      }
      await page.screenshot({ path: `${SHOTS}/submit-en-${testInfo.project.name}-t${tab}-${i}-end.png` }).catch(() => {})
      moodOnServer[`${label} · end`] = await countMood()
      for (let k = 0; k < 3; k++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200) }
      await page.locator('.game-shell__close').click({ timeout: 1500 }).catch(() => {})
      await page.waitForTimeout(400)
      // ยืนยันออกกลางคัน (ถ้ามีถาม)
      await page.getByRole('button', { name: /leave|exit|quit/i }).first().click({ timeout: 1000 }).catch(() => {})
    }
  }

  // ── หน้าประวัติ/ย้อนหลัง ── (ข้ามเมื่อรันแยกส่วน ยกเว้นตั้ง QSE_HISTORY=1)
  if (ONLY_TAB === null || process.env.QSE_HISTORY) {
  await page.locator('[data-tour="nav-home"] a').click().catch(() => {})
  await skipTours(page, 1500)
  await page.locator('[data-tour="nav-profile"] a').click().catch(() => {})
  await skipTours(page, 2500)
  await record('profile')
  const historyButtons = page.locator('button:visible').filter({ hasText: /history|diary|voice|journal|post-it|gratitude/i })
  const hn = await historyButtons.count()
  for (let i = 0; i < hn; i++) {
    const b = historyButtons.nth(i)
    const text = ((await b.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 30)
    await b.click({ timeout: 2000 }).catch(() => {})
    await skipTours(page, 1200)
    await record(`history: ${text}`)
    // เปิดรายการแรก + แท็บ AI ถ้ามี
    const firstItem = page.locator('.journal-history__item, .voice-history__item, [class*="history__item"]').first()
    if (await firstItem.isVisible().catch(() => false)) {
      await firstItem.click().catch(() => {})
      await page.waitForTimeout(2500)
      await record(`history: ${text} · entry`)
      for (const tabName of [/original/i, /ai/i]) {
        await page.getByRole('tab', { name: tabName }).click({ timeout: 1500 }).catch(() => {})
        await page.waitForTimeout(2500)
        await record(`history: ${text} · entry tab ${tabName.source}`)
      }
    }
    for (let k = 0; k < 3; k++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200) }
  }
  }

  save()
  const total = Object.values(found).reduce((a, b) => a + b.length, 0)
  const rewards = Object.values(reached).filter((v) => v === 'reward').length
  console.log(`[quest-submit-en/${testInfo.project.name}] Thai strings left: ${total} · quests reaching reward: ${rewards}/${Object.keys(reached).length}`)
  if (!process.env.I18N_REPORT_ONLY) expect(found).toEqual({})
})
