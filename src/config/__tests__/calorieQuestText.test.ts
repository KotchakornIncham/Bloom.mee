/*  [launch-run-8 D7-05=A] เควสแคลอรี่ไม่มีขั้นถ่ายรูปแล้ว — คำอธิบายทั้งไทย/อังกฤษต้องไม่พูดถึงการถ่ายรูป
    และยังบอกกติกาเดิม (3 มื้อ/วัน, 18:00) ครบ */
import { describe, expect, it } from 'vitest'
import { findQuestByCode } from '../questCatalog'
import { QUEST_TEXT_EN } from '../../i18n/questTextEn'

const q = findQuestByCode('phys-balanced-nutrients')!
const en = QUEST_TEXT_EN['phys-balanced-nutrients']

describe('calorie quest text', () => {
  it('Thai desc is the agreed sentence', () => {
    expect(q.desc).toBe('เลือกเมนูที่ทาน ให้ระบบช่วยดูแลเป้าหมายแคลอรี่ตามรูปร่างของคุณ')
  })
  it('no mention of photos in TH or EN desc/howTo', () => {
    for (const s of [q.desc, q.howTo]) expect(s).not.toMatch(/ถ่ายรูป|รูปเบื้องต้น/)
    for (const s of [en.desc, en.howTo]) expect(s ?? '').not.toMatch(/photo/i)
  })
  it('howTo still states the unchanged rules', () => {
    expect(q.howTo).toContain('3 มื้อ/วัน')
    expect(q.howTo).toContain('18:00')
    expect(en.howTo ?? '').toContain('3 meals a day')
    expect(en.howTo ?? '').toContain('18:00')
  })
})
