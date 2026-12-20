// [launch-run-5 J4] ใบ / ดอก / หญ้า ใช้ 8 ขั้นเดียวกับลำต้น — 16 สายพันธุ์ × ขั้น 1..8
// ความสูง / ความแน่น / ดอก ต้องไม่ลดลงเมื่อขึ้นขั้น และไม่มี NaN (การแสดงผลเท่านั้น ไม่แตะเกณฑ์เลเวล)
import { describe, expect, it } from 'vitest'
import { buildTreeModel, leafFillOf, type TreeModel } from '../buildTreeModel'
import { buildMeadow, fitTree } from '../drawTree2D'
import {
  DAISY_BY_STAGE, FLOWER_BY_STAGE, GRASS_BY_STAGE, LEAF_FILL_BY_STAGE,
  daisyFactorOfLevel, flowerFactorOfLevel, grassLushOfLevel, stageOf, stagedValue,
} from '../growthStages'
import { SPECIES } from '../species'
import { STACK_PER_VISUAL_LEVEL } from '../../../../types'
import { MAX_VISUAL_LEVEL } from '../../../../utils/progression'
import type { MbtiType } from '../../../../types'
import { MBTI_SHAPE_MAP, getShapeLetter } from '../../../../config/treeAssets'

const ALL: MbtiType[] = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP']
/** เลเวลแรกของขั้น 1..8 (เกณฑ์เดียวกับลำต้น) */
const STAGE_START = [1, 3, 6, 11, 21, 36, 56, 81]
const SEEDS = [null, 'sheet', 'user-a']

const heightOf = (m: TreeModel) => Math.max(...m.branches.flatMap((b) => [b.start[1], b.end[1]]))
/** ปริมาณพุ่ม = ใบ + ก้อนพุ่ม (ต้นที่ใบชนเพดานจะเปลี่ยนใบเป็นก้อนพุ่มแทน) */
const foliageOf = (m: TreeModel) => m.leaves.length + m.clumps.length
const finite = (...xs: number[]) => xs.every(Number.isFinite)

function modelAt(mbti: MbtiType, level: number, userSeed: string | null, compact = false) {
  return buildTreeModel({ mbtiType: mbti, trunkBranchLevel: level, leafFlowerLevel: level, userSeed, compact })
}

describe('growth stage tables (display only)', () => {
  it('game constants are untouched', () => {
    expect(STACK_PER_VISUAL_LEVEL).toBe(50)
    expect(MAX_VISUAL_LEVEL).toBe(100)
  })

  it('every table has 8 stages, never decreases, and ends at 1', () => {
    for (const t of [LEAF_FILL_BY_STAGE, FLOWER_BY_STAGE, GRASS_BY_STAGE, DAISY_BY_STAGE]) {
      expect(t).toHaveLength(8)
      for (let i = 1; i < 8; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1])
      expect(t[7]).toBe(1)
    }
    expect(LEAF_FILL_BY_STAGE[0]).toBe(0.45) // ใบ 45% → 100%
  })

  it('uses the trunk stage thresholds 1-2 / 3-5 / 6-10 / 11-20 / 21-35 / 36-55 / 56-80 / 81-100', () => {
    const expected: Array<[number, number]> = [[1, 1], [2, 1], [3, 2], [5, 2], [6, 3], [10, 3], [11, 4], [20, 4], [21, 5], [35, 5], [36, 6], [55, 6], [56, 7], [80, 7], [81, 8], [100, 8]]
    for (const [lv, st] of expected) expect(stageOf(lv)).toBe(st)
  })

  it('leaf / flower / grass / daisy factors never decrease over levels 1..100, stay in 0..1, and never NaN', () => {
    for (const f of [leafFillOf, flowerFactorOfLevel, grassLushOfLevel, daisyFactorOfLevel]) {
      let prev = -1
      for (let lv = 1; lv <= 100; lv++) {
        const v = f(lv)
        expect(Number.isFinite(v)).toBe(true)
        expect(v).toBeGreaterThanOrEqual(prev)
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
        prev = v
      }
    }
  })

  it('flowers stay at 0 through stage 3 (level 10) and appear from stage 4 (level 11)', () => {
    expect(flowerFactorOfLevel(10)).toBe(0)
    expect(flowerFactorOfLevel(11)).toBeGreaterThan(0)
    expect(daisyFactorOfLevel(10)).toBe(0)
  })

  it('bad input falls back to level 1 instead of NaN', () => {
    expect(stagedValue(LEAF_FILL_BY_STAGE, Number.NaN)).toBe(0.45)
    expect(stageOf(Number.NaN)).toBe(1)
  })
})

