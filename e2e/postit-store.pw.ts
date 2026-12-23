import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-10 R1] โพสอิทเก็บเข้าคลังแล้วติดกลับได้ (โหมดทดลอง · 360px · ไทย/อังกฤษ)
    ติดบนต้นไม้ → แตะอ่าน → เก็บเข้าคลัง (หายจากต้นไม้ ไม่ถูกลบ) → โปรไฟล์ → คลังไอเทม → ติดบนต้นไม้
    → กลับหน้าแรก โพสอิทอยู่ตำแหน่งเดิม · ลบถาวรต้องยืนยันอีกชั้น
    [launch-run-11 L0a] + เพดาน 50 ใบ: คลังแสดง 50/50 และติดของเก่ากลับไม่ได้ ขึ้น "คลังเต็ม" (ไทย/อังกฤษ)
    ตัวแปร: PS_OUT (ค่าเริ่ม ../launch-run-11) · ภาพรอบ 10 ขึ้นต้น r10-r1- รอบ 11 ขึ้นต้น r11-l0a- */

const OUT = process.env.PS_OUT ?? '../launch-run-11'
const NOTE = { id: 'r10-postit-1', content: 'วันนี้ใจดีกับตัวเอง 🌱', color: '#C8E6C9', positionX: 28, positionY: 34 }

async function skipTours(page: Page, ms: number, esc = true) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const b = page.locator('.bloom-tour__skip')
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(300)
  }
  if (esc) for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
}

async function setup(page: Page, lang: 'th' | 'en', dark: boolean) {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.addInitScript(() => { localStorage.setItem('bloom:data-version', 'user-test-2026-10-06') })
  await page.goto('/login')
  await page.getByTestId('demo-start').click()
  await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
  await skipTours(page, 8000)
  await page.evaluate(({ note, lang, dark }) => {
    const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
    db.postIts = [{ ...note, isPinned: false, storedAt: null, userId: db.user.id, createdAt: new Date(Date.now() - 86_400_000).toISOString() }]
    sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
    for (const store of [localStorage, sessionStorage]) {
      const s = JSON.parse(store.getItem('bloom:settings') || '{}'); s.darkMode = dark; store.setItem('bloom:settings', JSON.stringify(s))
      store.setItem('bloom:language', JSON.stringify(lang))
    }
  }, { note: NOTE, lang, dark })
  await page.reload()
  await skipTours(page, 8000)
}

const noteOnTree = (page: Page) => page.locator('.postit-layer__note')
const centre = async (page: Page) => {
  const box = await noteOnTree(page).first().boundingBox()
  const vp = page.viewportSize()!
  return box ? { x: +(((box.x + box.width / 2) / vp.width) * 100).toFixed(1), y: +(((box.y + box.height / 2) / vp.height) * 100).toFixed(1) } : null
}
const dbNote = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}').postIts?.[0] ?? null)

for (const lang of ['th', 'en'] as const) {
  for (const dark of [false, true]) {
    const theme = dark ? 'dark' : 'light'
    test(`post-it store → inventory → re-pin · 360 ${lang} ${theme}`, async ({ page }) => {
      test.setTimeout(3 * 60_000)
      mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
      await setup(page, lang, dark)
      const L = lang === 'th'
        ? { store: 'เก็บเข้าคลัง', title: 'โพสอิทที่เก็บไว้', pin: 'ติดบนต้นไม้', pinned: 'ติดกลับบนต้นไม้แล้ว' }
        : { store: 'Store', title: 'Stored post-its', pin: 'Pin on tree', pinned: 'Pinned back on your tree' }

      await expect(noteOnTree(page)).toHaveCount(1, { timeout: 15_000 })
      const before = await centre(page)
      await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r1-postit-1-on-tree-${lang}-${theme}.png` })

      // แตะอ่าน → เก็บเข้าคลัง
      await noteOnTree(page).first().click({ timeout: 5000 })
      await page.getByRole('button', { name: L.store, exact: true }).click({ timeout: 5000 })
      await expect(noteOnTree(page)).toHaveCount(0, { timeout: 5000 })
      await expect.poll(async () => (await dbNote(page))?.storedAt ?? null, { timeout: 5000 }).not.toBeNull()
      const stored = await dbNote(page)
      expect(stored, 'เก็บแล้วต้องไม่ถูกลบ').not.toBeNull()
      expect(stored.storedAt).toEqual(expect.any(String))
      expect(stored).toMatchObject({ content: NOTE.content, color: NOTE.color, positionX: NOTE.positionX, positionY: NOTE.positionY })

      // โปรไฟล์ → คลังไอเทม → โพสอิทที่เก็บไว้
      await page.locator('[data-tour="nav-profile"] button, [data-tour="nav-profile"] a, [data-tour="nav-profile"]').first().click({ timeout: 5000 })
      await skipTours(page, 3000, false) // ห้ามกด Escape — จะปิดหน้าโปรไฟล์
      const section = page.locator('.stored-postits')
      await section.scrollIntoViewIfNeeded({ timeout: 10_000 })
      await expect(section).toContainText(L.title)
      await expect(page.getByTestId('stored-postit')).toHaveCount(1)
      await expect(page.getByTestId('stored-postit')).toContainText(NOTE.content)
      // ช่องโพสอิทต้องอยู่ในจอ 360 ไม่ล้นแนวนอน
      const tile = await page.getByTestId('stored-postit').boundingBox()
      expect(tile && tile.x >= 0 && tile.x + tile.width <= 360).toBe(true)
      await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r1-postit-2-inventory-${lang}-${theme}.png` })

      await page.getByTestId('stored-postit').click({ timeout: 5000 })
      await expect(page.getByTestId('stored-postit-pin')).toHaveText(L.pin)
      await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r1-postit-3-dialog-${lang}-${theme}.png` })
      await page.getByTestId('stored-postit-pin').click({ timeout: 5000 })
      await expect(page.locator('.stored-postits__notice')).toHaveText(L.pinned, { timeout: 5000 })
      await expect.poll(async () => (await dbNote(page))?.storedAt, { timeout: 5000 }).toBeNull()

      // กลับหน้าแรก → โพสอิทอยู่ที่เดิม
      await page.keyboard.press('Escape')
      await page.locator('[data-tour="nav-home"]').first().click({ timeout: 5000 }).catch(() => {})
      await expect(noteOnTree(page)).toHaveCount(1, { timeout: 10_000 })
      await page.waitForTimeout(900)
      const after = await centre(page)
      await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r1-postit-4-repinned-${lang}-${theme}.png` })
      expect(before && after).toBeTruthy()
      expect(Math.abs(after!.x - before!.x)).toBeLessThan(2)
      expect(Math.abs(after!.y - before!.y)).toBeLessThan(2)

      // หลังรีเฟรชยังอยู่บนต้นไม้ (สถานะเก็บ/ติดกลับบันทึกจริง)
      await page.reload()
      await skipTours(page, 6000)
      await expect(noteOnTree(page)).toHaveCount(1, { timeout: 15_000 })
      writeFileSync(`${OUT}/r10-r1-postit-store-${lang}-${theme}.json`, JSON.stringify({ before, after, stored }, null, 2))
    })
  }
}

