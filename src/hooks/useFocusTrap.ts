import { useEffect, type RefObject } from 'react'

/**
 * useFocusTrap — [launch-run-2 งาน F1] วนโฟกัส (Tab / Shift+Tab) อยู่ในป็อปอัพ และคืนโฟกัสให้ปุ่มที่เปิดเมื่อปิด
 * แยกออกมาจาก ui/Overlay.tsx ให้ป็อปอัพที่ไม่ได้ใช้ Overlay (ส่วนใหญ่ของแอป) ใช้ได้ด้วย
 *
 * - เป็น "สแตก" แบบเดียวกับ useEscapeKey: ป็อปอัพซ้อนกัน → เฉพาะชั้นบนสุดที่คุม Tab
 * - ตอนเปิด: ถ้าโฟกัสยังไม่อยู่ในป็อปอัพ ย้ายโฟกัสเข้าไป (ช่องแรกที่มี autofocus หรือตัวป็อปอัพเอง)
 * - ตอนปิด: คืนโฟกัสให้ element ที่โฟกัสอยู่ก่อนเปิด (ถ้ายังอยู่ในหน้า)
 * element ที่ ref ชี้ควรมี tabIndex={-1} เพื่อรับโฟกัสได้เมื่อไม่มีปุ่มข้างใน
 */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const stack: RefObject<HTMLElement | null>[] = []
let listening = false

function visibleFocusables(root: HTMLElement): HTMLElement[] {
  const all = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
  const visible = all.filter((el) => el.getClientRects().length > 0)
  // ไม่มีตัวไหนรายงานขนาด (เช่น สภาพแวดล้อมที่ไม่มี layout) → ใช้ทั้งหมด
  return visible.length > 0 ? visible : all
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Tab' || stack.length === 0) return
  const root = stack[stack.length - 1].current
  if (!root) return
  const items = visibleFocusables(root)
  if (items.length === 0) { e.preventDefault(); root.focus(); return }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement as HTMLElement | null
  const inside = !!active && root.contains(active)
  if (e.shiftKey && (!inside || active === first || active === root)) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && (!inside || active === last)) { e.preventDefault(); first.focus() }
}

export function useFocusTrap(ref: RefObject<HTMLElement | null>, active = true): void {
  useEffect(() => {
    if (!active) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    stack.push(ref)
    if (!listening) { document.addEventListener('keydown', handleKeyDown); listening = true }
    const root = ref.current
    if (root && !root.contains(document.activeElement)) {
      const auto = root.querySelector<HTMLElement>('[autofocus], [data-autofocus]')
      ;(auto ?? root).focus({ preventScroll: true })
    }
    return () => {
      const i = stack.lastIndexOf(ref)
      if (i >= 0) stack.splice(i, 1)
      if (stack.length === 0 && listening) { document.removeEventListener('keydown', handleKeyDown); listening = false }
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus?.({ preventScroll: true })
    }
  }, [ref, active])
}
