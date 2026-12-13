import { useCallback } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { ALL_QUESTS } from '../config/questCatalog'
import { BADGE_CATALOG } from '../config/badgeCatalog'
import { DECORATION_ITEM_META } from '../config/decorationItems'

/*============================================================================*\
  catalogNames.ts — [launch 3.6] ชื่อเควส/เหรียญตรา/ไอเทม (ไทย) → อังกฤษ ใช้ตอนเลือกภาษาอังกฤษ
  ────────────────────────────────────────────────────────────────────────────
  แหล่งชื่ออังกฤษ (จับคู่ด้วย code ไม่ใช่เดาจากคำแปล):
    - เควส: QuestDef.title ใน config/questCatalog.ts (ชื่อทางการของเควส ตรงกับ seed ฝั่ง backend)
    - เหรียญตรา: BadgeDef.title + Badge.title ใน bloom-me-project/prisma/seed.ts
    - ไอเทม: ShopItem.name ใน bloom-me-project/src/seed/shopItems.ts (อ่านอย่างเดียว ไม่ได้แก้ seed)
  ไม่พบคำแปล → แสดงชื่อเดิม (ไทย) — ไม่มีวันขึ้นช่องว่าง
  รายการที่ชื่ออังกฤษไม่ตรงความหมายไทยทั้งหมด จดไว้ใน launch-run/DECISIONS.md (D-06)
\*============================================================================*/

/** ShopItem.name จาก seed backend (code → ชื่ออังกฤษ) — ไอเทมพิเศษที่ไม่มีใน seed ร้านค้าใส่ชื่อเองด้านล่าง */
export const ITEM_NAMES_EN: Record<string, string> = {
  'frog-guard': 'Frog Guard',
  'fox-statue': 'Fox Statue',
  'jade-dragon': 'Jade Dragon',
  'scholar-koala': 'Scholar Koala',
  'forest-unicorn': 'Forest Unicorn',
  'fire-dragon': 'Fire Dragon',
  'cat-statue': 'Cat Statue',
  'rabbit-statue': 'Rabbit Statue',
  'seedling-pot': 'Seedling Pot',
  'stone-statue': 'Stone',
  'gold-star': 'Gold Star',
  'moon-charm': 'Moon Charm',
  'magic-wand': 'Magic Wand',
  'circus-bell': 'Magic Bell',
  'pendant-charm': 'Pendant Charm',
  'cherry-blossom': 'Cherry Blossom',
  'rainbow-swirl': 'Rainbow Swirl',
  'lucky-clover': 'Lucky Clover',
  'butterfly-pat': 'Butterfly Pattern',
  'flame-pattern': 'Flame Pattern',
  'ocean-wave': 'Ocean Wave',
  'calm-butterfly': 'Calm Butterfly',
  'crystal-ball': 'Crystal Ball',
  'diamond-gem': 'Diamond Gem',
  'magic-parrot': 'Magic Parrot',
  parrot: 'Parrot',
  'white-dragon': 'White Dragon',
  'glass-orb': 'Glass Orb',
  'magic-flame': 'Magic Flame',
  'cherry-fruit': 'Cherry',
  'ribbon-knot': 'Ribbon Bow',
  // ไม่อยู่ใน seed ร้านค้า (ของรางวัลพิเศษ) — แปลตรงตัวจากชื่อไทย
  'golden-crown': 'Golden Crown',
  'glowing-butterfly': 'Glowing Butterfly',
  'stone-dragon-guardian': 'Stone Dragon Guardian',
}

/** Badge.title จาก seed backend ที่ไม่มีใน BADGE_CATALOG ฝั่งเว็บ */
const BADGE_TITLES_EN: Record<string, string> = {
  'guardian-of-rest': 'The Guardian of Rest',
  'ten-year-forest-bronze': 'Ten-Year Forest (Bronze)',
  'ten-year-forest-silver': 'Ten-Year Forest (Silver)',
  'ten-year-forest-gold': 'Ten-Year Forest (Gold)',
  'gratitude-aura': 'Aura Unlocked',
  'soil-restoration': 'Soil Restoration',
}

/** ชื่อไทยที่มาจาก backend ตรงๆ (ไม่ผ่าน catalog ฝั่งเว็บ) */
const EXTRA_THAI_TO_EN: Record<string, string> = {
  'Mood Check-in เช้า': 'Morning Mood Check-in',
  'Mood Check-in ก่อนนอน': 'Bedtime Mood Check-in',
}

function buildThaiToEnglish(): Map<string, string> {
  const map = new Map<string, string>(Object.entries(EXTRA_THAI_TO_EN))
  for (const q of ALL_QUESTS) if (q.titleTh && q.title) map.set(q.titleTh, q.title)
  for (const b of BADGE_CATALOG) if (b.titleTh && b.title) map.set(b.titleTh, b.title)
  for (const [code, meta] of Object.entries(DECORATION_ITEM_META)) {
    const en = ITEM_NAMES_EN[code]
    if (en && meta.nameTh) map.set(meta.nameTh, en)
  }
  return map
}

const THAI_TO_EN = buildThaiToEnglish()

/** ชื่อจากฐานข้อมูล/แคตตาล็อกตามภาษา — อังกฤษ: แปลจาก dictionary, ไม่พบ = ชื่อเดิม */
export function localizeCatalogName(name: string | null | undefined, language: 'th' | 'en'): string {
  if (!name) return ''
  if (language !== 'en') return name
  return THAI_TO_EN.get(name.trim()) ?? name
}

/** ชื่อเหรียญตราอังกฤษจาก code (มีทั้งใน catalog และใน seed) */
export function badgeTitleEn(code: string): string | undefined {
  return BADGE_CATALOG.find((b) => b.code === code)?.title ?? BADGE_TITLES_EN[code]
}

/** hook สำหรับคอมโพเนนต์: const cn = useCatalogName(); cn(quest.titleTh) */
export function useCatalogName(): (name: string | null | undefined) => string {
  const { language } = useLanguage()
  return useCallback((name: string | null | undefined) => localizeCatalogName(name, language), [language])
}
