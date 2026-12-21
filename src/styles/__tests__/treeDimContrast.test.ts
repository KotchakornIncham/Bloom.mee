/*  [launch-run-7 L6 / D5-05=B] ตัวเลขสีประจำมิติในหน้าข้อมูลต้นไม้ใช้ token สีตัวอักษร (เข้มขึ้นในเฉดเดิมเฉพาะโหมดสว่าง)
    ค่าคอนทราสต์จริงวัดด้วย e2e/contrast-r5.pw.ts (launch-run-7/j2-contrast-pages-*) — เทสนี้กันถอยกลับไปใช้สีหลอดกับตัวเลข */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = join(__dirname, '..', '..')
const css = readFileSync(join(SRC, 'index.css'), 'utf8')
const panel = readFileSync(join(SRC, 'components', 'tree', 'TreeStatsPanel.tsx'), 'utf8')

describe('tree info dimension text colours', () => {
  it.each(['--dim-trunk-text', '--dim-grass-text', '--dim-leaf-text'])('%s is declared for light (mixed darker) and dark (original)', (name) => {
    const decls = [...css.matchAll(new RegExp(`${name}:\\s*([^;]+);`, 'g'))].map((m) => m[1].trim())
    expect(decls).toHaveLength(2)
    expect(decls[0]).toMatch(/^color-mix\(in srgb, var\(--(b500|g600|purple)\) \d+%, var\(--fixed-black\)\)$/)
    expect(decls[1]).toMatch(/^var\(--(b500|g600|purple)\)$/)
  })
  it('growth numbers and the Level value use the text tokens, bars keep the identity colours', () => {
    expect(panel).toContain("color: s.text }}>{Math.round(s.val)}%")
    expect(panel).toMatch(/label: t\('stats.level'\), val: `Lv.\$\{userData.level\}`, color: 'var\(--dim-trunk-text\)'/)
    expect(panel).toContain("background: s.color")
  })
})
