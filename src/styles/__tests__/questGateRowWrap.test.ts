/*  [launch-run-8 P3] หน้าเลือกเควส (QuestGateView) จอ 320px EN: ป้าย "Check in first" บีบชื่อเควสเหลือ 67px (คำละบรรทัด)
    แก้: ≤400px แถวขึ้นบรรทัดใหม่ได้ ชื่อกว้างอย่างน้อย 120px ป้ายตัวแรกชิดขวาบรรทัดถัดไป
    วัดจริง e2e/truncation-scan.pw.ts: squeezed 1 → 0 (320 EN แท็บสุขภาพจิต) */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = readFileSync(join(__dirname, '..', '..', 'components', 'quest', 'QuestGateView.tsx'), 'utf8')

describe('quest gate rows on narrow screens', () => {
  const block = src.slice(src.indexOf('@media (max-width: 400px) {'), src.indexOf('@media (max-width: 400px) {') + 260)
  it('a ≤400px block exists', () => {
    expect(block.startsWith('@media (max-width: 400px) {')).toBe(true)
  })
  it('row wraps, title keeps 120px, first chip after the title goes right', () => {
    expect(block).toContain('.quest-gate-view__row { flex-wrap: wrap; row-gap: 4px; }')
    expect(block).toContain('.quest-gate-view__row-title { flex: 1 1 120px; }')
    expect(block).toContain('.quest-gate-view__row-title + * { margin-left: auto; }')
  })
  it('wider screens keep the original single-line rule', () => {
    expect(src).toContain('flex: 1; min-width: 0; font-family: var(--font-display); font-weight: 700; font-size: 20px;')
  })
})
