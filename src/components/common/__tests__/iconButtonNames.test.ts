/*  [launch-run-7 N3] ปุ่มที่มีแค่รูป/ไอคอน (ไม่มีข้อความ) ต้องมีชื่อให้โปรแกรมอ่านจอ: aria-label / title / aria-labelledby
    สแกนซอร์ส .tsx ทั้งหมด (อ่านไฟล์ด้วย fs — vitest คืน ?raw ว่าง) · ปุ่มที่กระจาย props ({...rest}) ข้ามไป (ตรวจไม่ได้แบบคงที่) */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const SRC = join(__dirname, '..', '..', '..')

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) { if (name !== '__tests__') walk(p, out) } else if (name.endsWith('.tsx')) out.push(p)
  }
  return out
}

/** บรรทัดของปุ่มที่มีแต่รูป/ไอคอนและไม่มีชื่อ */
function unnamedIconButtons(source: string): number[] {
  const lines: number[] = []
  const re = /<button\b/g
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let i = m.index + m[0].length
    let depth = 0
    for (; i < source.length; i++) {
      const c = source[i]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    const attrs = source.slice(m.index + m[0].length, i)
    if (attrs.trimEnd().endsWith('/')) continue
    if (/aria-label|title=|aria-labelledby|\{\.\.\./.test(attrs)) continue
    const inner = source.slice(i + 1, source.indexOf('</button>', i))
    const text = inner.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/<[^>]*>/g, '').replace(/\s+/g, '')
    if (text === '' && /<img|<svg|Icon/.test(inner)) lines.push(source.slice(0, m.index).split('\n').length)
  }
  return lines
}

describe('icon-only buttons have an accessible name', () => {
  it('the scanner flags an unnamed icon button and accepts named ones', () => {
    expect(unnamedIconButtons('<button onClick={f}><img src={x} alt="" /></button>')).toEqual([1])
    expect(unnamedIconButtons('<button aria-label={t("x")} onClick={f}><img src={x} alt="" /></button>')).toEqual([])
    expect(unnamedIconButtons('<button title="Close"><img alt="" /></button>')).toEqual([])
    expect(unnamedIconButtons('<button><img alt="" /> {label}</button>')).toEqual([])
  })

  it('no icon-only button without aria-label/title in src', () => {
    const files = walk(SRC)
    expect(files.length).toBeGreaterThan(50)
    const bad: string[] = []
    for (const f of files) {
      for (const line of unnamedIconButtons(readFileSync(f, 'utf8'))) bad.push(`${relative(SRC, f)}:${line}`)
    }
    expect(bad).toEqual([])
  })
})
