import { FOOD_CATEGORY_LABEL, matchesFood, type FoodCategory, type FoodItem } from '../config/foodCalories'
import { FOOD_CATEGORIES_EN, FOOD_NAMES_EN, FOOD_UNITS_EN } from './foodNames.en'
import { currentLanguage } from './phrases'
import { FOOD_SEARCH_ALIASES_EN } from './foodSearchAliases.en'

/*============================================================================*\
  foodNames.ts — [launch-run-6 K1] แสดงชื่อเมนูอาหาร/หน่วย/หมวด ตามภาษาที่ผู้ใช้เลือก
  ────────────────────────────────────────────────────────────────────────────
  • แปล "ตอนแสดงผล" เท่านั้น — ข้อมูลที่เก็บ (มื้ออาหารในเครื่อง, เมนูทานบ่อย, ชื่อรวมของจาน)
    และสิ่งที่ส่งต่อยังเป็นชื่อไทยเดิมตรงตัวเสมอ
  • ไม่พบคำแปล (เมนูที่ผู้ใช้เพิ่มเอง / คำอธิบายจาก AI) → แสดงข้อความเดิม ไม่มีทางว่าง
  • ภาษาอ่านแบบเดียวกับ tr() (currentLanguage) — ส่ง lang เองได้ในเทส
\*============================================================================*/

type Lang = 'th' | 'en'

const norm = (t: string) => t.toLowerCase().replace(/\s+/g, '')

/** ชื่อเมนูที่แสดงบนจอ — โหมดอังกฤษใช้คำแปล ไม่พบ = ชื่อเดิม */
export function foodName(thaiName: string, lang: Lang = currentLanguage()): string {
  if (lang !== 'en') return thaiName
  return FOOD_NAMES_EN[thaiName] || thaiName
}

/** หน่วยนับที่แสดงบนจอ (จาน → plate) — หน่วยที่ผู้ใช้พิมพ์เองและไม่อยู่ในตาราง แสดงตามเดิม */
export function foodUnit(unit: string, lang: Lang = currentLanguage()): string {
  if (lang !== 'en') return unit
  return FOOD_UNITS_EN[unit] || unit
}

/** ป้ายหมวดอาหาร */
export function foodCategoryLabel(category: FoodCategory, lang: Lang = currentLanguage()): string {
  return lang === 'en' ? FOOD_CATEGORIES_EN[category] : FOOD_CATEGORY_LABEL[category]
}

/** ชื่อรวมของจานที่เก็บไว้ (เช่น "ข้าวสวย ×2, ไก่ทอด") → แปลทีละเมนู คงจำนวน ×n ไว้
 *  ส่วนที่ไม่ใช่เมนูในแคตตาล็อก (เมนูของฉัน / คำอธิบายจาก AI) คงข้อความเดิม */
export function localizeMealText(text: string, lang: Lang = currentLanguage()): string {
  if (lang !== 'en' || !text) return text
  return text
    .split(', ')
    .map((part) => {
      const m = /^(.*) ×([\d.]+)$/.exec(part)
      return m ? `${foodName(m[1], lang)} ×${m[2]}` : foodName(part, lang)
    })
    .join(', ')
}

/** ค้นหาสองภาษา: ชื่อไทย + ชื่อเรียกอื่น (เดิม) + ชื่ออังกฤษ — ไม่สนตัวพิมพ์ใหญ่เล็ก/ช่องว่าง
 *  ค้นได้ทั้งสองแบบไม่ว่าเลือกภาษาไหน (คนไทยที่ใช้โหมดอังกฤษพิมพ์ไทยได้ และกลับกัน) */
/* [launch-run-7 L4] ค้นด้วยตัวสะกดอังกฤษแบบอื่น — ไม่สนตัวพิมพ์/ช่องว่าง/ขีด/วงเล็บ แล้วแทนตัวสะกดแบบอื่นด้วยแบบที่ใช้ในชื่อ
   ทำกับทั้งคำค้นและชื่ออังกฤษด้วยฟังก์ชันเดียวกัน (วนซ้ำจนนิ่ง เผื่อ canonical ของกลุ่มหนึ่งมีตัวสะกดของอีกกลุ่ม) */
const normLatin = (t: string) => t.toLowerCase().replace(/[\s\-_'’.,()/&+×:;!?]+/g, '')
const ALIAS_TO_CANONICAL = new Map<string, string>()
for (const g of FOOD_SEARCH_ALIASES_EN) for (const v of g.variants) ALIAS_TO_CANONICAL.set(normLatin(v), normLatin(g.canonical))
const ALIAS_RE = new RegExp([...ALIAS_TO_CANONICAL.keys()].sort((a, b) => b.length - a.length).map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')
export function canonicalFoodQuery(text: string): string {
  let out = normLatin(text)
  for (let i = 0; i < 4; i++) {
    const next = out.replace(ALIAS_RE, (m) => ALIAS_TO_CANONICAL.get(m) ?? m)
    if (next === out) break
    out = next
  }
  return out
}
const canonicalEnCache = new Map<string, string>()
const canonicalEn = (en: string) => {
  let c = canonicalEnCache.get(en)
  if (c === undefined) { c = canonicalFoodQuery(en); canonicalEnCache.set(en, c) }
  return c
}

export function matchesFoodBilingual(item: FoodItem, rawQuery: string): boolean {
  const q = norm(rawQuery)
  if (!q) return true
  if (matchesFood(item, q)) return true
  const en = FOOD_NAMES_EN[item.name]
  if (!en) return false
  if (norm(en).includes(q)) return true
  const cq = canonicalFoodQuery(rawQuery)
  return cq.length > 0 && canonicalEn(en).includes(cq)
}

/** เรียงผลค้นหา: ชื่อที่ "ขึ้นต้น" ด้วยคำค้น (ในภาษาที่แสดงอยู่ หรือชื่อไทย) ขึ้นก่อน */
export function foodStartsWith(item: FoodItem, rawQuery: string, lang: Lang = currentLanguage()): boolean {
  const q = norm(rawQuery)
  return norm(item.name).startsWith(q) || norm(foodName(item.name, lang)).startsWith(q)
}
