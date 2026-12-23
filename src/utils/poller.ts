import { ApiError } from '../services/http'

/*============================================================================*\
  poller.ts — [launch-run-4 H4] ดึงข้อมูลซ้ำเป็นช่วงๆ แบบสุภาพต่อเซิร์ฟเวอร์ (ไม่ใช้ dependency เพิ่ม)
  - หยุดเมื่อแท็บถูกซ่อน (visibilitychange) หรือออฟไลน์ แล้วดึงทันทีเมื่อกลับมา
  - เจอ 429 / 5xx / เชื่อมต่อไม่ได้ (status 0) → ถอยเวลาแบบ exponential (x2 ต่อครั้ง สูงสุด maxBackoffMs)
    สำเร็จครั้งถัดไปกลับไปใช้ช่วงปกติ · error อื่น (403 ฯลฯ) ไม่ถอย ใช้ช่วงปกติ
  - ไม่ยิงซ้อน: รอบถัดไปตั้งเวลาหลังรอบก่อนจบเท่านั้น
  - [launch-run-11 L3] quietSteps: run() คืน false = "ไม่มีอะไรใหม่" → ครบ N รอบติดกัน ใช้ช่วงที่ยาวขึ้น
    มีของใหม่ (run คืน true) หรือเรียก now() (เช่น เพิ่งส่งข้อความ) → กลับไปใช้ช่วงปกติทันที
\*============================================================================*/

export interface PollerOptions {
  /** งานที่ทำแต่ละรอบ */
  run: () => Promise<void | boolean>
  intervalMs: number
  /** [launch-run-11] [[จำนวนรอบเงียบติดกัน, ช่วงเวลา ms], ...] เรียงจากน้อยไปมาก */
  quietSteps?: Array<[number, number]>
  maxBackoffMs?: number
  /** เรียกเมื่อรอบใดล้ม (ไว้แสดงสถานะ) */
  onError?: (error: unknown) => void
}

export interface Poller {
  /** ดึงทันที (เช่น หลังส่งข้อความ) — ถ้ากำลังดึงอยู่จะไม่ซ้อน */
  now: () => void
  stop: () => void
  /** ช่วงเวลาที่จะรอก่อนรอบถัดไป (ใช้ในเทส) */
  currentDelay: () => number
}

export function shouldBackOff(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true
  return error.status === 0 || error.status === 429 || error.status >= 500
}

function isActive(): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  return true
}

/** ช่วงเวลาตามจำนวนรอบเงียบติดกัน */
export function quietDelay(intervalMs: number, quiet: number, steps: Array<[number, number]> = []): number {
  let d = intervalMs
  for (const [after, ms] of steps) if (quiet >= after) d = ms
  return d
}

export function startPoller({ run, intervalMs, maxBackoffMs = 60_000, onError, quietSteps }: PollerOptions): Poller {
  let quiet = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false
  let stopped = false
  let delay = intervalMs

  const schedule = () => {
    if (stopped) return
    if (timer) clearTimeout(timer)
    timer = isActive() ? setTimeout(tick, delay) : null
  }

  async function tick() {
    timer = null
    if (stopped || running) return
    if (!isActive()) return // หยุดไว้ — จะเริ่มใหม่เมื่อกลับมาที่แท็บ/ออนไลน์
    running = true
    try {
      const changed = await run()
      quiet = changed === false ? quiet + 1 : 0
      delay = quietDelay(intervalMs, quiet, quietSteps)
    } catch (error) {
      delay = shouldBackOff(error) ? Math.min(delay * 2, maxBackoffMs) : intervalMs
      onError?.(error)
    } finally {
      running = false
      schedule()
    }
  }

  const wake = () => {
    if (stopped) return
    quiet = 0
    if (!isActive()) { if (timer) { clearTimeout(timer); timer = null } return }
    if (timer) clearTimeout(timer)
    timer = null
    void tick()
  }

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wake)
  if (typeof window !== 'undefined') {
    window.addEventListener('online', wake)
    window.addEventListener('offline', wake)
  }
  void tick()

  return {
    now: wake,
    stop: () => {
      stopped = true
      if (timer) clearTimeout(timer)
      timer = null
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wake)
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', wake)
        window.removeEventListener('offline', wake)
      }
    },
    currentDelay: () => delay,
  }
}
