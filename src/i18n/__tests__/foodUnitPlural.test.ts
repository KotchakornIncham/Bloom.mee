/*  [launch-run-7 L5 / D6-03=B] หน่วยอังกฤษพหูพจน์ตอนแสดงจำนวน — ทุกหน่วยในพจนานุกรม (41 แบบ) */
import { describe, expect, it } from 'vitest'
import { FOOD_ITEMS } from '../../config/foodCalories'
import { FOOD_UNITS_EN } from '../foodNames.en'
import { foodUnitCount, pluralizeUnitEn } from '../foodNames'

/** ผลที่คาดของทุกหน่วยไทยเมื่อจำนวน = 2 */
const EXPECTED_PLURAL: Record<string, string> = {
  'จาน': 'plates', 'ชิ้น': 'pieces', 'ถ้วย': 'cups', 'แก้ว': 'glasses', 'ชาม': 'bowls', 'ลูก': 'pieces',
  'ช้อนโต๊ะ': 'tbsp', 'ชุด': 'sets', 'ขวด': 'bottles', 'ไม้': 'skewers', 'กล่อง': 'boxes', 'แผ่น': 'slices',
  'ห่อ': 'packs', 'ถุงเล็ก': 'small bags', 'ถุง': 'bags', 'ตัว': 'whole', 'กระป๋อง': 'cans', 'ฟอง': 'eggs',
  'ซอง': 'sachets', 'แท่ง': 'bars', 'ทัพพี': 'scoops', '100 กรัม': '100 g', 'โคน': 'cones', 'เม็ด': 'pieces',
  'หัว': 'pieces', 'หม้อ': 'pots', 'ยวง': 'pods', 'ม้วน': 'rolls', 'มัด': 'bundles', 'พู': 'segments',
  'พวงเล็ก': 'small bunches', 'ฝัก': 'cobs', 'ที่': 'servings', 'ถ้วยเล็ก': 'small cups', 'ถุงกลาง': 'medium bags',
  'ถาด': 'trays', 'คู่': 'pairs', 'คำ': 'pieces', 'กำมือ': 'handfuls', 'กลีบ': 'segments', 'กระทะ': 'pans',
}

describe('English unit plurals', () => {
  it('the expected table covers every unit in the dictionary and the catalog (41)', () => {
    expect(Object.keys(EXPECTED_PLURAL).sort()).toEqual(Object.keys(FOOD_UNITS_EN).sort())
    expect(Object.keys(FOOD_UNITS_EN)).toHaveLength(41)
    for (const f of FOOD_ITEMS) expect(EXPECTED_PLURAL[f.unit], f.unit).toBeTruthy()
  })

  it.each(Object.entries(EXPECTED_PLURAL))('%s → 1 %s / many', (th, plural) => {
    expect(foodUnitCount(th, 1, 'en')).toBe(FOOD_UNITS_EN[th])
    expect(foodUnitCount(th, 2, 'en')).toBe(plural)
    expect(foodUnitCount(th, 0.5, 'en')).toBe(plural)
    expect(foodUnitCount(th, 1.5, 'en')).toBe(plural)
    // ไทยไม่เปลี่ยน
    expect(foodUnitCount(th, 2, 'th')).toBe(th)
  })

  it('leaves unknown/custom units exactly as typed', () => {
    expect(pluralizeUnitEn('ถ้วยใหญ่', 3)).toBe('ถ้วยใหญ่')
    expect(pluralizeUnitEn('bucket', 3)).toBe('bucket')
    expect(foodUnitCount('ถ้วยใหญ่', 3, 'en')).toBe('ถ้วยใหญ่')
  })

  it('custom food saved in English mode with the default "plate" still pluralises', () => {
    expect(foodUnitCount('plate', 2, 'en')).toBe('plates')
  })
})
