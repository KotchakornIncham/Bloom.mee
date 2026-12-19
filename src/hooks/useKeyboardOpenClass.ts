import { useEffect } from 'react'

/*  [launch-run-4 H5] คีย์บอร์ดมือถือเปิดอยู่ไหม — ดูจาก visualViewport ที่เตี้ยลงกว่าหน้าต่างมาก
    ตั้ง/ลบ class `keyboard-open` บน <body> (CSS ซ่อนแถบเมนูล่างและเลิกเว้นที่ ช่องพิมพ์จึงชิดคีย์บอร์ด)
    เบราว์เซอร์ที่ไม่มี visualViewport = ไม่ทำอะไร (แถบเมนูยังเว้นที่ตามปกติ ไม่บังช่องพิมพ์อยู่แล้ว) */
export const KEYBOARD_MIN_PX = 150

export function isKeyboardOpen(innerHeight: number, viewportHeight: number): boolean {
  return innerHeight - viewportHeight > KEYBOARD_MIN_PX
}

export function useKeyboardOpenClass(enabled = true) {
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!enabled || !vv) return
    const update = () => document.body.classList.toggle('keyboard-open', isKeyboardOpen(window.innerHeight, vv.height))
    update()
    vv.addEventListener('resize', update)
    return () => {
      vv.removeEventListener('resize', update)
      document.body.classList.remove('keyboard-open')
    }
  }, [enabled])
}
