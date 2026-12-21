/*  [launch-run-8 P3] การ์ดความสำเร็จที่จอ 320px: ป้ายสถานะ (flexShrink 0) กินที่ ข้อความถูกบีบเหลือ 43px (คำละบรรทัด)
    แก้: การ์ด flex-wrap + ข้อความ flex-basis 120px → ถ้าแคบกว่านั้นป้ายขึ้นบรรทัดใหม่ชิดขวา
    วัดจริง e2e/truncation-scan.pw.ts ชุด d: ก่อน TH 2–3 / EN 1–2 การ์ดถูกบีบต่อหน้าจอ → หลัง 0 (320 และ 360) */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const profile = readFileSync(join(__dirname, '..', '..', 'components', 'profile', 'ProfilePage.tsx'), 'utf8')
const block = profile.slice(profile.indexOf('BADGE_CATALOG.map'), profile.indexOf("t('profile.badgeLocked')") + 40)

describe('achievement card on narrow screens', () => {
  it('card row may wrap', () => {
    expect(block).toContain("display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12")
  })
  it('text keeps at least 120px before the tag is pushed to the next line', () => {
    expect(block).toContain("data-testid=\"badge-text\" style={{ flex: '1 1 120px', minWidth: 0 }}")
  })
  it('tag stays unshrunk and right-aligned when it wraps', () => {
    expect(block).toContain("flexShrink: 0, marginLeft: 'auto'")
  })
})
