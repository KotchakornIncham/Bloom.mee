import { test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

/*  [launch-run-8 P3] สแกนหน้าหลักที่จอ 320/360/390 × TH/EN (mock) หา
      - ข้อความที่ถูกตัดด้วย "…" (text-overflow: ellipsis หรือ line-clamp แล้ว scrollWidth/Height เกินกล่อง)
      - องค์ประกอบที่ล้นจอด้านข้าง (ไม่มีพ่อแม่ตัวไหนตัด overflow ไว้)
    ตั้งค่าบัญชีทดลองให้ "ตัวเลขยาว" (เหรียญ 1,234,567 · วัน 365 · ESFP Lv.12) เพื่อเค้นจุดที่ตัวเลขยาวแล้วพัง
    ตัวแปร: TS_OUT (ค่าเริ่ม ../launch-run-8) · TS_VP (เช่น 320) · TS_TAG · ไม่ล้มเมื่อพบ (บันทึกเป็นรายการ) */

const OUT = process.env.TS_OUT ?? '../launch-run-8'
const TAG = process.env.TS_TAG ?? 'scan'
const VPS = (process.env.TS_VP ?? '320,360,390').split(',').map(Number)
const LANGS = (process.env.TS_LANG ?? 'th,en').split(',') as ('th' | 'en')[]

async function skip(page: Page, ms = 1500) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const btn = page.locator('.bloom-tour').getByRole('button', { name: /^(ข้าม|Skip)$/ })
    if (await btn.isVisible().catch(() => false)) { await btn.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(250); continue }
    await page.waitForTimeout(250)
  }
}
async function escape(page: Page, n = 3) {
  for (let i = 0; i < n; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120) }
}
async function goHome(page: Page) {
  await escape(page)
  await page.locator('[data-tour="nav-home"] a').click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(500)
  await skip(page, 800)
}

type Found = { truncated: string[]; overflow: string[]; squeezed: string[]; iconBleed: string[]; pageScroll: number }

