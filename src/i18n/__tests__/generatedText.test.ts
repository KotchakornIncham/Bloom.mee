/*  [launch-run-3 งาน A] ข้อความ "AI" (mock เทมเพลต) ที่ถูกเก็บลงประวัติเป็นภาษาไทย ต้องแปลได้ตอนแสดงผล
    รวมถึงแบบที่มีส่วนต่อท้าย/ตัวแปรแทรก (เช่น "{intro} เก็บบันทึกนี้ไว้…🌿", "{base} 🛡️✨") */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GENERATED_PATTERN_KEYS, localizeGenerated } from '../phrases'
import { PHRASES_EN } from '../phrasesEn'
import { getGratitudeReflection, getJournalReflection } from '../../services/aiSummaryService'

const THAI = /[\u0E00-\u0E7F]/

describe('localizeGenerated', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('has an English template for every generated pattern', () => {
    expect(GENERATED_PATTERN_KEYS.filter((k) => !PHRASES_EN[k] || THAI.test(PHRASES_EN[k]))).toEqual([])
  })

  it('translates every gratitude reflection the mock can produce (with and without the shield suffix)', async () => {
    vi.useFakeTimers()
    for (let i = 0; i < 3; i++) {
      vi.spyOn(Math, 'random').mockReturnValue(i / 3 + 0.01)
      for (const gratitudeText of ['ขอบคุณแม่', '']) {
        const p = getGratitudeReflection({ gratitudeText })
        await vi.runAllTimersAsync()
        const { reflection } = await p
        const en = localizeGenerated(reflection, 'en')
        expect(THAI.test(en), `${reflection} → ${en}`).toBe(false)
      }
      vi.restoreAllMocks()
    }
  })

  it('translates every journal reflection the mock can produce, for all mood categories', async () => {
    vi.useFakeTimers()
    for (const category of ['POSITIVE', 'NEUTRAL', 'NEGATIVE'] as const) {
      for (const r of [0.01, 0.99]) {
        vi.spyOn(Math, 'random').mockReturnValue(r)
        const p = getJournalReflection({ moodEntry: { category, mood: 'happy', note: null } as never, journalText: 'x' })
        await vi.runAllTimersAsync()
        const { reflection } = await p
        const en = localizeGenerated(reflection, 'en')
        expect(THAI.test(en), `${reflection} → ${en}`).toBe(false)
        vi.restoreAllMocks()
      }
    }
  })

  it('keeps Thai in Thai mode and leaves unknown (user) text untouched', () => {
    const th = 'สิ่งดีๆ ที่คุณเขียนมาอาจดูเล็ก แต่การหยุดสังเกตมันคือทักษะที่คนส่วนใหญ่มองข้าม คุณกำลังฝึกมันอยู่ ทำได้ดีมาก 🛡️✨'
    expect(localizeGenerated(th, 'th')).toBe(th)
    expect(localizeGenerated('วันนี้ไปทะเลมา', 'en')).toBe('วันนี้ไปทะเลมา')
    expect(localizeGenerated(th, 'en')).toMatch(/Well done\. 🛡️✨$/)
  })
})

describe('[launch-run-3 A] data tables shown after starting/submitting quests', async () => {
  const { allPaintedPlaceNames } = await import('../../components/quest/games/physical/mapPlaces')
  const { PHASE_LABEL } = await import('../../hooks/useBreathingSession')
  const sceneSrc = (await import('../../components/quest/games/physical/mapgen/generateMapScene.ts?raw')).default as string
  const generatedLabels = [...sceneSrc.matchAll(/label: '([^']+)'/g)].map((m) => m[1])

  it('every map place name has an English translation', () => {
    const names = [...allPaintedPlaceNames(), ...generatedLabels]
    expect(names.length).toBeGreaterThan(20)
    expect(names.filter((n) => THAI.test(n) && !PHRASES_EN[n])).toEqual([])
  })

  it('breathing phase labels are translated', () => {
    expect(Object.values(PHASE_LABEL).filter((n) => !PHRASES_EN[n])).toEqual([])
  })
})
