/*  [launch-run-8 D7-08=A] ป้าย "ยังไม่ปลดล็อก / Locked" บนการ์ดเหรียญที่ยังไม่ได้: ไม่จางตามการ์ด และผ่าน 4.5:1
    เดิม: การ์ด opacity .55 → ป้าย 2.11:1 (j2-contrast-main-desktop-*-light รอบ 5/7) */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const profile = readFileSync(join(__dirname, '..', '..', 'components', 'profile', 'ProfilePage.tsx'), 'utf8')

function lum(rgb: number[]) {
  const c = rgb.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const hex = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('locked badge tag', () => {
  const block = profile.slice(profile.indexOf('BADGE_CATALOG.map'), profile.indexOf("t('profile.badgeLocked')") + 40)
  it('only the icon is faded (card, title, description and tag are readable)', () => {
    expect(block.match(/opacity: earned \? 1 : 0\.55/g)).toHaveLength(1)
    expect(block).toContain("opacity: earned ? 1 : 0.55, filter: earned ? undefined : 'grayscale(1)'")
    expect(block).toContain("color: earned ? 'var(--text)' : 'var(--text-sub)'")
  })
  it('locked tag uses --text-sub and stays distinguishable (dashed border)', () => {
    expect(block).toContain("color: earned ? 'var(--accent-text)' : 'var(--text-sub)'")
    expect(block).toContain("border: earned ? undefined : '1px dashed var(--border-mid)'")
  })
  it('--text-sub on the tag background passes 4.5:1 in both themes', () => {
    expect(ratio(hex('5A6B5D'), hex('E8EDE5'))).toBeGreaterThanOrEqual(4.5) // สว่าง: --n500 บน --n100
    const darkBg = hex('0F1A13').map((x) => 0.92 * x + 0.08 * 255) // มืด: --n100 (ขาว 8%) บน --n50
    expect(ratio(hex('7EAD8C'), darkBg)).toBeGreaterThanOrEqual(4.5)
  })
})
