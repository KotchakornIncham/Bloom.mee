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

/** [launch-run-7 L1] คีย์ตามบริบท: ข้อความไทยเดียวกันแต่ภาษาอังกฤษต่างกันตามที่ใช้
 *  เช่น 'บันทึก' ปุ่ม = "Save" แต่หัวข้อหน้าโพสต์ที่บันทึกไว้ = "Saved" → ใช้ phraseCtx('บันทึก', 'savedPosts')
 *  โหมดไทยตัดส่วน |ctx:… ทิ้ง (ข้อความไทยเหมือนเดิมทุกตัวอักษร) · อังกฤษหาคีย์เต็มก่อน ไม่เจอค่อยใช้คีย์ไทยเปล่า */
export const PHRASE_CTX_SEP = '|ctx:'
export const phraseCtx = (text: string, ctx: string) => `${text}${PHRASE_CTX_SEP}${ctx}`

export function localizePhrase(text: string | null | undefined, language: 'th' | 'en', vars?: PhraseVars): string {
  if (!text) return ''
  const cut = text.indexOf(PHRASE_CTX_SEP)
  const plain = cut >= 0 ? text.slice(0, cut) : text
  const base = language === 'en' ? (PHRASES_EN[text] ?? PHRASES_EN[plain] ?? PHRASES_EN[plain.trim()] ?? plain) : plain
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

/*  [launch-run-3 งาน A] ข้อความที่ "สร้างขึ้น" แล้วถูกเก็บลงประวัติ (คำสะท้อน AI mock ของไดอารี่/คำขอบคุณ ฯลฯ)
    ประวัติเก่าเก็บเป็นภาษาไทย → แปลตอนแสดงผล ไม่แก้ข้อมูลที่เก็บไว้
    1) ตรงตัวในพจนานุกรม → ใช้คำแปล
    2) ตรงกับ GENERATED_PATTERNS (คีย์มี {ชื่อ}) → แปลค่าที่จับได้ซ้ำ (ซ้อนได้) แล้วแทนในแม่แบบอังกฤษ
    3) ไม่ตรงอะไรเลย → แสดงข้อความเดิม (เช่น ข้อความที่ผู้ใช้พิมพ์เอง) */
const GENERATED_PATTERNS: string[] = [
  '{intro} เก็บบันทึกนี้ไว้เป็นหลักฐานว่าคุณผ่านวันนี้มาได้แล้วจริงๆ 🌿',
  '{base} 🛡️✨',
]

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
let compiled: { re: RegExp; names: string[]; key: string }[] | null = null
function patterns() {
  if (!compiled) {
    compiled = GENERATED_PATTERNS.map((key) => {
      const names: string[] = []
      const src = key.split(/(\{\w+\})/).map((part) => {
        const m = /^\{(\w+)\}$/.exec(part)
        if (m) { names.push(m[1]); return '([\\s\\S]+?)' }
        return escapeRe(part)
      }).join('')
      return { re: new RegExp(`^${src}$`), names, key }
    })
  }
  return compiled
}

export function localizeGenerated(text: string | null | undefined, language: 'th' | 'en', depth = 0): string {
  if (!text) return ''
  if (language !== 'en') return text
  const exact = PHRASES_EN[text] ?? PHRASES_EN[text.trim()]
  if (exact) return exact
  if (depth > 3) return text
  for (const { re, names, key } of patterns()) {
    const m = re.exec(text)
    if (!m) continue
    const en = PHRASES_EN[key]
    if (!en) continue
    const vars: Record<string, string> = {}
    names.forEach((n, i) => { vars[n] = localizeGenerated(m[i + 1], language, depth + 1) })
    return en.replace(/\{(\w+)\}/g, (all, n: string) => vars[n] ?? all)
  }
  return text
}

/** สำหรับทดสอบ: แม่แบบข้อความที่สร้างขึ้นทั้งหมด (ต้องมีคำแปลครบ) */
export const GENERATED_PATTERN_KEYS = GENERATED_PATTERNS
