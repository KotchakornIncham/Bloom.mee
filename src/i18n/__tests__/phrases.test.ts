/*============================================================================*\
  phrases.test.ts — [launch-run-2 งาน D] ข้อความที่เป็นข้อมูลในโค้ด (ทัวร์ แจ้งเตือน ชื่อ/ความหมายต้นไม้)
  ต้องมีคำแปลอังกฤษครบ — ถ้าแก้ข้อความไทยต้นทางแต่ลืมแก้ phrasesEn.ts เทสนี้จะล้ม
\*============================================================================*/
import { describe, expect, it } from 'vitest'
import { localizePhrase } from '../phrases'
import { PHRASES_EN } from '../phrasesEn'
import { TOURS } from '../../config/tourSteps'
import { MBTI_TREE_THEME } from '../../types'
import { SPECIES } from '../../components/tree/procedural/species'
import { QUEST_REMINDERS } from '../../hooks/useNotifications'
import { SCREENING_QUESTIONS, SCORE_CHOICES, RISK_PLANS, SAFETY_NET_CONTACTS, SAFETY_NET_DISCLAIMER } from '../../config/screening'
import { JOURNEY_MAPS } from '../../config/journeyMaps'
import { ALL_QUESTS } from '../../config/questCatalog'
import { QUEST_TEXT_EN } from '../questTextEn'

// ซอร์ส .tsx/.ts ทั้งแอป (ข้อความดิบ) — ใช้ตรวจว่าทุก tr('…') ที่เป็นข้อความตายตัวมีคำแปล
const APP_SOURCES = import.meta.glob(['../../**/*.{ts,tsx}', '!../../experiments/**', '!../../**/__tests__/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const THAI = /[฀-๿]/

describe('localizePhrase', () => {
  it('keeps Thai as is in Thai mode and fills vars', () => {
    expect(localizePhrase('ติดตาม {name}', 'th', { name: 'mint' })).toBe('ติดตาม mint')
  })
  it('translates in English mode and fills vars', () => {
    expect(localizePhrase('ติดตาม {name}', 'en', { name: 'mint' })).toBe('Follow mint')
  })
  it('falls back to the original text when no translation exists', () => {
    expect(localizePhrase('ข้อความที่ไม่มีในพจนานุกรม', 'en')).toBe('ข้อความที่ไม่มีในพจนานุกรม')
    expect(localizePhrase(null, 'en')).toBe('')
  })
})

describe('PHRASES_EN coverage', () => {
  it('has no Thai in any English value', () => {
    const bad = Object.entries(PHRASES_EN).filter(([, en]) => THAI.test(en))
    expect(bad).toEqual([])
  })

  it('translates every tour line', () => {
    const lines = Object.values(TOURS).flatMap((steps) =>
      steps.flatMap((s: { title: string; content: string }) => [...s.title.split('\n'), ...s.content.split('\n')]))
    const missing = [...new Set(lines)].filter((l) => THAI.test(l) && !(l in PHRASES_EN) && !(l.trim() in PHRASES_EN))
    expect(missing).toEqual([])
  })

  it('translates every MBTI tree name and species meaning', () => {
    const texts = [
      ...Object.values(MBTI_TREE_THEME).map((t) => t.treeName),
      ...Object.values(SPECIES).map((s) => s.meaning),
    ]
    expect(texts.filter((t) => !(t in PHRASES_EN))).toEqual([])
  })

  it('translates every literal tr() phrase in the app', () => {
    const missing: string[] = []
    expect(Object.keys(APP_SOURCES).length).toBeGreaterThan(100) // glob ต้องเจอไฟล์จริง ไม่งั้นเทสนี้ผ่านแบบว่างเปล่า
    for (const [file, src] of Object.entries(APP_SOURCES)) {
      for (const m of src.matchAll(/\btr\('((?:[^'\\]|\\.)*)'/g)) {
        const text = m[1].replace(/\\n/g, '\n').replace(/\\'/g, "'").replace(/\\\\/g, '\\')
        if (/[\u0E00-\u0E7F]/.test(text) && !(text in PHRASES_EN)) missing.push(`${file}: ${text}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('translates the screening questions, hints and answer choices', () => {
    const texts = [...SCREENING_QUESTIONS.flatMap((q) => [q.text, q.hint]), ...SCORE_CHOICES.map((c) => c.label)]
    expect(texts.filter((t) => /[\u0E00-\u0E7F]/.test(t) && !(t in PHRASES_EN))).toEqual([])
  })

  it('translates every quest description, how-to and Thai part of the Reference line', () => {
    const thai = /[\u0E00-\u0E7F]/
    const missing: string[] = []
    for (const q of ALL_QUESTS) {
      for (const field of ['desc', 'howTo', 'theory'] as const) {
        const text = q[field]
        if (!text || !thai.test(text)) continue
        const en = QUEST_TEXT_EN[q.code]?.[field]
        if (!en || thai.test(en)) missing.push(`${q.code}.${field}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('translates journey map names, safety-net contacts and screening result plans', () => {
    const texts = [
      ...JOURNEY_MAPS.map((m) => m.name),
      ...SAFETY_NET_CONTACTS.flatMap((c) => [c.title, c.subtitle]),
      SAFETY_NET_DISCLAIMER,
      ...Object.values(RISK_PLANS).flatMap((p) => [p.headline, p.treeStatus, p.advice, ...p.actions]),
    ]
    expect(texts.filter((t) => !(t in PHRASES_EN))).toEqual([])
  })

  it('translates every quest reminder', () => {
    expect(QUEST_REMINDERS.map((r) => r.text).filter((t) => !(t in PHRASES_EN))).toEqual([])
  })
})
