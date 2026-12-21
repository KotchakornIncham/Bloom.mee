import { expect, test, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'

/*  [launch-run-4 H2] รูปในโพสต์ต้องอยู่กึ่งกลาง ไม่ถูกครอป (object-fit: contain) และไม่สูงเกิน 80vh
    ทั้งในฟีด, โปรไฟล์ตัวเอง, โปรไฟล์คนอื่น, รายการโพสต์ไม่ระบุตัวตน · desktop และมือถือ 360
    โหมดทดลอง: ใส่โพสต์รูปสูงมาก/กว้างมาก (สร้างจาก canvas) ลง bloom:mock-db แล้ววัดจริงในเบราว์เซอร์ */

// [launch-run-7] เลือกโฟลเดอร์ผลได้ ไม่ทับหลักฐานรอบก่อน (ค่าเริ่มต้นคงเดิม)
const PI_OUT = process.env.POST_IMAGES_OUT ?? '../launch-run-4'
const SHOTS = `${PI_OUT}/qa-screenshots`
const DEVICES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, isMobile: false },
  { name: 'phone-360', viewport: { width: 360, height: 740 }, isMobile: true },
] as const

async function skipTour(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour__skip').or(page.getByRole('alertdialog').getByRole('button', { name: /^(ข้าม|Skip)$/ })).first()
    if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}

/** ใส่โพสต์ทดสอบ 3 อัน: ของฉัน (รูปสูง+กว้าง), ไม่ระบุตัวตน (รูปกว้าง), ของ p3 (รูปสูง) */
async function seedPosts(page: Page) {
  await page.evaluate(() => {
    const img = (w: number, h: number, color: string) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h
      const g = c.getContext('2d')!; g.fillStyle = color; g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'; g.fillRect(w / 2 - 6, 0, 12, h); g.fillRect(0, h / 2 - 6, w, 12)
      return c.toDataURL('image/png')
    }
    const tall = img(300, 1200, '#2e7d32'); const wide = img(1200, 300, '#1565c0')
    for (const store of [sessionStorage, localStorage]) {
      const raw = store.getItem('bloom:mock-db'); if (!raw) continue
      const db = JSON.parse(raw)
      const me = db.user
      const base = { likedBy: [], likeCount: 0, likedByMe: false, comments: [], repostedByMe: false, repostCount: 0, createdAt: new Date().toISOString() }
      const mine = [
        { ...base, id: 'h2-mine', userId: me.id, authorName: me.username, content: 'H2 tall+wide', imageUrl: tall, imageUrls: [tall, wide], isAnonymous: false },
        { ...base, id: 'h2-anon', userId: me.id, authorName: me.username, content: 'H2 anonymous wide', imageUrl: wide, imageUrls: [wide], isAnonymous: true },
        { ...base, id: 'h2-p3', userId: 'p3', authorName: 'พงศ์พล', content: 'H2 other tall', imageUrl: tall, imageUrls: [tall], isAnonymous: false },
      ]
      db.posts = [...mine, ...(db.posts ?? []).filter((p: { id: string }) => !p.id.startsWith('h2-'))]
      if (db.activeAccountId && db.profiles?.[db.activeAccountId]) db.profiles[db.activeAccountId].posts = db.posts
      store.setItem('bloom:mock-db', JSON.stringify(db))
    }
  })
}

type Measure = { where: string; n: number; leftGap: number; rightGap: number; topGap: number; bottomGap: number; fit: string; slideH: number; maxH: number; cardOffset: number; cropped: boolean }

