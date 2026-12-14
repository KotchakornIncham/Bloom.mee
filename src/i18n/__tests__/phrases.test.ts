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

  it('translates every quest reminder', () => {
    expect(QUEST_REMINDERS.map((r) => r.text).filter((t) => !(t in PHRASES_EN))).toEqual([])
  })
})
