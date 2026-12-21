/*  [launch-run-8 P3] กระดานจัดอันดับข้างจอที่ 320px: แผงกว้าง 44vw (140px) ชื่อเหลือ 26–32px → "สิ…", "ช…" (ถูกตัด 7/8 แถว)
    แก้: ความกว้างอ่านจาก --lb-panel-w (ค่าเริ่ม 44vw เท่าเดิม) และ Dashboard.css ตั้ง 50vw เฉพาะจอ ≤380px
    ผลจริง (e2e/truncation-scan.pw.ts): 320px เหลือถูกตัด 1 แถว (ชื่อยาวสุด ขาด 1 ตัวท้าย) · 360/390 = 0 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..', '..', '..')
const panel = readFileSync(join(root, 'components', 'leaderboard', 'LeaderboardPanel.tsx'), 'utf8')
const dash = readFileSync(join(root, 'components', 'dashboard', 'Dashboard.css'), 'utf8')

describe('leaderboard side panel on narrow screens', () => {
  it('panel width reads --lb-panel-w with the old 44vw as default (wider screens unchanged)', () => {
    expect(panel).toContain("width: collapsed ? 0 : 'min(190px, var(--lb-panel-w, 44vw))'")
  })
  it('≤380px widens only the left panel to 50vw (max-width and the width variable together)', () => {
    const m = dash.match(/@media \(max-width: 380px\) \{\s*\.dashboard__panel--left \{([^}]*)\}/)
    expect(m).not.toBeNull()
    expect(m![1]).toContain('max-width: 50vw')
    expect(m![1]).toContain('--lb-panel-w: 50vw')
  })
  it('the ≤380px rule comes after the ≤480px 44vw cap so it wins', () => {
    expect(dash.indexOf('@media (max-width: 380px)')).toBeGreaterThan(dash.indexOf('max-width: 44vw'))
  })
})
