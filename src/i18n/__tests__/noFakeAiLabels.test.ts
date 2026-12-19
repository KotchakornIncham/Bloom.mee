/*  [launch-run-4 G1 / D3-01 = A] ป้ายที่อ้างว่าเป็น AI แต่จริงๆ เป็นเทมเพลต/จับคำตายตัว ต้องไม่ใช้คำว่า AI
    - แท็บในประวัติเควส Gratitude/Reframer (คำสะท้อนจาก getGratitudeReflection/getJournalReflection = เทมเพลตสุ่ม)
    - ปุ่มวิเคราะห์อารมณ์ในเช็คอิน (MoodCheckIn.handleAnalyze = จับคำไทยในรายการตายตัว)
    ห้ามแตะป้ายของฟีเจอร์ที่เรียก AI จริง (analyzeFoodPhoto → "AI เห็นว่า" ในเควสแคลอรี่) */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { th } from '../th'
import { en } from '../en'
import { PHRASES_EN } from '../phrasesEn'

const src = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8')

describe('no "AI" wording on template features (D3-01)', () => {
  it('mood check-in labels do not claim AI', () => {
    for (const k of ['checkin.analyze', 'checkin.aiOrPick', 'checkin.aiResult'] as const) {
      expect(th[k]).not.toMatch(/AI/)
      expect(en[k]).not.toMatch(/AI/)
    }
    expect(th['checkin.analyze']).toBe('วิเคราะห์อารมณ์จากคำ')
    expect(en['checkin.analyze']).toBe('Quick mood read')
  })

  it('journal history tab is "ข้อความให้กำลังใจ" / "A note for you"', () => {
    const modal = src('components/quest/mental/shared/JournalHistoryModal.tsx')
    expect(modal).toContain("tr('ข้อความให้กำลังใจ')")
    expect(modal).not.toContain('AI สรุปใหม่')
    expect(PHRASES_EN['ข้อความให้กำลังใจ']).toBe('A note for you')
    expect(Object.values(PHRASES_EN)).not.toContain('AI rewrite')
  })

  it('reframer journal copy does not promise AI (reflection is a template)', () => {
    expect(src('config/questCatalog.ts')).not.toMatch(/ให้ AI|AI จะช่วย/)
    expect(src('config/tourSteps.ts')).not.toMatch(/AI จะช่วย/)
    expect(src('i18n/questTextEn.ts')).not.toMatch(/let AI|AI will help/)
  })

  it('real AI food-vision wording is kept (feature really calls a vision model)', () => {
    expect(PHRASES_EN['{v0} AI เห็นว่า: {v1} (~{v2} kcal)']).toContain('AI saw')
  })
})
