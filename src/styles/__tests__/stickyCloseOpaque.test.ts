/*  [launch-run-8 P3] ตั้งค่า › หน้าย่อย: ปุ่ม "ปิด" แบบ sticky เคยพื้นโปร่งใส คำว่า "ปิด" ซ้อนบนช่องกรอกตอนเลื่อน
    (qa-screenshots/d707-focus-settings-{light,dark}.png) → พื้นทึบ --bg เฉพาะปุ่มนี้ */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = readFileSync(join(__dirname, '..', '..', 'components', 'settings', 'SettingsModal.tsx'), 'utf8')

describe('settings sub-page sticky close button', () => {
  it('has an opaque page-coloured background', () => {
    const line = src.split('\n').find((l) => l.includes('data-testid="submodal-close"'))!
    expect(line).toContain("position: 'sticky'")
    expect(line).toContain("background: 'var(--bg)'")
  })
  it('the shared logout button style stays transparent (only the sticky one changes)', () => {
    expect(src).toMatch(/\.settings-logout-btn \{[^}]*background: transparent;/)
  })
})
