/*============================================================================*\
  serverWake.ts — สถานะ "กำลังปลุกเซิร์ฟเวอร์" ของทั้งแอป (store เล็กๆ ไม่พึ่ง React)
  ────────────────────────────────────────────────────────────────────────────
  backend บน Render free tier หลับเมื่อไม่มีคนใช้ คำขอแรกอาจใช้เวลา 30-60 วินาที หรือได้ 502/503
  http.ts ลองใหม่อัตโนมัติ (ดู RETRY_DELAYS_MS) และแจ้งสถานะมาที่นี่ ให้ ServerWakeBanner แสดงแถบบอกผู้ใช้
    idle    = ปกติ ไม่มีอะไรค้าง
    waking  = มีคำขอที่กำลังลองใหม่อยู่ (เซิร์ฟเวอร์น่าจะกำลังตื่น)
    failed  = ลองครบแล้วยังไม่ได้ — แสดงข้อความเป็นมิตร + ปุ่มลองใหม่
\*============================================================================*/

export type ServerWakeStatus = 'idle' | 'waking' | 'failed'

let status: ServerWakeStatus = 'idle'
let retrying = 0
const listeners = new Set<() => void>()

function set(next: ServerWakeStatus) {
  if (next === status) return
  status = next
  listeners.forEach((listener) => listener())
}

export const serverWake = {
  getStatus: (): ServerWakeStatus => status,
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  /** คำขอหนึ่งเริ่มลองใหม่ */
  retryStarted() {
    retrying += 1
    set('waking')
  },
  /** คำขอที่เคยลองใหม่จบแล้ว (สำเร็จ = true) */
  retryFinished(ok: boolean) {
    retrying = Math.max(0, retrying - 1)
    if (!ok) set('failed')
    else if (retrying === 0 && status === 'waking') set('idle')
  },
  /** มีคำขอสำเร็จ = เซิร์ฟเวอร์ตื่นแล้ว เคลียร์สถานะ failed/waking ที่ค้าง */
  succeeded() {
    if (retrying === 0) set('idle')
  },
  /** ผู้ใช้กดปิด/ลองใหม่ */
  reset() {
    retrying = 0
    set('idle')
  },
}
