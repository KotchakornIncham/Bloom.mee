import type { Page } from '@playwright/test'

/*  [launch-run-4 H1] ตัวตรวจคอนทราสต์ตาม WCAG 2.x เขียนเอง (ห้ามติดตั้ง axe)
    - เก็บข้อความที่มองเห็นทุกชิ้น (text node ที่ไม่ว่าง) แล้วหา "พื้นหลังทึบ" ตัวแรกที่อยู่ข้างหลังจริง
      โดยไล่ elementsFromPoint ที่จุดกลางข้อความ (ไม่ใช่แค่พ่อแม่ใน DOM เพราะมีชั้น fixed/absolute เยอะ)
    - ผสมสีโปร่งใส (alpha) ทับกันจากล่างขึ้นบน รวม opacity ของตัวหนังสือ
    - ถ้าเจอ background-image / gradient / วิดีโอ / canvas ก่อนเจอสีทึบ = "unknown" (วัดไม่ได้ ไม่นับว่าผ่าน)
    - เกณฑ์: ปกติ 4.5:1 · ตัวใหญ่ (≥24px หรือ ≥18.66px ตัวหนา ≥700) 3:1 · ข้ามข้อความที่ disabled/aria-hidden */

export type ContrastIssue = {
  text: string; sel: string; fg: string; bg: string; ratio: number; need: number; size: number; weight: number
}
export type ContrastResult = { checked: number; unknown: number; issues: ContrastIssue[]; unknownSamples: string[] }

export async function findContrastIssues(page: Page): Promise<ContrastResult> {
  return page.evaluate(() => {
    type RGBA = [number, number, number, number]
    const parse = (c: string): RGBA | null => {
      // [launch-run-8] color-mix(...) ถูกคำนวณเป็น "color(srgb r g b / a)" (ค่า 0–1) — เดิมอ่านไม่ออกจึงนับเป็นโปร่งใส
      const cm = c.match(/color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+))?\)/)
      if (cm) return [Number(cm[1]) * 255, Number(cm[2]) * 255, Number(cm[3]) * 255, cm[4] !== undefined ? Number(cm[4]) : 1]
      const m = c.match(/rgba?\(([^)]+)\)/)
      if (!m) return null
      const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]
    }
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3] + under[3] * (1 - top[3])
      if (a === 0) return [0, 0, 0, 0]
      return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) as RGBA
    }
    const lum = (c: RGBA) => {
      const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    }
    const ratioOf = (a: RGBA, b: RGBA) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) }
    const css = (c: RGBA) => `rgb(${c.slice(0, 3).map((v) => Math.round(v)).join(',')}${c[3] < 1 ? `,${c[3].toFixed(2)}` : ''})`
    const selOf = (el: Element) => {
      const cls = [...el.classList].slice(0, 2).join('.')
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}`
    }
    const effOpacity = (el: Element | null) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o }

    const out = { checked: 0, unknown: 0, issues: [] as ContrastIssue[], unknownSamples: [] as string[] }
    const seen = new Set<Element>()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim()
      if (!text || !/[\p{L}\p{N}]/u.test(text)) continue
      const el = n.parentElement
      if (!el || seen.has(el)) continue
      seen.add(el)
      if (el.closest('[aria-hidden="true"], [disabled], [aria-disabled="true"], script, style, noscript, .sr-only')) continue
      const st = getComputedStyle(el)
      if (st.visibility === 'hidden' || st.display === 'none') continue
      const range = document.createRange(); range.selectNodeContents(n)
      const r = range.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue
      const op = effOpacity(el)
      if (op < 0.05) continue
      // ข้อความต้องเป็นชั้นบนสุดตรงจุดนั้น (ถ้าถูกบังอยู่ ไม่ใช่เรื่องคอนทราสต์)
      const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))
      const stack = document.elementsFromPoint(cx, cy)
      const idx = stack.findIndex((e) => e === el || el.contains(e) || e.contains(el))
      if (idx < 0) continue
      if (stack.slice(0, idx).some((e) => !el.contains(e) && !e.contains(el) && parse(getComputedStyle(e).backgroundColor)?.[3] === 1)) continue
      // [launch-run-8] ข้อความใน pointer-events:none (เช่นฉากรับต้นกล้า) ไม่อยู่ใน elementsFromPoint — ชั้นแรกที่เจอเป็น "บรรพบุรุษไกลๆ"
      // (เช่น body) ทำให้ข้ามพื้นหลังของการ์ดไปเลย (เดิมวัด INTJ ได้ 1.41 จากพื้นหน้าเว็บ) → เติมบรรพบุรุษระหว่างทางเข้าไปก่อน
      const hit = stack[idx]
      if (hit !== el && hit.contains(el)) {
        const chain: Element[] = []
        for (let e: Element | null = el; e && e !== hit; e = e.parentElement) chain.push(e)
        stack.splice(idx, 0, ...chain)
      }

      // ไล่หาพื้นหลังจากชั้นที่อยู่ใต้/รอบข้อความ
      let bg: RGBA = [0, 0, 0, 0]
      const layers: RGBA[] = []
      let unknown = false
      for (const e of stack.slice(idx)) {
        const s = getComputedStyle(e)
        const tag = e.tagName
        // รูป/วิดีโอ/แคนวาส/ไล่สี อยู่ข้างหลัง = สีพื้นไม่คงที่ → วัดไม่ได้
        if (tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS' || (s.backgroundImage && s.backgroundImage !== 'none')) { unknown = true; break }
        if (s.backdropFilter && s.backdropFilter !== 'none' && (parse(s.backgroundColor)?.[3] ?? 0) < 0.85) { unknown = true; break }
        const c = parse(s.backgroundColor)
        if (c && c[3] > 0) {
          const o = Number(s.opacity) || 1
          layers.push([c[0], c[1], c[2], c[3] * o])
          if (c[3] * o >= 0.999) break
        }
      }
      if (!unknown) {
        if (layers.length === 0 || layers[layers.length - 1][3] < 0.999) layers.push([255, 255, 255, 1]) // พื้นหลังหน้าเว็บ
        for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg)
      }
      out.checked++
      if (unknown) {
        out.unknown++
        if (out.unknownSamples.length < 12) out.unknownSamples.push(`${selOf(el)} "${text.slice(0, 24)}"`)
        continue
      }
      const fc = parse(st.color)
      if (!fc) continue
      const fg = over([fc[0], fc[1], fc[2], fc[3] * op], bg)
      const size = parseFloat(st.fontSize), weight = Number(st.fontWeight) || 400
      const large = size >= 24 || (size >= 18.66 && weight >= 700)
      const need = large ? 3 : 4.5
      const ratio = ratioOf(fg, bg)
      if (ratio + 0.005 < need) out.issues.push({ text: text.slice(0, 40), sel: selOf(el), fg: css(fg), bg: css(bg), ratio: Math.round(ratio * 100) / 100, need, size, weight })
    }
    return out
  })
}
