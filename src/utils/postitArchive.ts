import { appStorage } from './testerSession'
/*============================================================================*\
  postitArchive.ts — [ใหม่ตามที่ระบุ] โพสอิทที่ผู้ใช้กด "เก็บเข้าประวัติ" (เอาออกจากต้นไม้)
  ────────────────────────────────────────────────────────────────────────────
  โพสอิทบนต้นไม้เลือกได้ว่าจะเก็บ (ย้ายเข้าประวัติ) หรือทิ้งไว้บนต้นไม้ต่อ — ที่เก็บแล้วอ่านย้อนหลังได้
  ที่หน้าโปรไฟล์ → ประวัติการเขียน → ประวัติโพสอิท (PostItHistoryModal.tsx)
  เก็บในเครื่องแยกตามบัญชี (backend ยังไม่มีตารางประวัติโพสอิทแยก — ลบจาก post_its ตอนเก็บ)
  [launch-run-10 R1] ตั้งแต่รอบนี้ "เก็บเข้าคลัง" ไม่ลบจาก backend แล้ว (post_its.storedAt) ไฟล์นี้เหลือไว้อ่านของเก่า
  ที่เคยเก็บก่อนหน้า — แสดงในคลังโพสอิท ติดกลับ = สร้างโพสอิทใหม่บนเซิร์ฟเวอร์แล้วเอาออกจากที่นี่
\*============================================================================*/

export interface ArchivedPostIt {
  id: string
  content: string
  color: string
  /** วันที่เขียนโพสอิท (ถ้ารู้) */
  createdAt: string | null
  /** วันที่กดเก็บเข้าประวัติ */
  savedAt: string
}

const keyOf = (userId: string) => `bloom.postitArchive.${userId || 'guest'}`

export function loadPostItArchive(userId: string): ArchivedPostIt[] {
  try {
    const raw = JSON.parse(appStorage.getItem(keyOf(userId)) ?? '[]') as ArchivedPostIt[]
    return Array.isArray(raw) ? raw : []
  } catch { return [] }
}

export function removeFromPostItArchive(userId: string, id: string): void {
  try {
    appStorage.setItem(keyOf(userId), JSON.stringify(loadPostItArchive(userId).filter((p) => p.id !== id)))
  } catch { /* พื้นที่เต็ม/ปิดอยู่ */ }
}

export function addToPostItArchive(userId: string, item: ArchivedPostIt): void {
  try {
    const next = [item, ...loadPostItArchive(userId).filter((p) => p.id !== item.id)].slice(0, 500)
    appStorage.setItem(keyOf(userId), JSON.stringify(next))
  } catch { /* พื้นที่เต็ม/ปิดอยู่ */ }
}
