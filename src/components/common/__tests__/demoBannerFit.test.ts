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

describe('DemoModeBanner steps aside for the onboarding tour', () => {
  const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
  it('banner carries a class the stylesheet can target', () => {
    expect(src).toContain('className="demo-mode-banner"')
  })
  it('index.css hides the banner while a tour tooltip (.bloom-tour) is mounted', () => {
    expect(css).toContain('body:has(.bloom-tour) .demo-mode-banner { visibility: hidden; }')
  })
})

describe('DemoModeBanner steps aside for the full-screen sleep screen (launch-run-9 Q2)', () => {
  const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
  it('hidden while .soil-sleep is mounted (it covered the volume buttons at 360px)', () => {
    expect(css).toContain('body:has(.soil-sleep) .demo-mode-banner { visibility: hidden; }')
  })
})

describe('ServerWakeBanner steps aside during tours (launch-run-9 F8-09)', () => {
  const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
  const tsx = readFileSync(join(__dirname, '..', 'ServerWakeBanner.tsx'), 'utf8')
  it('hidden while .bloom-tour is open (it covered the tour card header at 320/360px)', () => {
    expect(css).toContain('body:has(.bloom-tour) .server-wake-banner { visibility: hidden; }')
  })
  it('both banner states carry the class the rule targets', () => {
    expect(tsx.match(/className="server-wake-banner"/g)?.length).toBe(2)
  })
})
