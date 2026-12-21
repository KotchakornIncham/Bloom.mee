/*============================================================================*\
  cssTokens.test.ts — [launch-run-7 M2] ทุก var(--ชื่อ) ที่ "ไม่มีค่าสำรอง" ต้องถูกประกาศไว้ที่ใดที่หนึ่งในแอป
  ────────────────────────────────────────────────────────────────────────────
  เคยเจอ var(--n400) ใน SettingsModal ที่ไม่มีนิยาม → เบราว์เซอร์ทิ้งค่านั้น ใช้สีที่สืบทอดมาแทน (คาดเดาไม่ได้)
  ประกาศ = `--ชื่อ:` ใน CSS/inline style หรือชื่อในเครื่องหมายคำพูด (style.setProperty('--x') / { '--x': … })
  var(--x, ค่าสำรอง) ไม่นับว่าพัง แต่ถูกรายงานไว้ในรายการ WITH_FALLBACK_ONLY ให้เห็น (ถ้าเพิ่มใหม่ เทสจะเตือน)
\*============================================================================*/
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

// อ่านไฟล์ตรงจากดิสก์ (vitest ไม่ประมวลผล CSS → import แบบ ?raw ได้ค่าว่าง)
const SRC = join(__dirname, '..', '..')
function walk(dir: string, out: Record<string, string> = {}): Record<string, string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'experiments' && e.name !== '__tests__') walk(p, out) }
    else if (/\.(css|tsx?)$/.test(e.name)) out[`src/${relative(SRC, p).replace(/\\/g, '/')}`] = readFileSync(p, 'utf8')
  }
  return out
}
const SOURCES = walk(SRC)

/** ตัวแปรที่ยังไม่มีนิยาม แต่ทุกจุดที่ใช้มีค่าสำรอง (รายงานใน launch-run-7/FINDINGS-7) */
// [launch-run-8 D7-07] --focus-ring ประกาศใน index.css แล้ว จึงไม่อยู่ในรายการนี้
const WITH_FALLBACK_ONLY = ['--ffx', '--ffy', '--n210', '--spark-angle'].sort()

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

function scan() {
  const declared = new Set<string>()
  const uses: { name: string; file: string; fallback: boolean }[] = []
  for (const [file, raw] of Object.entries(SOURCES)) {
    const src = stripComments(raw)
    for (const m of src.matchAll(/(?<![\w-])(--[a-zA-Z][\w-]*)\s*:/g)) declared.add(m[1])
    for (const m of src.matchAll(/['"](--[a-zA-Z][\w-]*)['"]/g)) declared.add(m[1])
    for (const m of src.matchAll(/var\(\s*(--[a-zA-Z][\w-]*)\s*([,)])/g)) uses.push({ name: m[1], file, fallback: m[2] === ',' })
  }
  return { declared, uses }
}

describe('CSS custom properties', () => {
  const { declared, uses } = scan()
  it('scans a meaningful amount of the app', () => {
    expect(uses.length).toBeGreaterThan(500)
    expect(declared.has('--g500')).toBe(true)
  })

  it('every var(--x) without a fallback is declared somewhere', () => {
    const broken = uses.filter((u) => !u.fallback && !declared.has(u.name)).map((u) => `${u.name} @ ${u.file}`)
    expect(broken).toEqual([])
  })

  it('undeclared variables that only live on their fallback are the known list (update the list on purpose)', () => {
    const onlyFallback = [...new Set(uses.filter((u) => !declared.has(u.name)).map((u) => u.name))].sort()
    expect(onlyFallback).toEqual(WITH_FALLBACK_ONLY)
  })
})
