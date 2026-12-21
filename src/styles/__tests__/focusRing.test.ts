/*  [launch-run-8 D7-07=A] ช่องกรอกที่ปิด outline แบบ inline ต้องยังมีกรอบโฟกัส: กฎกลางใน index.css (!important ชนะ inline)
    ใช้ token --focus-ring (สว่าง --g700 · มืด --g500) ≥3:1 · e2e/focus-rings.pw.ts วัดของจริง (ตั้งค่า/เช็คอินอารมณ์) */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const css = readFileSync(join(__dirname, '..', '..', 'index.css'), 'utf8')

const lum = (h: string) => {
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const tok = (name: string) => css.match(new RegExp(`${name}: #([0-9A-Fa-f]{6})`))![1]

describe('central focus ring for text fields', () => {
  it('rule covers input/textarea/select, wins over inline outline:none, and skips fields with their own indicator', () => {
    expect(css).toContain(':is(input, textarea, select):focus-visible:not(.qg-input, .qg-textarea, .qg-select, .story-header__search input) {')
    expect(css).toMatch(/outline: 2px solid var\(--focus-ring\) !important;/)
  })
  it('--focus-ring is declared for light (--g700) and dark (--g500)', () => {
    const decls = [...css.matchAll(/--focus-ring:\s*([^;]+);/g)].map((m) => m[1].trim())
    expect(decls).toEqual(['var(--g700)', 'var(--g500)'])
  })
  it('ring colours reach 3:1 against the field backgrounds', () => {
    expect(ratio(tok('--g700'), 'FFFFFF')).toBeGreaterThanOrEqual(3)
    expect(ratio(tok('--g700'), 'C6E2B3')).toBeGreaterThanOrEqual(3)
    expect(ratio(tok('--g500'), '1F3328')).toBeGreaterThanOrEqual(3)
  })
})
