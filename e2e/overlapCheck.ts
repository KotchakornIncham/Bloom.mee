import type { Page } from '@playwright/test'

/*  [launch-run-4 H5] ตัวตรวจแถบ fixed บังเนื้อหา (ไม่ใช้ dependency เพิ่ม)
    1) เลื่อนทุกกล่องที่เลื่อนได้ + หน้าเว็บ ไปจนสุดท้าย
    2) ทุกองค์ประกอบที่กดได้/ช่องกรอกที่มองเห็นและอยู่ในจอ: ใช้ document.elementFromPoint ที่จุดกลาง
       ถ้าจุดนั้นเป็นของกล่อง position:fixed/sticky อื่น (ไม่ใช่ตัวมันหรือกล่องที่มันอยู่ข้างใน) = ถูกบัง
    3) กล่อง fixed ขนาดแถบ (สูงไม่เกิน 35% ของจอ) ที่กดได้ ห้ามซ้อนกันเอง
    องค์ประกอบที่ตั้งใจให้อยู่ใต้ modal/overlay เต็มจอ (กล่อง fixed ที่ใหญ่กว่า 60% ของจอ) ไม่นับ */

export interface OverlapIssue { kind: 'covered' | 'bars-overlap'; target: string; by: string; rect: string }

export async function findOverlaps(page: Page): Promise<OverlapIssue[]> {
  // เลื่อนจนสุด (หลายรอบ เผื่อเนื้อหาโหลดเพิ่ม)
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
        const cs = getComputedStyle(el)
        if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) el.scrollTop = el.scrollHeight
      }
      window.scrollTo(0, document.documentElement.scrollHeight)
    })
    await page.waitForTimeout(250)
  }
  return page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const describe = (el: Element) => {
      const h = el as HTMLElement
      const cls = typeof h.className === 'string' ? h.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
      const text = (h.innerText || h.getAttribute('aria-label') || h.getAttribute('placeholder') || h.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 30)
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${text ? ` "${text}"` : ''}`
    }
    const fixedAncestor = (el: Element | null): HTMLElement | null => {
      for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) {
        const p = getComputedStyle(n).position
        if (p === 'fixed' || p === 'sticky') return n
      }
      return null
    }
    const isBigOverlay = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return r.width * r.height > vw * vh * 0.6
    }
    const visible = (el: HTMLElement) => {
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
      const r = el.getBoundingClientRect()
      return r.width >= 4 && r.height >= 4
    }
    const issues: { kind: 'covered' | 'bars-overlap'; target: string; by: string; rect: string }[] = []
    const seen = new Set<string>()

    const interactive = Array.from(document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), textarea, select, [role=button], [role=tab], [role=switch]'))
    for (const el of interactive) {
      if (!visible(el) || (el as HTMLButtonElement).disabled) continue
      if (el.closest('[aria-hidden="true"], .bloom-tour')) continue
      const r = el.getBoundingClientRect()
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      if (cx < 0 || cx > vw || cy < 0 || cy > vh) continue // นอกจอหลังเลื่อนสุดแล้ว (เช่น เมนูที่ซ่อนข้างจอ)
      const hit = document.elementFromPoint(cx, cy)
      if (!hit || el === hit || el.contains(hit) || hit.contains(el)) continue
      const hitFixed = fixedAncestor(hit)
      if (!hitFixed || hitFixed.contains(el) || isBigOverlay(hitFixed)) continue
      const ownFixed = fixedAncestor(el)
      if (ownFixed && hitFixed.contains(ownFixed)) continue
      const key = `${describe(el)}|${describe(hitFixed)}`
      if (seen.has(key)) continue
      seen.add(key)
      issues.push({ kind: 'covered', target: describe(el), by: describe(hitFixed), rect: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` })
    }

    // แถบ fixed ที่กดได้ ซ้อนกันเอง
    const bars = Array.from(document.querySelectorAll<HTMLElement>('body *')).filter((el) => {
      if (getComputedStyle(el).position !== 'fixed' || !visible(el)) return false
      if (getComputedStyle(el).pointerEvents === 'none') return false
      const r = el.getBoundingClientRect()
      if (!(r.height <= vh * 0.35 && r.bottom > 0 && r.top < vh) || el.closest('.bloom-tour')) return false
      // แถบที่ถูก panel/modal ทับอยู่ทั้งแถบ (จุดกลางไม่ใช่ของมัน) ผู้ใช้มองไม่เห็นและกดไม่ได้ — ไม่นับ
      const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)))
      return !!hit && (el === hit || el.contains(hit))
    })
    for (let i = 0; i < bars.length; i++) {
      for (let j = i + 1; j < bars.length; j++) {
        const a = bars[i], b = bars[j]
        if (a.contains(b) || b.contains(a)) continue
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect()
        const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
        const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
        if (ix > 6 && iy > 6) issues.push({ kind: 'bars-overlap', target: describe(a), by: describe(b), rect: `${Math.round(ix)}x${Math.round(iy)}` })
      }
    }
    return issues
  })
}
