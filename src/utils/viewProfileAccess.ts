/*============================================================================*\
  viewProfileAccess — [launch-run-9 Q3] ปุ่ม "ดูโปรไฟล์" ตอนดูต้นไม้คนอื่น
  ตัดสินว่าแสดงปุ่มไหม + เปิดโปรไฟล์ได้ไหม โดยถามสิทธิ์จาก backend ทุกครั้ง (GET /social/profile-access/:id
  ตัวเดียวกับที่ requestViewProfile ใช้) — ส่วนตัว / บล็อก / ไม่พบผู้ใช้ / เน็ตพัง = "ไม่เปิดให้ดู" เสมอ (ปลอดภัยไว้ก่อน)
\*============================================================================*/

/** แสดงปุ่มเฉพาะตอนดูต้นไม้ "คนอื่น" ที่มี id จริง — ต้นไม้ตัวเอง/ไม่มีคนที่กำลังดู = ไม่มีปุ่ม */
export function shouldShowViewProfile(viewing: { id?: string | null } | null | undefined, myId: string | null | undefined): boolean {
  const id = viewing?.id?.trim()
  if (!id) return false
  return !myId || id !== myId
}

export type ProfileAccess = 'open' | 'denied'

/** blocked=true (ส่วนตัว/บล็อก) หรือเรียกไม่สำเร็จ (404 ไม่พบ, 403, เน็ต) = denied · ไม่ throw */
export async function resolveProfileAccess(
  userId: string,
  check: (userId: string) => Promise<{ blocked: boolean } | null | undefined>,
): Promise<ProfileAccess> {
  try {
    const res = await check(userId)
    return res && res.blocked === false ? 'open' : 'denied'
  } catch {
    return 'denied'
  }
}
