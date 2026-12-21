/*  [launch-run-7 N2] ตัวเลข % ข้างแถบเสียงในตั้งค่า: เดิม --text-muted (#616C63) บนการ์ดเขียวอ่อน #C6E2B3 = 3.89:1
    → --text-muted-on-bg (#565F58) = 4.70:1 · ค่าจริงวัดด้วย e2e/contrast-r5.pw.ts (launch-run-7/j2-contrast-pages-390-en-light-*) */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = join(__dirname, '..', '..')
const css = readFileSync(join(SRC, 'index.css'), 'utf8')
const settings = readFileSync(join(SRC, 'components', 'settings', 'SettingsModal.tsx'), 'utf8')

function lum(hex: string) {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('settings volume percentage colour', () => {
  it('uses --text-muted-on-bg', () => {
    expect(settings).toMatch(/color: 'var\(--text-muted-on-bg\)', width: 34, textAlign: 'right'[^>]*>\{value\}%</)
  })
  it('light value reaches 4.5:1 on the light-green settings card', () => {
    const light = css.match(/--text-muted-on-bg:\s*#([0-9A-Fa-f]{6})/)?.[1]
    expect(light).toBeTruthy()
    expect(ratio(light!, 'C6E2B3')).toBeGreaterThanOrEqual(4.5)
  })
})
