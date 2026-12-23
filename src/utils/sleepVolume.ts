/*============================================================================*\
  sleepVolume — [launch-run-9 Q2] ลอจิกปุ่มเพิ่ม/ลดเสียงของเควสฟื้นฟูหน้าดิน (กล่อมนอน)
  ค่าในเควส 0–1 (ค่าเริ่มต้น 0.6 เท่าเดิม) × ตัวคูณจากสไลเดอร์ "เสียงเอฟเฟกต์" ของตัวจัดการกลาง
  (sfxGate.sfxGainScale: ค่าเริ่มต้น 80 = ×1 → ความดังเริ่มต้นเท่าที่ผู้ใช้ได้ยินอยู่เดิม)
\*============================================================================*/

export const SLEEP_VOLUME_STEP = 0.1

/** กด +/− หนึ่งครั้ง: ขยับทีละ step ปัดให้ตรงขั้น (ไม่สะสมทศนิยมเพี้ยน) และไม่เลยขอบ 0–1 */
export function stepSleepVolume(current: number, dir: 1 | -1, step = SLEEP_VOLUME_STEP): number {
  const base = Number.isFinite(current) ? current : 0
  const next = Math.round((base + dir * step) / step) * step
  return Math.min(1, Math.max(0, Math.round(next * 100) / 100))
}

/** gain ที่ส่งเข้า GainNode จริง = ค่าในเควส × ตัวคูณสไลเดอร์กลาง · ≤0 = 0 เป๊ะ (เงียบสนิท) */
export function sleepGain(questVolume: number, sfxScale: number): number {
  const v = Math.min(1, Math.max(0, Number.isFinite(questVolume) ? questVolume : 0))
  const s = Math.max(0, Number.isFinite(sfxScale) ? sfxScale : 0)
  const g = v * s
  return g > 0 ? Math.round(g * 1000) / 1000 : 0
}

/** ตัวเลขบอกระดับบนจอ (0–100%) */
export function volumePercent(questVolume: number): number {
  return Math.round(Math.min(1, Math.max(0, questVolume)) * 100)
}
