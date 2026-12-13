/*  [launch 3.6] ชื่อเควส/เหรียญตรา/ไอเทม ไทย→อังกฤษ ในโหมดอังกฤษ ไม่พบ = ชื่อเดิม */
import { describe, expect, it } from 'vitest'
import { ITEM_NAMES_EN, badgeTitleEn, localizeCatalogName } from '../catalogNames'
import { ALL_QUESTS } from '../../config/questCatalog'
import { DECORATION_ITEM_META } from '../../config/decorationItems'

describe('localizeCatalogName', () => {
  it('Thai mode returns the name unchanged', () => {
    expect(localizeCatalogName('มังกรไฟ', 'th')).toBe('มังกรไฟ')
  })

  it('English mode translates quest, item and seed-only names', () => {
    const quest = ALL_QUESTS.find((q) => q.code === 'phys-hydration-drop')!
    expect(localizeCatalogName(quest.titleTh, 'en')).toBe('Hydration Drop')
    expect(localizeCatalogName('มังกรไฟ', 'en')).toBe('Fire Dragon')
    expect(localizeCatalogName('Mood Check-in ก่อนนอน', 'en')).toBe('Bedtime Mood Check-in')
  })

  it('unknown names fall back to the original; empty stays empty', () => {
    expect(localizeCatalogName('ชื่อที่ไม่มีในพจนานุกรม', 'en')).toBe('ชื่อที่ไม่มีในพจนานุกรม')
    expect(localizeCatalogName(undefined, 'en')).toBe('')
  })

  it('every decoration item has an English name', () => {
    expect(Object.keys(DECORATION_ITEM_META).filter((code) => !ITEM_NAMES_EN[code])).toEqual([])
  })

  it('every quest in the catalog has an English title', () => {
    expect(ALL_QUESTS.filter((q) => !q.title).map((q) => q.code)).toEqual([])
  })

  it('badge titles resolve for catalog and seed-only codes', () => {
    expect(badgeTitleEn('mirror-of-truth')).toBe('Mirror of Truth')
    expect(badgeTitleEn('gratitude-aura')).toBe('Aura Unlocked')
  })
})
