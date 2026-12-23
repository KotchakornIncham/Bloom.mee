// @vitest-environment jsdom
/*  [launch-run-10 D9-06] ภาพแชร์: ใส่ filter เหี่ยวเฉพาะชั้นลำต้น/ใบ และความทึบใบตอน dying · ปกติ = ไม่แตะพิกเซล */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildTreeModel } from '../../components/tree/procedural/buildTreeModel'
import { drawTreeShareScene, type TreeShareInput } from '../shareTreeImage'
import { LEAF_DYING_OPACITY, LEAF_HEALTH_FILTER, TRUNK_HEALTH_FILTER } from '../../components/tree/treeHealth'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
// jsdom ไม่มี Path2D — ตัววาดใช้สร้างรูปทรง (ctx ปลอมไม่ได้วาดจริงอยู่แล้ว)
const stubPath2D = () => vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} bezierCurveTo() {} quadraticCurveTo() {} arc() {} ellipse() {} closePath() {} rect() {} addPath() {} })

/** ทุก canvas ชั้นได้ ctx ปลอมที่จดว่าถูกอ่าน/เขียนพิกเซลไหม · ctx หลักจด globalAlpha ตอนซ้อนแต่ละชั้น */
function run(extra: Partial<TreeShareInput>) {
  stubPath2D()
  const layers: { reads: number; writes: number }[] = []
  const origCreate = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    if (tag !== 'canvas') return origCreate(tag)
    const rec = { reads: 0, writes: 0 }
    layers.push(rec)
    const fake = new Proxy({}, {
      get: (_t, k) => {
        if (k === 'getImageData') return () => { rec.reads++; return { data: new Uint8ClampedArray([70, 150, 60, 255]) } }
        if (k === 'putImageData') return () => { rec.writes++ }
        if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} })
        if (k === 'measureText') return () => ({ width: 10 })
        return typeof k === 'string' && /^[a-z]/.test(k) && !['canvas', 'globalAlpha', 'fillStyle', 'strokeStyle', 'lineWidth', 'font', 'globalCompositeOperation', 'lineCap', 'lineJoin', 'shadowBlur', 'shadowColor', 'filter', 'textAlign', 'textBaseline'].includes(k) ? () => {} : undefined
      },
      set: () => true,
    })
    const el = origCreate('canvas')
    ;(el as unknown as { getContext: () => unknown }).getContext = () => fake
    return el
  }) as typeof document.createElement)
  const alphas: number[] = []
  let alpha = 1
  const main = {
    set globalAlpha(v: number) { alpha = v }, get globalAlpha() { return alpha },
    setTransform() {}, fillRect() {}, fillText() {}, measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    drawImage() { alphas.push(alpha) },
  } as unknown as CanvasRenderingContext2D
  drawTreeShareScene(main, {
    model: buildTreeModel({ mbtiType: 'ISTP', trunkBranchLevel: 40, leafFlowerLevel: 40, compact: false, userSeed: 'u' }),
    grassSoilLevel: 40, dryness: 0, bareGround: false, dark: false, caption: 'c', ...extra,
  })
  return { layers, alphas }
}

describe('share image wilt layers', () => {
  it('healthy (no filters): no pixel work, every layer opaque', () => {
    const { layers, alphas } = run({})
    expect(layers.every((l) => l.reads === 0 && l.writes === 0)).toBe(true)
    expect(alphas).toEqual([1, 1, 1, 1, 1])
  })
  it('wilting: only the trunk (3rd) and foliage (5th) layers are filtered', () => {
    const { layers } = run({ branchFilter: TRUNK_HEALTH_FILTER.wilting, foliageFilter: LEAF_HEALTH_FILTER.wilting })
    expect(layers.map((l) => l.writes)).toEqual([0, 0, 1, 0, 1])
  })
  it('dying: foliage drawn at the same opacity as on screen', () => {
    const { alphas } = run({ branchFilter: TRUNK_HEALTH_FILTER.dying, foliageFilter: LEAF_HEALTH_FILTER.dying, foliageOpacity: LEAF_DYING_OPACITY })
    expect(alphas).toEqual([1, 1, 1, 1, LEAF_DYING_OPACITY])
  })
  it("'none' strings are treated as healthy", () => {
    const { layers } = run({ branchFilter: 'none', foliageFilter: 'none' })
    expect(layers.every((l) => l.writes === 0)).toBe(true)
  })
})
