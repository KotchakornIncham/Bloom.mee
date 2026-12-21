import type { MoodEntryData } from '../types'
import { isSameBangkokDay } from './progression'

/** อารมณ์ล่าสุดของวันนี้ (เวลาไทย) — [launch-run-7 M4] เลือกจาก createdAt ไม่พึ่งลำดับในรายการ
 *  (backend GET /mood/me ส่งใหม่สุดก่อน แต่ข้อมูลที่เพิ่มในแคชต่อท้าย — เดิมวนจากท้ายจึงอาจได้รายการเก่าสุดของวัน) */
export function getTodaysMoodEntry(entries: MoodEntryData[]): MoodEntryData | null {
  let best: MoodEntryData | null = null
  let bestAt = -Infinity
  for (const e of entries) {
    if (!isSameBangkokDay(e.createdAt)) continue
    const at = new Date(e.createdAt).getTime()
    if (best === null || at >= bestAt) { best = e; bestAt = at }
  }
  return best
}
