/*============================================================================*\
  saveSavedContext.test.ts — [launch-run-7 L1 / D6-02=C] คำว่า "บันทึก"
  ปุ่ม/tooltip บันทึกทั่วไป → "Save" · หัวข้อหน้า/เมนูโพสต์ที่บันทึกไว้ (สตอรี่) → "Saved"
  ข้อความไทยที่ผู้ใช้เห็นต้องเป็น "บันทึก" เหมือนเดิมทุกตัวอักษร ทั้งสองแบบ
\*============================================================================*/
import { describe, expect, it } from 'vitest'
import { localizePhrase, phraseCtx, PHRASE_CTX_SEP } from '../phrases'
import { PHRASES_EN } from '../phrasesEn'

const SOURCES = import.meta.glob(['../../**/*.{ts,tsx}', '!../../experiments/**', '!../../**/__tests__/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const file = (suffix: string) => {
  const hit = Object.entries(SOURCES).find(([k]) => k.endsWith(suffix))
  if (!hit) throw new Error(`missing ${suffix}`)
  return hit[1]
}

describe('L1: Save vs Saved', () => {
  it('Thai text is unchanged for both the button and the saved-posts title', () => {
    expect(localizePhrase('บันทึก', 'th')).toBe('บันทึก')
    expect(localizePhrase(phraseCtx('บันทึก', 'savedPosts'), 'th')).toBe('บันทึก')
  })
  it('English: button = Save, saved-posts title = Saved', () => {
    expect(localizePhrase('บันทึก', 'en')).toBe('Save')
    expect(localizePhrase(phraseCtx('บันทึก', 'savedPosts'), 'en')).toBe('Saved')
    expect(localizePhrase('เลิกบันทึก', 'en')).toBe('Unsave')
  })
  it('a context key without its own translation falls back to the plain key, never shows |ctx:', () => {
    expect(localizePhrase(phraseCtx('บันทึก', 'nowhere'), 'en')).toBe('Save')
    expect(localizePhrase(phraseCtx('ไม่มีในพจนานุกรม', 'x'), 'en')).toBe('ไม่มีในพจนานุกรม')
    expect(localizePhrase(phraseCtx('ไม่มีในพจนานุกรม', 'x'), 'th')).toBe('ไม่มีในพจนานุกรม')
  })
  it('every context key in the dictionary has a plain Thai base', () => {
    for (const key of Object.keys(PHRASES_EN).filter((k) => k.includes(PHRASE_CTX_SEP))) {
      expect(key.split(PHRASE_CTX_SEP)[0]).toMatch(/[฀-๿]/)
    }
  })

  // จุดที่ใช้งานจริง — กันถอยกลับ (เช่น มีคนเปลี่ยนหัวข้อสตอรี่กลับเป็นคีย์เปล่า แล้วขึ้น "Save")
  it.each([
    ['components/quest/health/FoodMenuPicker.tsx', "tr('บันทึก')"],
    ['components/quest/games/physical/StepJourneyGame.tsx', "tr('บันทึก')"],
    ['components/quest/mental/GratitudeShieldPage.tsx', "tr('บันทึก')"],
    ['components/quest/mental/ReframerJournalPage.tsx', "tr('บันทึก')"],
    ['components/story/PostCard.tsx', "p('บันทึก')"],
  ])('%s uses the plain key (→ Save)', (path, snippet) => {
    expect(file(path)).toContain(snippet)
  })
  it.each([
    ['components/story/StoryOverlay.tsx', "p(phraseCtx('บันทึก', 'savedPosts'))"],
    ['components/story/StorySidebar.tsx', "phraseCtx('บันทึก', 'savedPosts')"],
  ])('%s uses the saved-posts context key (→ Saved)', (path, snippet) => {
    expect(file(path)).toContain(snippet)
  })
})
