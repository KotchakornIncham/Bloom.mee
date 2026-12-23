// @vitest-environment jsdom
/*  [launch-run-10 D9-01] ชื่อผู้ใช้บนภาพแชร์: มี/ไม่มีชื่อ · ชื่อยาวตัด … ตามความกว้าง · ไทยซ้อนวรรณยุกต์/อีโมจิไม่หัก
    · คอนทราสต์ตัวอักษรกับฟ้าช่วงบนทั้งสองธีม · ภาพจริงตรวจด้วย e2e/share-tree.pw.ts */
import { describe, expect, it } from 'vitest'
import { buildTreeModel } from '../../components/tree/procedural/buildTreeModel'
import { drawTreeShareScene, fitTextToWidth, graphemes, SHARE_SKY, SHARE_TEXT, shareDisplayName, type TreeShareInput } from '../shareTreeImage'

/** ctx ปลอม: ความกว้างตัวอักษร = 10px ต่อ grapheme (พอให้ทดสอบการตัดได้แน่นอน) */
function fakeCtx() {
  const texts: { text: string; font: string; y: number }[] = []
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    setTransform() {}, fillRect() {}, drawImage() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: (t: string) => ({ width: graphemes(t).length * 10 }),
    fillText(text: string, _x: number, y: number) { texts.push({ text, font: ctx.font, y }) },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts }
}
const input = (displayName: string | null): TreeShareInput => ({
  model: buildTreeModel({ mbtiType: 'INTJ', trunkBranchLevel: 3, leafFlowerLevel: 3, compact: false, userSeed: 'u1' }), grassSoilLevel: 1, dryness: 0, bareGround: true, dark: false,
  caption: 'ต้นไม้แห่งชีวิตของฉัน 🌱', displayName,
})

describe('shareDisplayName', () => {
  it('uses the username as-is', () => expect(shareDisplayName('กชกร')).toBe('กชกร'))
  it('trims and collapses whitespace / control chars', () => expect(shareDisplayName('  Mint \n Choc ')).toBe('Mint Choc'))
  it('empty / placeholder → no name', () => {
    expect(shareDisplayName('')).toBeNull()
    expect(shareDisplayName(null)).toBeNull()
    expect(shareDisplayName('ผู้มาเยือน')).toBeNull()
  })
  it('anything with "@" (e-mail) is never printed', () => expect(shareDisplayName('someone@example.com')).toBeNull())
  it('keeps emoji ZWJ sequences', () => expect(shareDisplayName('ครอบครัว 👨‍👩‍👧')).toBe('ครอบครัว 👨‍👩‍👧'))
})

describe('graphemes / fitTextToWidth', () => {
  const ctx = { measureText: (t: string) => ({ width: graphemes(t).length * 10 }) }
  it('Thai stacked marks stay on their consonant', () => {
    for (const g of graphemes('ปิ่นปั้นผู้ยิ่งใหญ่')) expect(/^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(g)).toBe(false)
  })
  it('short text untouched', () => expect(fitTextToWidth(ctx, 'Mint', 100)).toBe('Mint'))
  it('long English cut with …', () => {
    const out = fitTextToWidth(ctx, 'Supercalifragilisticexpialidocious', 100)
    expect(out.endsWith('…')).toBe(true)
    expect(ctx.measureText(out).width).toBeLessThanOrEqual(100)
  })
  it('long Thai never ends on a dangling tone mark/vowel', () => {
    const out = fitTextToWidth(ctx, 'ปิ่นปั้นผู้ยิ่งใหญ่ที่สุดในปฐพีนี้', 80)
    expect(out.endsWith('…')).toBe(true)
    const body = out.slice(0, -1)
    // ตัวท้ายก่อน … ต้องเป็น grapheme ที่ครบ (พยัญชนะ+สระ/วรรณยุกต์) = ข้อความเดิมตัดตรงขอบ grapheme
    const full = graphemes('ปิ่นปั้นผู้ยิ่งใหญ่ที่สุดในปฐพีนี้')
    expect(full.slice(0, graphemes(body).length).join('')).toBe(body)
    expect(ctx.measureText(out).width).toBeLessThanOrEqual(80)
  })
  it('emoji are not split in half', () => {
    const out = fitTextToWidth(ctx, '🌳🌳🌳👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧🌳🌳', 60)
    expect(out.endsWith('…')).toBe(true)
    expect(out).not.toMatch(/\u200D…$/)
    // ไม่มี surrogate ครึ่งตัว (อีโมจิหัก)
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(out)).toBe(false)
  })
})

describe('drawTreeShareScene text layout', () => {
  it('with a name: app name, the name, then the caption', () => {
    const { ctx, texts } = fakeCtx()
    drawTreeShareScene(ctx, input('กชกร'))
    expect(texts.map((t) => t.text)).toEqual(['ARBOR HORIZON', 'กชกร', 'ต้นไม้แห่งชีวิตของฉัน 🌱'])
    expect(texts[1].font).toMatch(/^700 58px/)
  })
  it('without a name: original layout (big app name + caption), no empty slot', () => {
    const { ctx, texts } = fakeCtx()
    drawTreeShareScene(ctx, input(null))
    expect(texts.map((t) => t.text)).toEqual(['ARBOR HORIZON', 'ต้นไม้แห่งชีวิตของฉัน 🌱'])
    expect(texts[0].font).toMatch(/^700 64px/)
  })
  it('a very long name is cut to fit the image width (960px)', () => {
    const { ctx, texts } = fakeCtx()
    drawTreeShareScene(ctx, input('ก'.repeat(200)))
    expect(texts[1].text.endsWith('…')).toBe(true)
    expect(graphemes(texts[1].text).length * 10).toBeLessThanOrEqual(960)
  })
})

/* คอนทราสต์ WCAG ของตัวอักษรกับฟ้าที่ความสูงของข้อความ (y ≤ 200px จาก 1350) */
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
const lum = (c: string) => { const [r, g, b] = rgb(c).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const mix = (a: string, b: string, t: number) => '#' + rgb(a).map((x, i) => Math.round((x + (rgb(b)[i] - x) * t) * 255).toString(16).padStart(2, '0')).join('')
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('text contrast on the sky', () => {
  for (const theme of ['light', 'dark'] as const) {
    it(`${theme}: name ≥ 4.5:1 and caption ≥ 4.5:1 at every text line`, () => {
      const [[, top], [at, mid]] = SHARE_SKY[theme]
      for (const y of [56, 150, 210]) {
        const bg = mix(top, mid, y / 1350 / at)
        expect(contrast(SHARE_TEXT[theme].strong, bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(SHARE_TEXT[theme].soft, bg)).toBeGreaterThanOrEqual(4.5)
      }
    })
  }
})
