import type { Language } from '../context/LanguageContext'

/*============================================================================*\
  postitDate.ts — วันที่/เวลาของโพสอิทตามภาษาที่เลือก
  ────────────────────────────────────────────────────────────────────────────
  ไทย = ปี พ.ศ. + ชื่อเดือนย่อภาษาไทย ("5 ธ.ค. 2569"), อังกฤษ = ปี ค.ศ. + ชื่อเดือนย่ออังกฤษ ("5 Dec 2026")
  ใช้โซนเวลาของเครื่องเหมือนเดิม (เป็นการแสดงผล ไม่ได้ใช้ตัดสินกติกาเกม)
\*============================================================================*/

const LOCALE: Record<Language, string> = { th: 'th-TH-u-ca-buddhist', en: 'en-GB' }

export function formatPostItDate(iso: string, language: Language): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(LOCALE[language], { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
}

/** เวลา HH:MM (24 ชม.) — ไทยต่อท้าย " น." ที่ฝั่งเรียกผ่านคีย์ postit.timeSuffix */
export function formatPostItTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** ชื่อเดือนย่อ 12 เดือนตามภาษา (index 0 = มกราคม) */
export function postItMonthNames(language: Language): string[] {
  const fmt = new Intl.DateTimeFormat(LOCALE[language], { month: 'short' })
  return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2000, i, 1)))
}

/** ปีที่แสดงในตัวกรอง — ไทย พ.ศ. / อังกฤษ ค.ศ. */
export function postItYearLabel(year: number, language: Language): string {
  return String(language === 'th' ? year + 543 : year)
}
