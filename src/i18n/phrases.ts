import { useCallback } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { PHRASES_EN } from './phrasesEn'
import { appStorage } from '../utils/testerSession'

/*============================================================================*\
  phrases.ts — [launch-run-2 งาน D] ข้อความที่เป็น "ข้อมูล" ในโค้ด (ทัวร์สอนใช้งาน ชื่อต้นไม้ แจ้งเตือนตามเวลา
  หมวด/ระดับความหายากในร้านค้า ฯลฯ) ไทย → อังกฤษ ด้วยพจนานุกรมที่ใช้ตัวข้อความไทยเป็นคีย์
  ────────────────────────────────────────────────────────────────────────────
  แนวเดียวกับ catalogNames.ts (ชื่อเควส/ไอเทม) — ไฟล์ข้อมูลเดิมยังเป็นไทยเป็นแหล่งความจริง ไม่ต้องรื้อ
  ข้อความ UI ทั่วไป (ปุ่ม/หัวข้อ) ยังใช้คีย์ใน th.ts/en.ts ตามเดิม
  ไม่พบคำแปล → แสดงข้อความเดิม (ไม่มีวันขึ้นช่องว่าง) · เทสต์ Playwright i18n-en.live.ts จับที่หลุด
  ข้อความที่มีตัวแปร: ใช้ {ชื่อ} ในคีย์ไทยและคำแปล แล้วส่ง vars เช่น p('ติดตาม {name}', { name })
\*============================================================================*/

export type PhraseVars = Record<string, string | number | null | undefined>

export function localizePhrase(text: string | null | undefined, language: 'th' | 'en', vars?: PhraseVars): string {
  if (!text) return ''
  const base = language === 'en' ? (PHRASES_EN[text] ?? PHRASES_EN[text.trim()] ?? text) : text
  if (!vars) return base
  return base.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m))
}

/** hook: const p = usePhrase(); p('ข้าม') → 'Skip' ในโหมดอังกฤษ */
export function usePhrase(): (text: string | null | undefined, vars?: Record<string, string | number>) => string {
  const { language } = useLanguage()
  return useCallback((text, vars) => localizePhrase(text, language, vars), [language])
}

/** ภาษาปัจจุบันจากค่าที่ LanguageProvider เก็บไว้ (appStorage 'bloom:language') — ค่าเสีย/ไม่มี = ไทย */
export function currentLanguage(): 'th' | 'en' {
  try {
    return JSON.parse(appStorage.getItem('bloom:language') ?? '"th"') === 'en' ? 'en' : 'th'
  } catch {
    return 'th'
  }
}

/** [launch-run-2 งาน D-2] แปลแบบไม่ใช่ hook — ใช้ในหน้าเล่นเควส (ครอบข้อความ JSX อัตโนมัติด้วยสคริปต์)
 *  และฟังก์ชันระดับโมดูล อ่านภาษาตอน render: หน้าเควสเปิดใหม่หลังเปลี่ยนภาษาจะเป็นภาษาใหม่ทันที
 *  (ที่เปิดค้างอยู่ตอนสลับภาษาจะเปลี่ยนเมื่อ render ครั้งถัดไป) */
export function tr(text: string | null | undefined, vars?: PhraseVars): string {
  return localizePhrase(text, currentLanguage(), vars)
}
