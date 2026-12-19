import { appStorage, isTesterSession } from './testerSession'

/*============================================================================*\
  tourProgress.ts — จำว่าผู้ใช้ดูทัวร์สอนใช้งานของหน้าไหนไปแล้ว (แยกตามบัญชี)
  ────────────────────────────────────────────────────────────────────────────
  เก็บผ่าน appStorage: ผู้ใช้จริง → localStorage (เห็นครั้งเดียวต่อหน้า ตลอดไป)
  บัญชีทดสอบ → sessionStorage (เปิดเบราว์เซอร์ใหม่ = เห็นทัวร์ใหม่ทุกหน้า)
  ปุ่ม "ดูวิธีใช้งานอีกครั้ง" ในหน้าตั้งค่าเรียก resetTours() แล้ว PageTour ทุกตัวที่เปิดอยู่
  ฟัง TOURS_RESET_EVENT เพื่อเล่นใหม่ทันที

  [launch-run-3 งาน B] localStorage อยู่แค่เครื่อง/เบราว์เซอร์เดียว → ล็อกอินบนเครื่องใหม่ (หรือหลังล้าง
  ข้อมูลเว็บ) ทัวร์ขึ้นซ้ำทั้งที่บัญชีเคยดูแล้ว · backend ยังไม่มีที่เก็บสถานะนี้ (ดู DECISIONS-3 D3-02)
  เมื่อเครื่องนี้ "ไม่เคยมีบันทึก" ของบัญชีนี้ (คีย์ไม่มีเลย) จึงตัดสินจากบัญชีแทน:
    1) backend ส่ง tourCompletedAt (มีค่า) มา → ถือว่าดูแล้ว  (feature detect: ใช้ได้ทันทีที่ backend เพิ่มคอลัมน์)
    2) ไม่มี field นี้ → บัญชีที่ "ใช้งานมาแล้ว" (มี EXP/เลเวล/สตรีค หรือสมัครเกิน 24 ชม.) ถือว่าดูแล้ว
  บัญชีทดสอบ (โหมดเดโม) ไม่ใช้กฎนี้ — เห็นทัวร์ทุกครั้งตามเดิม
  กด "ดูวิธีใช้งานอีกครั้ง" → เขียนรายการว่าง [] (ไม่ลบคีย์) เพื่อให้ทัวร์กลับมาแม้บัญชีเข้าข่ายข้อ 1/2
\*============================================================================*/

export const TOURS_RESET_EVENT = 'bloom:tours-reset'

const keyOf = (userId: string) => `bloom:tours-seen:${userId}`
const RETURNING_AFTER_MS = 24 * 60 * 60 * 1000

/** ข้อมูลบัญชีที่ใช้ตัดสิน (ส่วนย่อยของ UserData + field อนาคตจาก backend) */
export interface TourAccountHint {
  exp?: number | null
  level?: number | null
  streak?: number | null
  createdAt?: string | null
  tourCompletedAt?: string | null
}

function readSeen(userId: string): string[] | null {
  try {
    const raw = appStorage.getItem(keyOf(userId))
    if (raw == null) return null
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as string[]) : []
  } catch { return [] }
}

/** บัญชีนี้ควรถือว่าผ่านทัวร์แล้ว (ใช้เมื่อเครื่องนี้ไม่มีบันทึกเลย) */
export function accountHasSeenTours(account: TourAccountHint | null | undefined, now = Date.now()): boolean {
  if (!account || isTesterSession()) return false
  if (account.tourCompletedAt) return true
  if ((account.exp ?? 0) > 0 || (account.level ?? 1) > 1 || (account.streak ?? 0) > 0) return true
  const created = account.createdAt ? Date.parse(account.createdAt) : NaN
  return Number.isFinite(created) && now - created > RETURNING_AFTER_MS
}

export function hasSeenTour(userId: string, tourId: string, account?: TourAccountHint | null): boolean {
  const seen = readSeen(userId)
  if (seen == null) return accountHasSeenTours(account)
  return seen.includes(tourId)
}

export function markTourSeen(userId: string, tourId: string) {
  const seen = readSeen(userId) ?? []
  if (seen.includes(tourId)) return
  try { appStorage.setItem(keyOf(userId), JSON.stringify([...seen, tourId])) } catch { /* storage ปิด — เห็นซ้ำได้ ไม่เป็นไร */ }
}

export function resetTours(userId: string) {
  // เขียน [] แทนการลบ → "เคยมีบันทึก" แล้ว กฎตัดสินจากบัญชีจึงไม่ซ่อนทัวร์ที่ผู้ใช้ขอดูซ้ำ
  try { appStorage.setItem(keyOf(userId), '[]') } catch { /* noop */ }
  window.dispatchEvent(new Event(TOURS_RESET_EVENT))
}