async function measure(page: Page, where: string): Promise<Measure[]> {
  // รอให้แอนิเมชันเปิดหน้า (scale/slide) จบ: ตำแหน่งกรอบรูปทุกอันต้องนิ่ง 2 รอบติด (สูงสุด ~4 วินาที)
  // รอบแรกวัดตอนหน้ากำลังขยาย → ได้กรอบ 512px แทน 940px และฟ้องผิดว่ารูปไม่อยู่กลาง
  let prev = ''
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(250)
    const now = await page.evaluate(() => [...document.querySelectorAll('.story-carousel__slide')].map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.width)},${Math.round(r.height)}` }).join('|'))
    if (now === prev && now) break
    prev = now
  }
  return page.evaluate((where) => {
    const out: Measure[] = []
    document.querySelectorAll<HTMLImageElement>('.story-carousel__img').forEach((im, n) => {
      const slide = im.closest('.story-carousel__slide') as HTMLElement | null
      const card = im.closest('.story-post-card') as HTMLElement | null
      if (!slide || !card || !im.naturalWidth) return
      const s = slide.getBoundingClientRect()
      const track = (slide.parentElement ?? slide).getBoundingClientRect()
      // สไลด์ที่เลื่อนออกนอกช่องดูของ carousel (รูปที่ 2+ ที่ยังไม่ได้ปัดไป) ไม่นับ
      if (s.width === 0 || s.right <= track.left + 1 || s.left >= track.right - 1) return
      const c = card.getBoundingClientRect()
      const fit = getComputedStyle(im).objectFit
      const scale = Math.min(s.width / im.naturalWidth, s.height / im.naturalHeight)
      const dw = im.naturalWidth * scale, dh = im.naturalHeight * scale
      const r = im.getBoundingClientRect()
      const left = r.left + (r.width - dw) / 2 - s.left, top = r.top + (r.height - dh) / 2 - s.top
      out.push({
        where, n, fit,
        leftGap: Math.round(left), rightGap: Math.round(s.width - dw - left),
        topGap: Math.round(top), bottomGap: Math.round(s.height - dh - top),
        slideH: Math.round(s.height), maxH: Math.round(window.innerHeight * 0.8),
        cardOffset: Math.round((s.left + s.width / 2) - (c.left + c.width / 2)),
        cropped: fit === 'cover' || fit === 'fill' || fit === 'none',
      })
    })
    return out
  }, where)
}

for (const device of DEVICES) {
  test.describe(`post images ${device.name}`, () => {
    test.use({ viewport: device.viewport, isMobile: device.isMobile, hasTouch: device.isMobile, actionTimeout: 8000 })
    test(`images are centered, uncropped and capped at 80vh · ${device.name}`, async ({ page }) => {
      test.setTimeout(4 * 60_000)
      await page.addInitScript(() => localStorage.setItem('bloom:data-version', 'user-test-2026-10-06'))
      await page.goto('/login')
      await page.getByRole('button', { name: /ลองเล่นแบบทดลอง|Try the demo|demo/i }).first().click()
      await skipTour(page, 4000)
      await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 })
      await skipTour(page, 4000)
      await seedPosts(page)
      await page.reload()
      await skipTour(page, 2500)

      const all: Measure[] = []
      const shot = (label: string) => page.screenshot({ path: `${SHOTS}/h2-${label}-${device.name}.png` }).catch(() => {})
      const menu = async (label: RegExp) => {
        const grid = page.locator('.story-sidebar .story-grid-btn', { hasText: label }).first()
        const onScreen = await grid.evaluate((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth }).catch(() => false)
        if (!onScreen) await page.getByRole('button', { name: /^(เมนู|Menu)$/ }).first().click().catch(() => {})
        await grid.click()
        await skipTour(page, 1200)
      }

      await page.locator('[data-tour="nav-story"] a').click()
      await skipTour(page, 2000)
      const feedCard = page.locator('.story-post-card', { hasText: 'H2 tall+wide' }).first()
      await feedCard.scrollIntoViewIfNeeded()
      all.push(...await measure(page, 'feed'))
      await shot('feed')

      await menu(/^(โพสต์ปิดโปรไฟล์|Anonymous)/)
      await page.locator('.story-post-card', { hasText: 'H2 anonymous wide' }).first().scrollIntoViewIfNeeded().catch(() => {})
      all.push(...await measure(page, 'anonymous'))
      await shot('anonymous')
      await page.locator('.story-subpage__back').first().click().catch(() => {})
      await skipTour(page, 800)

      const other = page.locator('.story-post-card', { hasText: 'H2 other tall' }).first()
      await other.scrollIntoViewIfNeeded()
      await other.locator('.story-avatar--clickable').click()
      await skipTour(page, 1200)
      await page.locator('.story-post-card', { hasText: 'H2 other tall' }).first().scrollIntoViewIfNeeded().catch(() => {})
      all.push(...await measure(page, 'other-profile'))
      await shot('other-profile')
      await page.locator('.story-subpage__back').first().click().catch(() => {})
      await skipTour(page, 800)

      // โปรไฟล์ตัวเอง: กดรูปผู้เขียนบนโพสต์ของตัวเอง (ไม่มีปุ่มในเมนูสตอรี่)
      const mine = page.locator('.story-post-card', { hasText: 'H2 tall+wide' }).first()
      await mine.scrollIntoViewIfNeeded()
      await mine.locator('.story-avatar--clickable').click()
      await skipTour(page, 1200)
      await page.locator('.story-post-card', { hasText: 'H2 tall+wide' }).first().scrollIntoViewIfNeeded().catch(() => {})
      all.push(...await measure(page, 'my-profile'))
      await shot('my-profile')

      writeFileSync(`${PI_OUT}/h2-post-images-${device.name}.json`, JSON.stringify(all, null, 2))
      const where = [...new Set(all.map((m) => m.where))]
      console.log(`[H2] ${device.name}: measured ${all.length} images in ${where.join(', ')}`)
      const bad = all.filter((m) => m.cropped || Math.abs(m.leftGap - m.rightGap) > 2 || Math.abs(m.topGap - m.bottomGap) > 2 || m.slideH > m.maxH + 1 || Math.abs(m.cardOffset) > 2 || m.leftGap < -1 || m.topGap < -1)
      for (const b of bad) console.log(`[H2] bad ${JSON.stringify(b)}`)
      expect(where.sort(), 'all places measured').toEqual(['anonymous', 'feed', 'my-profile', 'other-profile'])
      expect(bad).toEqual([])
    })
  })
}