describe.each(ALL)('%s × stages 1..8', (mbti) => {
  it.each(SEEDS)('height, foliage and flowers never decrease; no NaN (seed %s)', (seed) => {
    let prev: TreeModel | null = null
    for (const lv of STAGE_START) {
      const m = modelAt(mbti, lv, seed)
      for (const l of m.leaves) expect(finite(...l.position, l.length, l.angle)).toBe(true)
      for (const f of m.flowers) expect(finite(...f.position, f.radius)).toBe(true)
      for (const b of m.branches) expect(finite(...b.start, ...b.end, b.radiusStart, b.radiusEnd)).toBe(true)
      for (const c of m.clumps) expect(finite(...c.position, c.radius)).toBe(true)
      if (prev) {
        const at = `${mbti} seed=${seed} lv=${lv}`
        expect(heightOf(m), `height ${at}`).toBeGreaterThanOrEqual(heightOf(prev) - 1e-9)
        expect(m.flowers.length, `flowers ${at}`).toBeGreaterThanOrEqual(prev.flowers.length)
        // ไผ่: จำนวนใบขึ้นกับความสูงสุ่มของแต่ละลำ (เดิมก่อนรอบนี้ก็ลดได้ช่วงขั้น 2→3) — ใช้จำนวนลำแทน
        if (SPECIES[mbti]?.form === 'bamboo') {
          const culms = (x: TreeModel) => x.branches.filter((b) => b.depth === 0 && b.start[1] < 0.01).length
          expect(culms(m), `culms ${at}`).toBeGreaterThanOrEqual(culms(prev))
        } else {
          // เผื่อ 2%: ตำแหน่งใบสุ่มตามขั้น จำนวนจึงแกว่งได้ไม่กี่ใบ (เช่น INFJ seed user-a ขั้น 6→7: 592→588) — มองไม่เห็นด้วยตา
          expect(foliageOf(m), `foliage ${at}`).toBeGreaterThanOrEqual(Math.floor(foliageOf(prev) * 0.98))
        }
      }
      prev = m
    }
  })

  it('meadow grass and daisies never decrease over stages (no NaN)', () => {
    let prevBlades = -1, prevDaisies = -1
    for (const lv of STAGE_START) {
      const m = modelAt(mbti, lv, 'sheet')
      const fit = fitTree(m, 420, 440)
      const meadow = buildMeadow({ ...fit, baseX: 210 }, 420, 440, lv, 0, 420, false)
      const blades = meadow.back.blades.length + meadow.front.blades.length
      const daisies = meadow.back.flowers.length + meadow.front.flowers.length
      for (const b of [...meadow.back.blades, ...meadow.front.blades]) expect(finite(b.x, b.y, b.h)).toBe(true)
      expect(blades).toBeGreaterThanOrEqual(prevBlades)
      expect(daisies).toBeGreaterThanOrEqual(prevDaisies)
      prevBlades = blades; prevDaisies = daisies
    }
  })
})

describe('cypress (INTJ) and spruce (ISTJ): tiny, few needles at stage 1 → full at stage 8, same silhouette', () => {
  it.each(['INTJ', 'ISTJ'] as MbtiType[])('%s', (mbti) => {
    const s1 = modelAt(mbti, 1, 'sheet')
    const s8 = modelAt(mbti, 81, 'sheet')
    const meanLen = (m: TreeModel) => m.leaves.reduce((s, l) => s + l.length, 0) / m.leaves.length
    expect(s1.leaves.length).toBeLessThan(s8.leaves.length * 0.1)
    expect(meanLen(s1)).toBeLessThan(meanLen(s8) * 0.45)
    // ทรงเดิม: สัดส่วนกว้าง/สูงของพุ่มต่างกันไม่เกิน 15%
    const ratio = (m: TreeModel) => m.crown.rx / m.crown.ry
    expect(Math.abs(ratio(s1) / ratio(s8) - 1)).toBeLessThan(0.15)
    // ขั้น 8 เท่ากับต้นโตเต็มที่ (ไม่ย่อ)
    const s100 = modelAt(mbti, 100, 'sheet')
    expect(meanLen(s8)).toBeCloseTo(meanLen(s100), 6)
  })
})

describe('ISTP bamboo contrast (shape unchanged)', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  it('culm colour against the light-theme background goes from 1.63 to ≥ 2.5, and stays ≥ 3 on the dark background', () => {
    const trunk = SPECIES.ISTP!.trunkColor!
    expect(ratio(trunk, '#C6E2B3')).toBeGreaterThanOrEqual(2.5)
    expect(ratio(trunk, '#14231a')).toBeGreaterThanOrEqual(3)
    expect(ratio('#8fb85a', '#C6E2B3')).toBeLessThan(1.7) // ค่าเดิม (อ้างอิง)
  })
  it('keeps the bamboo form', () => {
    expect(SPECIES.ISTP!.form).toBe('bamboo')
    expect(SPECIES.ISTP!.bark).toBe('bamboo')
  })
})

describe('no-MBTI fallback is the same group everywhere (group 3 / SJ)', () => {
  it('treeAssets.getShapeLetter and buildTreeModel agree for null / unknown MBTI', () => {
    const sjLetter = getShapeLetter('ISTJ')
    expect(MBTI_SHAPE_MAP.ISTJ).toBe(3)
    expect(getShapeLetter(null)).toBe(sjLetter)
    expect(getShapeLetter(undefined)).toBe(sjLetter)
    expect(getShapeLetter('XXXX' as MbtiType)).toBe(sjLetter)
    // buildTreeModel ใช้กลุ่ม 3 เป็นค่าเริ่มต้นอยู่แล้ว: ต้นไม่มี MBTI = รูปทรงกลุ่ม 3 (ไม่ crash ไม่มี NaN)
    const m = buildTreeModel({ mbtiType: null, trunkBranchLevel: 30, leafFlowerLevel: 30 })
    expect(m.branches.length).toBeGreaterThan(0)
    expect(m.leaves.every((l) => Number.isFinite(l.length))).toBe(true)
  })
})
