/*  [launch-run-6 K1] ชื่อเมนูอาหารภาษาอังกฤษ — แสดงผลเท่านั้น ข้อมูลที่เก็บ/ส่งยังเป็นชื่อไทยเดิม */
import { describe, expect, it } from 'vitest'
import { FOOD_CATEGORY_LABEL, FOOD_ITEMS, type FoodCategory } from '../../config/foodCalories'
import { FOOD_CATEGORIES_EN, FOOD_NAMES_EN, FOOD_UNITS_EN } from '../foodNames.en'
import { foodCategoryLabel, foodName, foodStartsWith, foodUnit, localizeMealText, matchesFoodBilingual } from '../foodNames'

const THAI = /[\u0E00-\u0E7F]/
/** ชื่อยาวสุดที่ยังอ่านได้ในแถวรายการบนจอ 360px (แถวตัดบรรทัดได้ แต่ชื่อในจาน/ประวัติตัดด้วย … ) */
const MAX_LEN = 36
const catalogNames = new Set(FOOD_ITEMS.map((f) => f.name))
const byName = (n: string) => FOOD_ITEMS.find((f) => f.name === n)!

describe('พจนานุกรมชื่อเมนู', () => {
  it('ชื่อไทยในแคตตาล็อกไม่ซ้ำกันเอง (คีย์ของพจนานุกรมต้องชี้ได้เมนูเดียว)', () => {
    expect(catalogNames.size).toBe(FOOD_ITEMS.length)
  })

  it('ทุกเมนูในแคตตาล็อกมีชื่ออังกฤษ (เพิ่มเมนูใหม่ต้องเพิ่มคำแปลด้วย)', () => {
    const missing = FOOD_ITEMS.map((f) => f.name).filter((n) => !FOOD_NAMES_EN[n])
    expect(missing).toEqual([])
    expect(Object.keys(FOOD_NAMES_EN)).toHaveLength(FOOD_ITEMS.length)
  })

  it('ทุกคีย์ต้องเป็นชื่อเมนูที่มีอยู่จริงในแคตตาล็อก (กันคีย์ค้างหลังแก้ชื่อไทย)', () => {
    const stale = Object.keys(FOOD_NAMES_EN).filter((k) => !catalogNames.has(k))
    expect(stale).toEqual([])
  })

  it('ทุกคำแปล: ไม่ว่าง · ไม่มีอักษรไทย · ยาวไม่เกิน 36 ตัวอักษร · ไม่มีช่องว่างหัวท้าย', () => {
    const bad = Object.entries(FOOD_NAMES_EN).filter(([, en]) => !en.trim() || THAI.test(en) || en.length > MAX_LEN || en !== en.trim())
    expect(bad).toEqual([])
  })

  it('คำแปลไม่ซ้ำกันเอง (ไม่สนตัวพิมพ์ใหญ่เล็ก)', () => {
    const seen = new Map<string, string>()
    const dup: string[] = []
    for (const [th, en] of Object.entries(FOOD_NAMES_EN)) {
      const k = en.toLowerCase()
      if (seen.has(k)) dup.push(`${seen.get(k)} / ${th} → ${en}`)
      seen.set(k, th)
    }
    expect(dup).toEqual([])
  })

  it('ชื่อไทยในแคตตาล็อกไม่มี ", " (ตัวคั่นของชื่อรวมจานที่ localizeMealText แยก) และคำแปลไม่มี "×" (ตัวบอกจำนวน)', () => {
    expect(FOOD_ITEMS.filter((f) => f.name.includes(', ')).map((f) => f.name)).toEqual([])
    expect(Object.values(FOOD_NAMES_EN).filter((en) => en.includes('×'))).toEqual([])
  })

  it('หน่วยทุกแบบในแคตตาล็อกมีคำแปล ไม่ว่าง ไม่มีไทย', () => {
    const units = [...new Set(FOOD_ITEMS.map((f) => f.unit))]
    expect(units.filter((u) => !FOOD_UNITS_EN[u] || THAI.test(FOOD_UNITS_EN[u]))).toEqual([])
  })

  it('หมวดอาหารครบทุกหมวด ไม่มีไทย', () => {
    const cats = Object.keys(FOOD_CATEGORY_LABEL) as FoodCategory[]
    expect(cats.filter((c) => !FOOD_CATEGORIES_EN[c] || THAI.test(FOOD_CATEGORIES_EN[c]))).toEqual([])
  })
})

