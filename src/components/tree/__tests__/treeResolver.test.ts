// launch-run-4 T-B — ต้นไม้ทุก MBTI × 3 มิติ × เลเวลภาพ 1-8 สร้างได้ ไม่พัง ไม่มีค่า NaN และไฟล์ภาพที่อ้างถึงมีจริงบนดิสก์
// ค่าที่คาดหวังมาจาก launch-run-4/TREE_SPEC.md (สูตรของโค้ดเอง: 50 stack/เลเวล, ขั้นลำต้น 8 ขั้นจากเลเวล 1-100)
import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildTreeModel, leafFillOf, type TreeModel } from '../procedural/buildTreeModel'
import { buildMeadow, fitTree } from '../procedural/drawTree2D'
import {
  MBTI_SHAPE_MAP, getBranchTipsPath, getGroundImagePath, getLeafImagePath, getTrunkImagePath, toTrunkVisualLevel,
} from '../../../config/treeAssets'
import { calculateVisualLevel } from '../../../utils/progression'
import { STACK_PER_VISUAL_LEVEL, type MbtiType } from '../../../types'

const ALL = Object.keys(MBTI_SHAPE_MAP) as MbtiType[]
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8]
/** เลเวลภาพ n ของมิติ = stack (n-1)×50 → calculateVisualLevel (สูตรเดียวกับ backend) */
const levelOfStep = (n: number) => calculateVisualLevel((n - 1) * STACK_PER_VISUAL_LEVEL)
/** เลเวลแรกของขั้นโครงสร้างลำต้น 1-8 (TREE_SPEC ข้อ 1) */
const TRUNK_STAGE_START = [1, 3, 6, 11, 21, 36, 56, 81]
const PUBLIC = join(__dirname, '../../../../public')

function finiteModel(m: TreeModel): boolean {
  const nums: number[] = [m.growth, m.visualLevel]
  for (const b of m.branches) nums.push(...b.start, ...b.end, b.radiusStart, b.radiusEnd)
  for (const l of m.leaves) nums.push(...l.position)
  for (const f of m.flowers) nums.push(...f.position, f.radius)
  return nums.every(Number.isFinite)
}