async function scan(page: Page): Promise<Found> {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const truncated = new Set<string>()
    const overflow = new Set<string>()
    // รูปไอคอน PNG ในปุ่มลอย (.game-icon-btn) ตั้งใจให้ใหญ่กว่าปุ่ม ~20% เพื่อชดเชยขอบโปร่งใส → แยกนับ ไม่ปนกับล้นจอจริง
    const iconBleed = new Set<string>()
    // ข้อความถูกบีบเป็นคอลัมน์แคบ (<80px แต่สูงเกิน 3 บรรทัด → คำละบรรทัด) เช่น การ์ดความสำเร็จที่ 320px
    const squeezed = new Set<string>()
    const label = (el: Element) => {
      const host = el.parentElement?.closest('[class]')
      const where = host ? ` in ${host.tagName.toLowerCase()}.${[...host.classList].slice(0, 2).join('.')}${host.getAttribute('data-tour') ? `[${host.getAttribute('data-tour')}]` : ''}` : ''
      return `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 2).join('.')} "${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}"${where}`
    }
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight
    }
    const clippedByAncestor = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p)
        if (s.overflowX !== 'visible' || s.overflow !== 'visible') return true
        if (s.position === 'fixed') return false
      }
      return false
    }
    // [ประหยัดหน่วยความจำ/เวลา] ดูขนาดกล่องก่อน (ถูก) แล้วค่อยอ่านสไตล์เฉพาะตัวที่มีข้อความหรือล้นจอ
    let outsideChecked = 0
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*')).slice(0, 6000)) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= innerHeight) continue
      const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim())
      const outside = r.right > vw + 1 || r.left < -1
      if (!hasText && !outside) continue
      if (!visible(el) || el.closest('[aria-hidden="true"], .bloom-tour, [data-user-content]')) continue
      // ถูกหน้าอื่นบังอยู่ (เช่น ไอคอนหน้าแรกใต้หน้าร้านค้า) → ไม่นับ: ดูจุดกลางส่วนที่อยู่ในจอ
      const cx = Math.min(Math.max((Math.max(r.left, 0) + Math.min(r.right, vw)) / 2, 0), vw - 1)
      const cy = Math.min(Math.max((Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2, 0), innerHeight - 1)
      const top = document.elementFromPoint(cx, cy)
      const hit = getComputedStyle(el).pointerEvents === 'none' ? (el.closest('button, a, [role="button"]') ?? el) : el
      if (top && top !== hit && !hit.contains(top) && !top.contains(hit)) continue
      if (hasText) {
        const s = getComputedStyle(el)
        if (s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) truncated.add(`${label(el)} ${el.scrollWidth}>${el.clientWidth}`)
        if (s.webkitLineClamp && s.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 2) truncated.add(`${label(el)} (line-clamp)`)
        const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.4
        if (r.width < 80 && r.height > lh * 3.2 && (el.textContent ?? '').trim().length > 12) squeezed.add(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`)
      }
      // จำกัดจำนวนตัวที่ไล่หาพ่อแม่ (หน้าร้านค้ามีรายการนอกจอหลายร้อยตัวในแถบเลื่อน → เดิมช้าหลายนาที)
      if (outside && el.tagName === 'IMG' && el.closest('.game-icon-btn')) { iconBleed.add(`${label(el)} ${Math.round(r.left)}..${Math.round(r.right)}/${vw}`); continue }
      if (outside && outsideChecked++ < 80 && !clippedByAncestor(el)) overflow.add(`${label(el)} ${Math.round(r.left)}..${Math.round(r.right)}/${vw}`)
    }
    return { truncated: [...truncated], overflow: [...overflow].slice(0, 15), squeezed: [...squeezed].slice(0, 15), iconBleed: [...iconBleed], pageScroll: document.documentElement.scrollWidth - vw }
  })
}

// แบ่งเป็นชุดเล็ก (เครื่องหน่วยความจำต่ำ: หน้าเดียวไล่ 11 หน้าจอแล้วแท็บถูกปิดกลางทาง) — แต่ละชุดเปิดหน้าใหม่
const PARTS = ['a', 'b', 'c', 'd'] as const
const ONLY_PART = process.env.TS_PART

for (const vp of VPS) {
  for (const lang of LANGS) {
    for (const part of PARTS) {
      if (ONLY_PART && !ONLY_PART.split(',').includes(part)) continue
      const name = `${vp}-${lang}`
      test(`P3 truncation/overflow scan ${name} part ${part}`, async ({ page }) => {
        test.setTimeout(4 * 60_000)
        mkdirSync(`${OUT}/qa-screenshots`, { recursive: true })
        await page.setViewportSize({ width: vp, height: 740 })
        await page.addInitScript((l) => {
          localStorage.setItem('bloom:data-version', 'user-test-2026-10-06')
          localStorage.setItem('bloom:language', JSON.stringify(l))
          try { sessionStorage.setItem('bloom:language', JSON.stringify(l)) } catch { /* storage ปิด */ }
        }, lang)
        await page.goto('/login')
        await page.getByTestId('demo-start').click()
        await skip(page, 3000)
        await page.locator('.mbti-select-card').first().click({ timeout: 20_000 }).catch(() => {})
        await skip(page, 8000)
        await page.evaluate(() => {
          const db = JSON.parse(sessionStorage.getItem('bloom:mock-db') || '{}')
          db.user = { ...db.user, coins: 1234567, streak: 365, mbtiType: 'ESFP', level: 12 }
          sessionStorage.setItem('bloom:mock-db', JSON.stringify(db))
        })
        await page.reload()
        await skip(page, 9000)
        await escape(page)

        const results: Record<string, Found> = {}
        const check = async (label: string) => {
          await page.waitForTimeout(700)
          const f = await scan(page)
          results[label] = f
          writeFileSync(`${OUT}/p3-scan-${TAG}-${name}-${part}.json`, JSON.stringify(results, null, 2))
          const n = f.truncated.length + f.overflow.length + f.squeezed.length + (f.pageScroll > 1 ? 1 : 0)
          console.log(`[P3] ${name} ${label}: truncated ${f.truncated.length}, overflow ${f.overflow.length}, squeezed ${f.squeezed.length}, page-scroll ${f.pageScroll}${n ? ' → ' + [...f.truncated, ...f.overflow, ...f.squeezed].slice(0, 4).join(' | ') : ''}`)
          if (n || process.env.TS_SHOT) await page.screenshot({ path: `${OUT}/qa-screenshots/p3-${TAG}-${name}-${label.replace(/[^\w-]+/g, '_')}.png` }).catch(() => {})
        }

        if (part === 'a') {
          await check('home')
          for (const [sel, label] of [['[data-tour="home-friends"]', 'friends'], ['[data-tour="home-tree-info"]', 'tree-info'], ['[data-tour="home-settings"]', 'settings']] as const) {
            await page.locator(sel).first().click({ timeout: 5000 }).catch(() => {})
            await skip(page, 1500)
            await check(label)
            await goHome(page)
          }
        }
        if (part === 'b') {
          for (const [nav, label] of [['nav-shop', 'shop'], ['nav-profile', 'profile'], ['nav-story', 'story-feed']] as const) {
            await page.locator(`[data-tour="${nav}"] a`).click({ timeout: 5000 }).catch(() => {})
            await skip(page, 1500)
            await check(label)
            await goHome(page)
          }
        }
        if (part === 'd') {
          // หน้าโปรไฟล์ทั้งหน้า (ป้ายแท็ก/ตราสัญลักษณ์/คลังไอเทม อยู่ด้านล่าง) — เลื่อนทีละ ~1 จอ
          await page.locator('[data-tour="nav-profile"] a').click({ timeout: 5000 }).catch(() => {})
          await skip(page, 2000)
          // ทัวร์เลื่อนหน้าลงไปที่คลังไอเทม → กลับขึ้นบนสุดก่อน (ป้ายแท็กอยู่ส่วนหัว)
          await page.evaluate(() => {
            for (const e of Array.from(document.querySelectorAll<HTMLElement>('*'))) if (e.scrollTop > 0) e.scrollTop = 0
          })
          await page.waitForTimeout(500)
          for (let step = 0; step < 10; step++) {
            await check(`profile-scroll${step}`)
            const moved = await page.evaluate(() => {
              // กล่องเลื่อนที่อยู่ใต้กลางจอจริง (ไม่ใช่หน้าแรกที่ถูกบังอยู่ข้างหลัง)
              let sc: HTMLElement | null = document.elementFromPoint(innerWidth / 2, innerHeight / 2) as HTMLElement | null
              while (sc && !(sc.scrollHeight > sc.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
              if (!sc) return false
              const before = sc.scrollTop
              sc.scrollTop += sc.clientHeight * 0.8
              return sc.scrollTop > before
            })
            if (!moved) break
          }
        }
        if (part === 'c') {
          // กระดานจัดอันดับข้างจอ (กางอยู่แล้วบนจอแคบเมื่อกดปุ่ม ›)
          await page.getByRole('button', { name: /^(กางกระดานจัดอันดับ|Show leaderboard)$/ }).first().click({ timeout: 5000 }).catch(() => {})
          await skip(page, 1500)
          await check('leaderboard')
          await goHome(page)
          for (let tab = 0; tab < 3; tab++) {
            await page.locator('[data-tour="nav-quests"] a').click({ timeout: 5000 }).catch(() => {})
            await skip(page, 1200)
            await page.locator('.quest-floating-menu button').nth(tab).click({ timeout: 5000 }).catch(() => {})
            await skip(page, 1500)
            const screeningSkip = page.getByRole('button', { name: /^(Skip for now|ขอข้ามไว้ก่อน)$/ })
            if (await screeningSkip.isVisible().catch(() => false)) { await screeningSkip.click({ timeout: 5000 }).catch(() => {}); await skip(page, 1000) }
            await check(`quests-tab${tab}`)
            await goHome(page)
          }
        }
      })
    }
  }
}
