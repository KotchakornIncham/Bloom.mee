/* [ใหม่ — ตามที่ระบุรอบนี้ ข้อ 3+4] "state overlay" (healthy/wilting/dying) ผูกกับ "จำนวนวันที่ไม่ได้ทำ
 * เควสสำเร็จในหมวดนั้นๆ ล่าสุด" (คำนวณจาก questLogs ใน Dashboard.tsx) N=5 เริ่ม wilting,
 * N=10 เริ่ม dying — ใบไม้ผูกกับหมวดจิตใจ (EMOTION), พื้นดิน/หญ้าผูกกับหมวดสุขภาพกาย (HEALTH)
 * ใช้ร่วมกันระหว่างตัวต้นไม้ (TreeOfLife.tsx) กับแผงข้อมูลต้นไม้ (TreeInfoPanel.tsx) */
export type HealthPhase = 'healthy' | 'wilting' | 'dying'

export function toHealthPhase(daysSinceLastQuest: number | null): HealthPhase {
  if (daysSinceLastQuest === null) return 'healthy'
  if (daysSinceLastQuest >= 10) return 'dying'
  if (daysSinceLastQuest >= 5) return 'wilting'
  return 'healthy'
}

/* [launch-run-10 D9-06] ย้ายมาจาก TreeOfLife.tsx (ค่าเดิมทุกตัว) — ใช้ร่วมกับภาพแชร์ (utils/shareTreeImage) ให้เหี่ยวเหมือนบนจอ */
/** [ใหม่ — ตามที่ระบุรอบนี้ ข้อ 5] ตอน "dying" (ไม่ได้เล่นเควสหมวดจิตใจมานาน) ลด opacity ของ
 *  เลเยอร์ใบทั้งหมดลงมา ให้ความรู้สึก "ใบร่วงไปเยอะ บางลง" แบบง่ายๆ (คงพฤติกรรมเดิมจากรอบก่อน
 *  ไว้ — ไม่เปลี่ยน แค่ตอนนี้ครอบสำเนาใบเล็กหลายชิ้นแทนภาพก้อนเดียว) */
export const LEAF_DYING_OPACITY = 0.25

/** ใบไม้ไล่สีเขียว→เหลือง/น้ำตาลอ่อนตอน wilting, เข้มขึ้นตอน dying — transition หลายวินาที
 *  (ใส่ที่ canvas ใบ — ดู .tree-of-life__canvas--foliage ใน .css) ให้ความรู้สึก "ค่อยๆ เหี่ยว" ไม่ใช่เปลี่ยนทันที */
export const LEAF_HEALTH_FILTER: Record<HealthPhase, string> = {
  healthy: 'none',
  wilting: 'sepia(0.45) saturate(0.7) hue-rotate(-12deg) brightness(0.97)',
  dying: 'sepia(0.7) saturate(0.45) hue-rotate(-20deg) brightness(0.88)',
}

/** [แก้ตามที่ระบุ — บทที่ 2 State Axis] ลำต้น/กิ่งแห้งซีดตามจำนวนวันที่ไม่ได้ทำเควสการเรียนรู้ (CSS filter
 *  sepia/brightness/hue-rotate บน canvas ลำต้นเท่านั้น ไม่ต้องวาดภาพใหม่) — ใบ/หญ้ามีของตัวเองแยกกัน */
export const TRUNK_HEALTH_FILTER: Record<HealthPhase, string> = {
  healthy: 'none',
  wilting: 'sepia(0.35) saturate(0.75) hue-rotate(-8deg) brightness(0.9)',
  dying: 'sepia(0.6) saturate(0.4) hue-rotate(-15deg) brightness(0.72) contrast(0.92)',
}
