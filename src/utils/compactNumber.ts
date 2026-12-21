/*  [launch-run-8 P1] ย่อตัวเลขในแถบสถานะด้านบน (เหรียญ/วันต่อเนื่อง) ให้พอดีช่องบนจอเล็ก
    กติกา (ผู้ใช้กำหนด): < 1,000 แสดงเต็ม · 1,000–999,999 → K · ≥ 1,000,000 → M (≥ 1,000,000,000 → B)
    "ตัดลงเสมอ" (ไม่ปัดขึ้น ห้ามแสดงเกินค่าจริง) · ทศนิยม 1 ตำแหน่งเฉพาะเมื่อส่วนจำนวนเต็มมี 1–2 หลัก (1.2K, 12.3K)
    และตัด ".0" ทิ้ง · ตัวเลขอารบิกเหมือนเดิม (ระบบใช้ toLocaleString() แบบอารบิกอยู่แล้ว)
    ค่าเต็มดูได้จาก aria-label/title ที่ผู้เรียกใส่ (formatFull) */

const UNITS: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]

/** ค่าที่ไม่ใช่ตัวเลขจริง (NaN/Infinity) แสดงเป็น "–" แทนการเดาเป็น 0 */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '–'
  const sign = value < 0 ? '-' : ''
  const abs = Math.trunc(Math.abs(value))
  for (const [size, suffix] of UNITS) {
    if (abs < size) continue
    const whole = Math.floor(abs / size)
    if (whole >= 100) return `${sign}${whole}${suffix}`
    // ตัดลง 1 ตำแหน่ง: 1,999 → 1.9K (ไม่ใช่ 2K)
    const tenths = Math.floor(abs / (size / 10)) % 10
    return `${sign}${whole}${tenths ? `.${tenths}` : ''}${suffix}`
  }
  return `${sign}${abs}`
}

/** ค่าเต็มสำหรับ aria-label/title: 1,234,567 */
export function formatFull(value: number): string {
  return Number.isFinite(value) ? Math.trunc(value).toLocaleString('en-US') : '–'
}
