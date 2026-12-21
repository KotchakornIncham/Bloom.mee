// @vitest-environment jsdom
/*  [launch-run-6 K1] หน้าเลือกเมนู: โหมดอังกฤษแสดงชื่อ/หน่วย/หมวดเป็นอังกฤษ ค้นได้สองภาษา
    แต่สิ่งที่บันทึก (onConfirm → meals ในเครื่อง, เมนูทานบ่อย) ยังเป็นชื่อไทยเดิมตรงตัว */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import FoodMenuPicker, { type PickedFood } from '../FoodMenuPicker'
import { FOOD_ITEMS } from '../../../../config/foodCalories'
import { FOOD_NAMES_EN } from '../../../../i18n/foodNames.en'

const THAI = /[\u0E00-\u0E7F]/

function setup(lang: 'th' | 'en') {
  localStorage.setItem('bloom:language', JSON.stringify(lang))
  const onConfirm = vi.fn<(f: PickedFood) => void>()
  const { container } = render(<FoodMenuPicker photo={null} userId="u1" onConfirm={onConfirm} onBack={vi.fn()} />)
  const search = (q: string) => fireEvent.change(container.querySelector('.food-picker__field')!, { target: { value: q } })
  const itemNames = () => [...container.querySelectorAll('.food-picker__item-name')].map((n) => n.textContent ?? '')
  const clickItem = (text: string) => fireEvent.click(screen.getByText(text, { selector: '.food-picker__item-name' }).closest('button')!)
  const save = () => fireEvent.click(container.querySelector('.food-picker__actions .lb-btn:not(.lb-btn--ghost)')!)
  return { container, onConfirm, search, itemNames, clickItem, save }
}

describe('FoodMenuPicker — English mode', () => {
  beforeEach(() => { localStorage.clear() })
  afterEach(() => { cleanup(); localStorage.clear() })

  it('รายการ หน่วย และหมวด เป็นอังกฤษตามพจนานุกรม (ไม่มีคำแปล = ชื่อไทยเดิม)', () => {
    const { container, itemNames } = setup('en')
    const names = itemNames()
    expect(names).toEqual(FOOD_ITEMS.map((f) => FOOD_NAMES_EN[f.name] ?? f.name))
    // แคตตาล็อกแปลครบแล้ว → แท็บ "ทั้งหมด" ไม่มีอักษรไทยเหลือเลย
    expect(names.filter((n) => THAI.test(n))).toEqual([])
    const units = [...container.querySelectorAll('.food-picker__item-kcal')].map((n) => n.textContent ?? '')
    expect(units.filter((u) => THAI.test(u))).toEqual([])
    const chips = [...container.querySelectorAll('.food-picker__chip')].map((n) => n.textContent ?? '')
    expect(chips).toContain('Rice dishes')
    expect(chips.filter((c) => THAI.test(c))).toEqual([])
  })

  /* [launch-run-7 M5] แคตตาล็อกมี "ลูกชิ้นปิ้ง" (อีสาน) และ "ขนมจีบปิ้ง/ลูกชิ้นปิ้ง" (ขนม) แคลอรี่เท่ากัน — ไม่แก้ข้อมูล (รอผู้ใช้ตัดสิน)
     แต่บนจอภาษาอังกฤษต้องแยกออกได้ชัด: ชื่อไม่เหมือนกัน ไม่เป็นส่วนหนึ่งของกันและกัน และมีคำที่บอกความต่าง (shumai) */
  it('the two grilled-meatball entries look clearly different in English', () => {
    const a = FOOD_NAMES_EN['ลูกชิ้นปิ้ง']
    const b = FOOD_NAMES_EN['ขนมจีบปิ้ง/ลูกชิ้นปิ้ง']
    expect(a).not.toBe(b)
    expect(b.includes(a) || a.includes(b)).toBe(false)
    expect(b.toLowerCase()).toContain('shumai')
    expect(a.toLowerCase()).not.toContain('shumai')
    const { search, itemNames } = setup('en')
    search('meatball skewer')
    const shown = itemNames()
    expect(shown).toContain(a)
    expect(shown).toContain(b)
    expect(new Set(shown).size).toBe(shown.length)
  })

  it('ค้นด้วยชื่ออังกฤษ (ตัวพิมพ์ใหญ่) และชื่อไทยได้', () => {
    const { search, itemNames } = setup('en')
    search('KRA PAO GAI')
    expect(itemNames()).toContain('Kra pao gai (basil chicken, rice)')
    search('กะเพราไก่')
    expect(itemNames()).toContain('Kra pao gai (basil chicken, rice)')
  })

  it('บันทึกในโหมดอังกฤษ → ชื่อที่ส่งออก/เก็บยังเป็นชื่อไทยเดิม แคลอรี่เท่าเดิม', () => {
    const { search, clickItem, save, onConfirm, container } = setup('en')
    search('steamed rice')
    clickItem('Steamed rice')
    clickItem('Steamed rice')
    search('fried egg')
    clickItem('Fried egg')
    // จานนี้ (บนจอ) เป็นอังกฤษ
    const plate = [...container.querySelectorAll('.food-picker__plate-name')].map((n) => n.textContent)
    expect(plate).toEqual(['Steamed rice', 'Fried egg'])
    save()
    expect(onConfirm).toHaveBeenCalledTimes(1)
    const picked = onConfirm.mock.calls[0][0]
    expect(picked.name).toBe('ข้าวสวย ×2, ไข่ดาว')
    expect(picked.calories).toBe(80 * 2 + 120)
    expect(picked.items).toEqual([
      { name: 'ข้าวสวย', qty: 2, unit: 'ทัพพี', kcal: 160 },
      { name: 'ไข่ดาว', qty: 1, unit: 'ฟอง', kcal: 120 },
    ])
    // เมนูทานบ่อยเก็บด้วยชื่อไทย (เปลี่ยนภาษาแล้วยังจับคู่ได้)
    expect(Object.keys(JSON.parse(localStorage.getItem('bloom.foodFreq.u1') ?? '{}'))).toEqual(['ข้าวสวย', 'ไข่ดาว'])
  })

  it('โหมดไทยแสดงเหมือนเดิม', () => {
    const { itemNames, container } = setup('th')
    expect(itemNames()).toContain('ข้าวสวย')
    const chips = [...container.querySelectorAll('.food-picker__chip')].map((n) => n.textContent ?? '')
    expect(chips).toContain('จานข้าว')
  })
})