describe('การแสดงผลตามภาษา', () => {
  it('โหมดไทย = ชื่อเดิมตรงตัว', () => {
    expect(foodName('ข้าวสวย', 'th')).toBe('ข้าวสวย')
    expect(foodUnit('ทัพพี', 'th')).toBe('ทัพพี')
    expect(foodCategoryLabel('rice', 'th')).toBe('จานข้าว')
  })

  it('โหมดอังกฤษ = คำแปล', () => {
    expect(foodName('ข้าวสวย', 'en')).toBe('Steamed rice')
    expect(foodUnit('ทัพพี', 'en')).toBe('scoop')
    expect(foodCategoryLabel('rice', 'en')).toBe('Rice dishes')
  })

  it('ไม่พบคำแปล (เมนูที่ผู้ใช้เพิ่มเอง) → ชื่อเดิม ไม่ว่าง', () => {
    expect(foodName('ส้มตำยายจู', 'en')).toBe('ส้มตำยายจู')
    expect(foodName('My smoothie', 'en')).toBe('My smoothie')
    expect(foodUnit('ถาดใหญ่', 'en')).toBe('ถาดใหญ่')
  })

  it('ชื่อรวมของจานที่เก็บไว้ → แปลทีละเมนู คงจำนวน ×n และส่วนที่ไม่รู้จัก', () => {
    expect(localizeMealText('ข้าวสวย ×2, ไข่ดาว', 'en')).toBe('Steamed rice ×2, Fried egg')
    expect(localizeMealText('ข้าวสวย ×1.5, เมนูของฉันเอง', 'en')).toBe('Steamed rice ×1.5, เมนูของฉันเอง')
    expect(localizeMealText('ข้าวสวย ×2, ไข่ดาว', 'th')).toBe('ข้าวสวย ×2, ไข่ดาว')
    expect(localizeMealText('', 'en')).toBe('')
  })
})

describe('ค้นหาสองภาษา', () => {
  const search = (q: string) => FOOD_ITEMS.filter((f) => matchesFoodBilingual(f, q)).map((f) => f.name)

  it('ค้นด้วยชื่ออังกฤษ ไม่สนตัวพิมพ์ใหญ่เล็ก/ช่องว่าง', () => {
    expect(search('kra pao')).toContain('ข้าวกะเพราหมูสับ')
    expect(search('KRA PAO')).toContain('ข้าวกะเพราหมูสับ')
    expect(search('krapao')).toContain('ข้าวกะเพราไก่')
    expect(search('steamed RICE')).toEqual(['ข้าวสวย'])
  })

  it('ค้นด้วยชื่อไทยเดิมและชื่อเรียกอื่น (aliases) ได้เหมือนเดิม', () => {
    expect(search('กะเพรา')).toContain('ข้าวกะเพราหมูสับ')
    expect(search('กระเพรา')).toContain('ข้าวกะเพราไก่')
    expect(search('ข้าวหอมมะลิ')).toEqual(['ข้าวสวย'])
  })

  it('ตัวอย่างในช่องค้นหาโหมดอังกฤษ (kra pao, Thai tea, coffee, chili dip) ค้นเจอทุกคำ', () => {
    for (const q of ['kra pao', 'Thai tea', 'coffee', 'chili dip']) expect(search(q).length, q).toBeGreaterThan(0)
    expect(search('Thai tea')).toContain('ชาเย็น (ชาไทย)')
  })

  it('คำค้นว่าง = ทุกเมนู · คำที่ไม่มี = ไม่พบ', () => {
    expect(search('   ')).toHaveLength(FOOD_ITEMS.length)
    expect(search('zzqqxx')).toEqual([])
  })

  it('เรียง "ขึ้นต้นด้วยคำค้น" ได้ทั้งชื่อที่แสดงและชื่อไทย', () => {
    expect(foodStartsWith(byName('ข้าวสวย'), 'steamed', 'en')).toBe(true)
    expect(foodStartsWith(byName('ข้าวสวย'), 'ข้าว', 'en')).toBe(true)
    expect(foodStartsWith(byName('ข้าวสวย'), 'rice', 'en')).toBe(false)
  })
})
