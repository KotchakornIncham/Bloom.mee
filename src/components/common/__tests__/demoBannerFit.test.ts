/*  [launch-run-8 P3] แถบ "โหมดทดลอง" ที่จอ 320px ภาษาอังกฤษ: ปุ่ม "Exit to log in" เคยล้นขอบขวา (245..333 / 320)
    แถบเป็น nowrap — ต้องย่อตัวอักษรตามความกว้างจอ (clamp) และปุ่มไม่หดจนตัวหนังสือล้นปุ่ม
    วัดของจริงด้วย e2e/truncation-scan.pw.ts (320/360/390 × TH/EN = ไม่ล้นจอ) */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = readFileSync(join(__dirname, '..', 'DemoModeBanner.tsx'), 'utf8')

describe('DemoModeBanner fits narrow screens', () => {
  it('banner font scales with the viewport (min 10px, max 12px as before)', () => {
    expect(src).toContain("fontSize: 'clamp(10px, 3.3vw, 12px)'")
  })
  it('exit button inherits the scaled size, keeps a 28px tap height and does not shrink', () => {
    expect(src).toMatch(/fontSize: 'inherit', cursor: 'pointer', minHeight: 28, whiteSpace: 'nowrap', flexShrink: 0/)
  })
})
