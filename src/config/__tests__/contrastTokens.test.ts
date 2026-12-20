/*============================================================================*\
  contrastTokens.test.ts — [launch-run-5 J2] กันคอนทราสต์ถอยหลัง
  1) ห้ามใช้ --n300 (#9BAD9F สว่าง / #4A6B52 มืด = 1.7–2.7:1) เป็น "สีตัวหนังสือ" ที่ไหนในแอป
  2) ค่าโทเคนตัวหนังสือที่ใช้แก้ใน J2 ต้องผ่าน 4.5:1 บนพื้นที่ออกแบบไว้ (อ่านค่าจริงจาก index.css)
\*============================================================================*/
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve as resolvePath } from 'node:path'

// อ่านด้วย fs (vitest แปลง import '*.css?raw' เป็นสตริงว่าง จึงใช้ glob/?raw กับ CSS ไม่ได้)
const SRC = resolvePath(__dirname, '../..')
const indexCss = readFileSync(join(SRC, 'index.css'), 'utf8')
const SOURCES: Record<string, string> = {}
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) { if (name !== 'experiments' && name !== '__tests__') walk(p) }
    else if (/\.(tsx|css)$/.test(name)) SOURCES[p.slice(SRC.length + 1)] = readFileSync(p, 'utf8')
  }
}
walk(SRC)

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (c: number[]) => {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
}
const ratio = (a: string, b: string) => {
  const l1 = lum(hex(a)); const l2 = lum(hex(b))
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

/** ค่าโทเคนในบล็อก :root แรก (สว่าง) และบล็อก [data-theme="dark"] แรก (มืด) — ตามด้วย var() หนึ่งชั้น */
function tokens(block: 'light' | 'dark'): Record<string, string> {
  const re = block === 'light' ? /^:root\s*\{/m : /^\[data-theme="dark"\]\s*\{/m
  const start = indexCss.search(re)
  if (start < 0) throw new Error(`${block} token block not found`)
  const end = indexCss.slice(start).search(/^\}/m)
  const body = indexCss.slice(start, end > 0 ? start + end : undefined)
  const out: Record<string, string> = {}
  for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  return out
}
const LIGHT = tokens('light')
const DARK = { ...LIGHT, ...tokens('dark') }
const resolve = (t: Record<string, string>, name: string): string => {
  let v = t[name]
  for (let i = 0; i < 5 && v?.startsWith('var('); i++) v = t[v.slice(6, -1).split(',')[0].trim()]
  if (!v || !/^#[0-9A-Fa-f]{6}$/.test(v)) throw new Error(`token --${name} is not a plain hex (${v})`)
  return v
}

describe('contrast tokens', () => {
  it('no --n300 used as a text colour', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100)
    const bad: string[] = []
    for (const [file, src] of Object.entries(SOURCES)) {
      src.split('\n').forEach((line, i) => {
        if (/(^|[^-\w])color:\s*'?var\(--n300\)/.test(line)) bad.push(`${file}:${i + 1}`)
      })
    }
    expect(bad).toEqual([])
  })

  it('--text-muted-on-bg passes 4.5:1 on the page background (light + dark)', () => {
    expect(ratio(resolve(LIGHT, 'text-muted-on-bg'), resolve(LIGHT, 'bg'))).toBeGreaterThanOrEqual(4.5)
    expect(ratio(resolve(DARK, 'text-muted-on-bg'), resolve(DARK, 'bg'))).toBeGreaterThanOrEqual(4.5)
  })

  it('--accent-text passes on --g100 (light) and dark --g50/--g100', () => {
    expect(ratio(resolve(LIGHT, 'accent-text'), resolve(LIGHT, 'g100'))).toBeGreaterThanOrEqual(4.5)
    expect(ratio(resolve(DARK, 'accent-text'), resolve(DARK, 'g50'))).toBeGreaterThanOrEqual(4.5)
    expect(ratio(resolve(DARK, 'accent-text'), resolve(DARK, 'g100'))).toBeGreaterThanOrEqual(4.5)
  })

  it('--fixed-muted-strong passes on the leaderboard top-3 pastels; --fixed-muted on white', () => {
    for (const bg of ['#FFF9C4', '#FFF0A0', '#F5F5F5', '#E8E8E8', '#FFF4EE', '#FFE8DA']) {
      expect(ratio(resolve(LIGHT, 'fixed-muted-strong'), bg)).toBeGreaterThanOrEqual(4.5)
    }
    expect(ratio(resolve(LIGHT, 'fixed-muted'), '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })

  it('common rarity tag text (--g700) passes on its tag backgrounds', () => {
    for (const bg of ['#F0FBF4', '#F5EDFF']) expect(ratio(resolve(LIGHT, 'g700'), bg)).toBeGreaterThanOrEqual(4.5)
  })
})
