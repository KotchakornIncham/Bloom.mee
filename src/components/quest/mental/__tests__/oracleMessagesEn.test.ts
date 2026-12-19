/*  [launch-run-3 งาน A] ผลไพ่ทิพย์ภาษาอังกฤษ: คลังอังกฤษต้องเรียงตรงกับคลังไทยทุกช่อง และไม่มีอักษรไทย
    · seed เดิมได้ index เดิมทั้งสองภาษา · ชื่อ/ภารกิจของไพ่ทุกใบมีคำแปล */
import { describe, expect, it } from 'vitest'
import { ORACLE_POOLS, generateOracleMessage } from '../oracleMessageGenerator'
import { ORACLE_CARDS } from '../oracleCardData'
import { PHRASES_EN } from '../../../../i18n/phrasesEn'

const THAI = /[\u0E00-\u0E7F]/

describe('oracle messages in English', () => {
  it('EN pools mirror the Thai pools exactly (same moods, same lengths) and contain no Thai', () => {
    for (const key of ['PREFIXES', 'CORE_LINES', 'SUFFIXES'] as const) {
      const th = ORACLE_POOLS.th[key], en = ORACLE_POOLS.en[key]
      expect(Object.keys(en).sort()).toEqual(Object.keys(th).sort())
      for (const mood of Object.keys(th) as (keyof typeof th)[]) {
        expect(en[mood].length, `${key}.${mood}`).toBe(th[mood].length)
        expect(en[mood].filter((s) => THAI.test(s))).toEqual([])
      }
    }
  })

  it('generates an all-English message for every card and mood', () => {
    for (const card of ORACLE_CARDS) {
      for (const mood of Object.keys(ORACLE_POOLS.th.PREFIXES) as (keyof typeof ORACLE_POOLS.th.PREFIXES)[]) {
        const msg = generateOracleMessage(card, mood, `seed-${card.id}-${mood}`, 'en', PHRASES_EN[card.title])
        expect(THAI.test(msg), msg).toBe(false)
        expect(msg.split('\n')).toHaveLength(3)
      }
    }
  })

  it('keeps the Thai output unchanged by default', () => {
    const card = ORACLE_CARDS[0]
    const th = generateOracleMessage(card, 'SAD', 'fixed-seed')
    expect(th).toContain(`"${card.title}"`)
    expect(THAI.test(th)).toBe(true)
  })

  it('every card title and 2-minute task has a translation', () => {
    const missing = ORACLE_CARDS.flatMap((c) => [c.title, c.twoMinuteTask]).filter((s) => !PHRASES_EN[s])
    expect(missing).toEqual([])
  })
})
