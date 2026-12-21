/*  [launch-run-8 D7-04=A] การ์ดข้อความในฉากรับต้นกล้า: พื้นเขียวเข้ม (--g800) โปร่ง 70% แทนขาวโปร่ง 22%
    ตัวอักษรขาวต้องได้ ≥4.5:1 แม้ฉากข้างหลังเป็นสีขาวล้วน (กรณีแย่สุด) · วัดพิกเซลจริงด้วย e2e/plantintro-contrast.pw.ts */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = join(__dirname, '..', '..')
const css = readFileSync(join(SRC, 'components', 'dashboard', 'PlantIntro.css'), 'utf8')
const tokens = readFileSync(join(SRC, 'index.css'), 'utf8')

const lum = (rgb: number[]) => {
  const c = rgb.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const hex = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))

describe('PlantIntro message card', () => {
  const block = css.slice(css.indexOf('.plant-intro__message {'), css.indexOf('}', css.indexOf('.plant-intro__message {')))
  it('uses the --g800 token (no raw colour) and keeps the frosted blur', () => {
    const m = block.match(/background: color-mix\(in srgb, var\(--g800\) (\d+)%, transparent\);/)
    expect(m).not.toBeNull()
    expect(block).toContain('backdrop-filter: blur(14px)')
    expect(block).not.toMatch(/background: rgba\(255, 255, 255/)
  })
  it('white text reaches 4.5:1 even over a pure white scene', () => {
    const pct = Number(block.match(/var\(--g800\) (\d+)%/)![1]) / 100
    const g800 = hex(tokens.match(/--g800: #([0-9A-Fa-f]{6})/)![1])
    const mixed = g800.map((g) => pct * g + (1 - pct) * 255)
    expect((1.05) / (lum(mixed) + 0.05)).toBeGreaterThanOrEqual(4.5)
  })
})
