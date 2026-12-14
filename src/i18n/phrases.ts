import { useCallback } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { PHRASES_EN } from './phrasesEn'

/*============================================================================*\
  phrases.ts — [launch-run-2 งาน D] ข้อความที่เป็น "ข้อมูล" ในโค้ด (ทัวร์สอนใช้งาน ชื่อต้นไม้ แจ้งเตือนตามเวลา
  หมวด/ระดับความหายากในร้านค้า ฯลฯ) ไทย → อังกฤษ ด้วยพจนานุกรมที่ใช้ตัวข้อความไทยเป็นคีย์
  ────────────────────────────────────────────────────────────────────────────
  แนวเดียวกับ catalogNames.ts (ชื่อเควส/ไอเทม) — ไฟล์ข้อมูลเดิมยังเป็นไทยเป็นแหล่งความจริง ไม่ต้องรื้อ
  ข้อความ UI ทั่วไป (ปุ่ม/หัวข้อ) ยังใช้คีย์ใน th.ts/en.ts ตามเดิม
  ไม่พบคำแปล → แสดงข้อความเดิม (ไม่มีวันขึ้นช่องว่าง) · เทสต์ Playwright i18n-en.live.ts จับที่หลุด
  ข้อความที่มีตัวแปร: ใช้ {ชื่อ} ในคีย์ไทยและคำแปล แล้วส่ง vars เช่น p('ติดตาม {name}', { name })
\*============================================================================*/

export function localizePhrase(text: string | null | undefined, language: 'th' | 'en', vars?: Record<string, string | number>): string {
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