test('delete from the inventory needs a second confirmation · 360 th', async ({ page }) => {
  test.setTimeout(2 * 60_000)
  await setup(page, 'th', false)
  await noteOnTree(page).first().click({ timeout: 10_000 })
  await page.getByRole('button', { name: 'เก็บเข้าคลัง', exact: true }).click({ timeout: 5000 })
  await page.locator('[data-tour="nav-profile"] button, [data-tour="nav-profile"] a, [data-tour="nav-profile"]').first().click({ timeout: 5000 })
  await skipTours(page, 3000, false) // ห้ามกด Escape — จะปิดหน้าโปรไฟล์
  await page.getByTestId('stored-postit').click({ timeout: 10_000 })
  await page.getByTestId('stored-postit-delete').click()
  expect(await dbNote(page), 'ยังไม่ยืนยัน = ยังไม่ลบ').not.toBeNull()
  await expect(page.getByRole('alert')).toContainText('ลบแล้วกู้คืนไม่ได้')
  await page.screenshot({ path: `${OUT}/qa-screenshots/r10-r1-postit-5-confirm-delete-th-light.png` })
  await page.getByTestId('stored-postit-delete-confirm').click()
  await expect(page.getByTestId('stored-postit')).toHaveCount(0, { timeout: 5000 })
  expect(await dbNote(page)).toBeNull()
})

for (const lang of ['th', 'en'] as const) {
  test(`post-it limit 50 → inventory full message · 360 ${lang}`, async ({ page }) => {
    test.setTimeout(2 * 60_000)
    mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
    await setup(page, lang, false)
    await page.evaluate(() => {
      const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
      const now = Date.now()
      db.postIts = Array.from({ length: 50 }, (_, i) => ({
        id: `r11-n${i}`, content: `โน้ต ${i}`, color: '#FFF59D', positionX: 30 + (i % 5) * 8, positionY: 30, isPinned: false,
        storedAt: i === 0 ? null : new Date(now - i * 60_000).toISOString(), userId: db.user.id, createdAt: new Date(now - 86_400_000).toISOString(),
      }))
      sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
      const legacy = JSON.stringify([{ id: 'legacy-1', content: 'ของเก่าในเครื่อง', color: '#F8BBD0', createdAt: null, savedAt: new Date(now - 3 * 86_400_000).toISOString() }])
      for (const store of [localStorage, sessionStorage]) store.setItem(`bloom.postitArchive.${db.user.id}`, legacy)
    })
    await page.reload()
    await skipTours(page, 6000)
    await page.locator('[data-tour="nav-profile"] button, [data-tour="nav-profile"] a, [data-tour="nav-profile"]').first().click({ timeout: 5000 })
    await skipTours(page, 3000, false)
    const usage = page.getByTestId('postit-usage')
    await usage.scrollIntoViewIfNeeded({ timeout: 10_000 })
    await expect(usage).toHaveText(lang === 'th' ? 'ใช้ไป 50/50 ใบ' : '50/50 used')
    await page.getByTestId('stored-postit').filter({ hasText: 'ของเก่าในเครื่อง' }).click({ timeout: 5000 })
    await page.getByTestId('stored-postit-pin').click({ timeout: 5000 })
    await expect(page.locator('.stored-postits__notice')).toHaveText(
      lang === 'th' ? 'คลังเต็ม ลบสักใบก่อนจึงจะติดใบนี้ได้' : 'Inventory full. Delete one before pinning this one.', { timeout: 5000 })
    // ไม่มีอะไรถูกลบ: ยังมี 50 ใบในฐานจำลอง และของเก่ายังอยู่
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}').postIts.length)).toBe(50)
    await expect(page.getByTestId('stored-postit').filter({ hasText: 'ของเก่าในเครื่อง' })).toHaveCount(1)
    await page.screenshot({ path: `${OUT}/qa-screenshots/r11-l0a-postit-full-${lang}.png` })
  })
}
