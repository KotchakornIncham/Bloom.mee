/*  [launch-run-7 L4 / D6-01=B] ค้นหาอาหารด้วยตัวสะกดอังกฤษแบบอื่น — ใช้ค้นหาเท่านั้น ชื่อที่แสดงไม่เปลี่ยน */
import { describe, expect, it } from 'vitest'
import { FOOD_ITEMS } from '../../config/foodCalories'
import { FOOD_NAMES_EN } from '../foodNames.en'
import { FOOD_SEARCH_ALIASES_EN } from '../foodSearchAliases.en'
import { canonicalFoodQuery, foodName, matchesFoodBilingual } from '../foodNames'

const byName = (n: string) => FOOD_ITEMS.find((f) => f.name === n)
const THAI = /[\u0E00-\u0E7F]/
/** ใส่ขีด/ช่องว่างระหว่างตัวอักษรแบบสุ่มคงที่ เพื่อตรวจว่าไม่สนช่องว่าง/ขีด */
const spaced = (v: string) => v.split('').map((c, i) => (i > 0 && i % 3 === 0 ? (i % 2 ? '-' : ' ') + c : c)).join('')

describe('food search aliases', () => {
  it('has at least 60 groups', () => {
    expect(FOOD_SEARCH_ALIASES_EN.length).toBeGreaterThanOrEqual(60)
  })

  it('every sample is a real catalog item and its displayed English name is unchanged', () => {
    for (const g of FOOD_SEARCH_ALIASES_EN) {
      expect(byName(g.sample), g.sample).toBeTruthy()
      expect(foodName(g.sample, 'en')).toBe(FOOD_NAMES_EN[g.sample])
    }
  })

  it('variants are plain lowercase latin (no Thai, no spaces) and never repeat across groups', () => {
    const seen = new Map<string, string>()
    for (const g of FOOD_SEARCH_ALIASES_EN) {
      for (const v of g.variants) {
        expect(v, v).toMatch(/^[a-z]+$/)
        expect(THAI.test(v)).toBe(false)
        expect(seen.has(v), `${v} in ${g.canonical} and ${seen.get(v)}`).toBe(false)
        seen.set(v, g.canonical)
      }
    }
  })

  it.each(FOOD_SEARCH_ALIASES_EN.map((g) => [g.canonical, g.sample, g] as const))('%s → finds %s with every variant (any case, spaces, hyphens)', (_c, sample, g) => {
    const item = byName(sample)!
    // ตัวสะกดหลักต้องค้นเจอด้วย (ยืนยันว่า canonical มีอยู่จริงในชื่อ)
    expect(matchesFoodBilingual(item, g.canonical), `canonical ${g.canonical}`).toBe(true)
    for (const v of g.variants) {
      expect(matchesFoodBilingual(item, v), v).toBe(true)
      expect(matchesFoodBilingual(item, v.toUpperCase()), v.toUpperCase()).toBe(true)
      expect(matchesFoodBilingual(item, spaced(v)), spaced(v)).toBe(true)
    }
  })

  it('combined multi-word variants work (e.g. "Kaprao-Kai", "tom yam kung", "khao niao mamuang")', () => {
    expect(matchesFoodBilingual(byName('ข้าวกะเพราไก่')!, 'Kaprao-Kai')).toBe(true)
    expect(matchesFoodBilingual(byName('ต้มยำกุ้งน้ำใส')!, 'tom yam kung')).toBe(true)
    expect(matchesFoodBilingual(byName('ข้าวเหนียวมะม่วง')!, 'khao niao mamuang')).toBe(true)
    expect(matchesFoodBilingual(byName('ลาบหมู')!, 'LAAB MU')).toBe(true)
    expect(matchesFoodBilingual(byName('ขนมจีนน้ำยา')!, 'kanom chin')).toBe(true)
  })

  it('aliases do not leak into unrelated dishes', () => {
    expect(matchesFoodBilingual(byName('ส้มตำไทย')!, 'kaprao')).toBe(false)
    expect(matchesFoodBilingual(byName('ข้าวกะเพราไก่')!, 'tom yam')).toBe(false)
    expect(matchesFoodBilingual(byName('ลาบหมู')!, 'laab gai')).toBe(false)
    expect(matchesFoodBilingual(byName('ผัดไทยกุ้งสด')!, 'phad see ew')).toBe(false)
  })

  it('Thai search and plain English search still work as before', () => {
    expect(matchesFoodBilingual(byName('ส้มตำไทย')!, 'ส้มตำ')).toBe(true)
    expect(matchesFoodBilingual(byName('ส้มตำไทย')!, 'papaya')).toBe(true)
    expect(matchesFoodBilingual(byName('ข้าวกะเพราไก่')!, 'kra pao')).toBe(true)
  })

  it('no variant is part of any canonical spelling (would rewrite the real name and grow forever)', () => {
    const canon = [...new Set(FOOD_SEARCH_ALIASES_EN.map((g) => g.canonical))]
    for (const g of FOOD_SEARCH_ALIASES_EN) for (const v of g.variants) {
      expect(canon.filter((c) => c.includes(v)), v).toEqual([])
    }
  })

  it('canonicalFoodQuery is stable (canonical forms are not rewritten again)', () => {
    for (const g of FOOD_SEARCH_ALIASES_EN) {
      const once = canonicalFoodQuery(g.canonical)
      expect(canonicalFoodQuery(once)).toBe(once)
    }
  })
})