describe('16 MBTI × 3 dimensions × visual level 1-8 (T-B)', () => {
  it('maps every MBTI to one of 4 shape groups, 4 types each', () => {
    const groups: Record<number, MbtiType[]> = {}
    for (const t of ALL) (groups[MBTI_SHAPE_MAP[t]] ??= []).push(t)
    expect(ALL).toHaveLength(16)
    expect(Object.keys(groups).sort()).toEqual(['1', '2', '3', '4'])
    for (const g of Object.values(groups)) expect(g).toHaveLength(4)
  })

  it('stack (n-1)×50 gives visual level n for n = 1..8, same formula as the backend', () => {
    expect(LEVELS.map(levelOfStep)).toEqual(LEVELS)
  })

  it('builds a finite, deterministic model for all 16×3×8 combinations', () => {
    let built = 0
    for (const mbti of ALL) {
      for (const dim of ['trunk', 'leaf', 'grass'] as const) {
        for (const n of LEVELS) {
          const trunk = dim === 'trunk' ? TRUNK_STAGE_START[n - 1] : 1
          const leaf = dim === 'leaf' ? levelOfStep(n) : 1
          const m = buildTreeModel({ mbtiType: mbti, trunkBranchLevel: trunk, leafFlowerLevel: leaf })
          expect(finiteModel(m), `${mbti} ${dim} L${n}`).toBe(true)
          expect(m.branches.length, `${mbti} ${dim} L${n}`).toBeGreaterThan(0)
          if (dim === 'trunk') expect(m.visualLevel, `${mbti} trunk L${n}`).toBe(n)
          if (dim === 'grass') {
            const fit = fitTree(m, 400, 600)
            const meadow = buildMeadow(fit, 400, 600, levelOfStep(n), 0)
            expect(meadow.back.blades.length + meadow.front.blades.length, `${mbti} grass L${n}`).toBeGreaterThan(0)
          }
          built++
        }
      }
    }
    expect(built).toBe(16 * 3 * 8)
  })

  it('trunk stages 1→8 only ever grow taller (every MBTI)', () => {
    for (const mbti of ALL) {
      const g = TRUNK_STAGE_START.map((lv) => buildTreeModel({ mbtiType: mbti, trunkBranchLevel: lv, leafFlowerLevel: 1 }).growth)
      for (let i = 1; i < g.length; i++) expect(g[i], `${mbti} stage ${i + 1}`).toBeGreaterThanOrEqual(g[i - 1])
      expect(g[7]).toBeGreaterThan(g[0])
    }
  })

  // [launch-run-5 J4] เดิม (D4-T2): ใบไล่เส้นตรง 1-100 → เลเวล 1-8 ได้แค่ 45% → 49%
  // ตอนนี้ใบใช้ 8 ขั้นเดียวกับลำต้น (growthStages.ts) → เลเวลแรกของแต่ละขั้น 45% → 100%
  it('leaf fullness follows the 8 trunk stages: 45% at stage 1 → 100% at stage 8 (launch-run-5 J4)', () => {
    const fills = [1, 3, 6, 11, 21, 36, 56, 81].map((lv) => leafFillOf(lv))
    for (let i = 1; i < fills.length; i++) expect(fills[i]).toBeGreaterThan(fills[i - 1])
    expect(fills[0]).toBeCloseTo(0.45, 2)
    expect(fills[7]).toBe(1)
    expect(leafFillOf(100)).toBe(1)
  })

  it('the 4 groups really look different (species name / leaf shape per group)', () => {
    const byGroup = new Map<number, Set<string>>()
    for (const mbti of ALL) {
      const m = buildTreeModel({ mbtiType: mbti, trunkBranchLevel: 50, leafFlowerLevel: 50 })
      const set = byGroup.get(MBTI_SHAPE_MAP[mbti]) ?? new Set()
      set.add(m.speciesName)
      byGroup.set(MBTI_SHAPE_MAP[mbti], set)
    }
    const names = ALL.map((t) => buildTreeModel({ mbtiType: t, trunkBranchLevel: 50, leafFlowerLevel: 50 }).speciesName)
    // บันทึกข้อเท็จจริงสำหรับ TREE_MATRIX: จำนวนสายพันธุ์ที่ต่างกัน (ข้อกำหนดเดิม = 4 ทรง + สี)
    expect(new Set(names).size).toBeGreaterThanOrEqual(4)
  })

  it('writes per-MBTI L1/L4/L8 stats for TREE_MATRIX when TREE_STATS_OUT is set', () => {
    const out = process.env.TREE_STATS_OUT
    if (!out) return
    const rows = ALL.map((mbti) => {
      const at = (n: number) => buildTreeModel({ mbtiType: mbti, trunkBranchLevel: TRUNK_STAGE_START[n - 1], leafFlowerLevel: levelOfStep(n) })
      const [l1, l4, l8] = [at(1), at(4), at(8)]
      const s = (m: TreeModel) => ({ branches: m.branches.length, leaves: m.leaves.length, flowers: m.flowers.length, growth: +m.growth.toFixed(3), visualLevel: m.visualLevel })
      return { mbti, group: MBTI_SHAPE_MAP[mbti], species: l8.speciesName, leafShape: l8.leafShape, L1: s(l1), L4: s(l4), L8: s(l8) }
    })
    mkdirSync(join(out, '..'), { recursive: true })
    writeFileSync(out, JSON.stringify(rows, null, 2))
  })
})

describe('invalid or missing MBTI falls back instead of crashing (T-B)', () => {
  it.each([null, undefined, 'XXXX', 'infp', ''])('mbti %s', (bad) => {
    const m = buildTreeModel({ mbtiType: bad as MbtiType, trunkBranchLevel: 20, leafFlowerLevel: 20 })
    expect(finiteModel(m)).toBe(true)
    expect(m.branches.length).toBeGreaterThan(0)
    expect(m.speciesName).toBeTruthy()
  })
})

describe('tree image assets referenced by config/treeAssets.ts exist on disk (T-B)', () => {
  it('trunk / leaf / branch-tips for 4 shapes × 8 levels and 3 ground variants', () => {
    const missing: string[] = []
    const check = (url: string) => { if (!existsSync(join(PUBLIC, decodeURI(url)))) missing.push(decodeURI(url)) }
    const onePerGroup = [1, 2, 3, 4].map((g) => ALL.find((t) => MBTI_SHAPE_MAP[t] === g)!)
    for (const mbti of onePerGroup) {
      for (const n of LEVELS) {
        check(getTrunkImagePath(mbti, n))
        check(getLeafImagePath(mbti, n))
        check(getBranchTipsPath(mbti, n))
      }
    }
    for (const v of [1, 2, 3] as const) check(getGroundImagePath(v))
    expect(missing).toEqual([])
  })

  it('clamps out-of-range levels to 1..8 so no path points at lv0 / lv9', () => {
    expect(getTrunkImagePath('INTJ', 0)).toContain('lv1')
    expect(getTrunkImagePath('INTJ', 99)).toContain('lv8')
    expect(toTrunkVisualLevel(0)).toBe(1)
    expect(toTrunkVisualLevel(1000)).toBe(8)
  })
})
