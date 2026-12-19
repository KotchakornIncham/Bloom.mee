// @vitest-environment jsdom
// launch-run-4 H6 — ข้อความรางวัล (หีบสมบัติ/การ์ดแลกซื้อ/ระดับไอเทม) ต้องเป็นอังกฤษเมื่อเลือกภาษาอังกฤษ
// เดิมสร้างสตริงไทยตรงๆ ในโค้ด เช่น "หีบสมบัติ: ผงพิเศษ +1" จึงหลุดมาในโหมดอังกฤษ
import { afterEach, describe, expect, it } from 'vitest'
import { describeStepChest, type StepChestReward } from '../stepChest'
import { EXCHANGE_ITEM_CODES, exchangeCardLabel, exchangeItemName, tierLabel } from '../exchangeItems'

const THAI = /[฀-๿]/
const setLang = (l: 'th' | 'en') => localStorage.setItem('bloom:language', JSON.stringify(l))
const CHESTS: StepChestReward[] = [
  { kind: 'SPECIAL_DUST', amount: 1 },
  { kind: 'BONUS_COINS', amount: 30 },
  { kind: 'WATER_DROPS', amount: 4 },
  { kind: 'DOUBLE_CARD', amount: 1 },
  { kind: 'EXCHANGE_CARD', amount: 1, cardItemCode: 'fire-dragon' },
  { kind: 'EXCHANGE_CARD', amount: 1, cardItemCode: null },
  { kind: 'BONUS_EXP', amount: 5 },
]

afterEach(() => localStorage.clear())

describe('reward labels in English (H6)', () => {
  it('every chest result has no Thai in English mode', () => {
    setLang('en')
    for (const c of CHESTS) expect(describeStepChest(c), c.kind).not.toMatch(THAI)
    expect(describeStepChest({ kind: 'SPECIAL_DUST', amount: 1 })).toBe('Treasure chest: Special dust +1')
  })

  it('every exchange card / item name / tier is English in English mode (keyed by item code)', () => {
    setLang('en')
    for (const code of EXCHANGE_ITEM_CODES) {
      expect(exchangeItemName(code), code).not.toMatch(THAI)
      expect(exchangeCardLabel(code), code).not.toMatch(THAI)
    }
    expect(exchangeCardLabel('fire-dragon')).toBe('Exchange card: Fire Dragon')
    expect(tierLabel('SPECIAL')).not.toMatch(THAI)
    expect(tierLabel('RARE')).not.toMatch(THAI)
  })

  it('Thai mode keeps the original Thai text', () => {
    setLang('th')
    expect(describeStepChest({ kind: 'SPECIAL_DUST', amount: 1 })).toBe('หีบสมบัติ: ผงพิเศษ +1')
    expect(exchangeCardLabel('fire-dragon')).toBe('การ์ดแลกซื้อมังกรไฟ')
    expect(tierLabel('SPECIAL')).toBe('ของพิเศษ')
  })
})
