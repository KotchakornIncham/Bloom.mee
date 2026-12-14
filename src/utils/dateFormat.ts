import { useCallback } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { appStorage } from './testerSession'

/*============================================================================*\
  dateFormat.ts — [launch-run-2 งาน F3] แสดงวัน/เวลาจุดเดียวทั้งแอป
  ────────────────────────────────────────────────────────────────────────────
  - ไทย: ปฏิทินพุทธ (พ.ศ.) แบบเดียวกับช่องวันเกิดและโพสอิท · อังกฤษ: ค.ศ. (en-GB วัน/เดือน/ปี)
  - เขตเวลา Asia/Bangkok เสมอ (กติกาโปรเจกต์: วัน/เวลาทุกอย่างคิดตามเวลาไทย) — เดิมหลายจุดใช้เวลาเครื่อง
  - เดิมหลายหน้าฮาร์ดโค้ด 'th-TH' → โหมดอังกฤษเห็นวันที่ภาษาไทย
  ค่าที่เป็น "วันที่ล้วน" (YYYY-MM-DD) ให้แปลงเป็นเที่ยงวันเวลาไทยก่อน (bangkokDay) กันวันเลื่อนข้ามเขตเวลา
\*============================================================================*/

export type DateLanguage = 'th' | 'en'

const LOCALE: Record<DateLanguage, string> = { th: 'th-TH-u-ca-buddhist', en: 'en-GB' }

/** 'YYYY-MM-DD' → Date เที่ยงวันเวลาไทย (ไม่เลื่อนวันไม่ว่าเครื่องอยู่เขตเวลาไหน) */
export function bangkokDay(key: string): Date {
  return new Date(`${key}T12:00:00+07:00`)
}

export function formatDate(
  value: Date | string | number,
  language: DateLanguage,
  options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
): string {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat(LOCALE[language], { timeZone: 'Asia/Bangkok', ...options }).format(d)
}

/** hook: fmt(value, options) ตามภาษาที่ผู้ใช้เลือก */
export function useDateFormat(): (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string {
  const { language } = useLanguage()
  return useCallback((value, options) => formatDate(value, language, options), [language])
}

/** ภาษาปัจจุบันสำหรับฟังก์ชันจัดรูปแบบระดับโมดูล (ที่เรียก hook ไม่ได้) — อ่านค่าที่ LanguageProvider เก็บไว้
 *  (usePersistentState('language') → appStorage 'bloom:language') ค่าเสีย/ไม่มี = ไทย ตรงกับ LanguageProvider */
export function currentDateLanguage(): DateLanguage {
  try {
    return JSON.parse(appStorage.getItem('bloom:language') ?? '"th"') === 'en' ? 'en' : 'th'
  } catch {
    return 'th'
  }
}
