/*============================================================================*\
  noRawThaiJsx.test.ts — [launch-run-5 J1] กันลืมแปล: ห้ามเขียนข้อความไทยตรงๆ ใน JSX
  ────────────────────────────────────────────────────────────────────────────
  phrases.test.ts ตรวจว่าทุก tr('…') มีคำแปลแล้ว แต่ถ้าเขียนไทยตรงๆ ไม่ผ่าน tr() เลย
  (เช่น <span>บันทึก</span> หรือ placeholder="พิมพ์…") โหมดอังกฤษจะเห็นไทยค้าง
  ซึ่ง e2e สแกนได้เฉพาะหน้าจอที่ไปถึง (16/21 เควสต้องรอเวลาจริง/ถ่ายรูป/ใช้เซนเซอร์ จึงไปไม่ถึงหน้ารางวัล)
  เทสนี้สแกนซอร์ส .tsx ทั้งแอป (ยกเว้นหน้าทดลอง dev ใน experiments/ และไฟล์เทส):
    1) ข้อความ JSX ระหว่างแท็ก  >ข้อความไทย<
    2) attribute ตายตัว placeholder/title/aria-label/alt/label="ไทย"
\*============================================================================*/
import { describe, expect, it } from 'vitest'

const SOURCES = import.meta.glob(['../../**/*.tsx', '!../../experiments/**', '!../../**/__tests__/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const THAI = /[\u0E00-\u0E7F]/

/** ลบคอมเมนต์และสตริงใน '…' / `…` (ข้อความ error/log/ข้อมูลที่ส่งเข้า tr ภายหลัง) ให้เหลือแต่โครง JSX — คงจำนวนบรรทัดเดิม */
function stripNonJsx(src: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, ' ')
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, (m, p1: string) => p1 + blank(m.slice(p1.length)))
    .replace(/'(?:[^'\\\n]|\\.)*'/g, blank)
    .replace(/`(?:[^`\\]|\\.)*`/g, blank)
}

export function findRawThai(src: string): string[] {
  const code = stripNonJsx(src)
  const hits: string[] = []
  for (const m of code.matchAll(/>([^<>{}]*)</g)) {
    if (THAI.test(m[1])) hits.push(`jsx text: ${m[1].trim().slice(0, 60)}`)
  }
  for (const m of code.matchAll(/\b(placeholder|title|aria-label|alt|label)="([^"]*)"/g)) {
    if (THAI.test(m[2])) hits.push(`${m[1]}="${m[2].slice(0, 60)}"`)
  }
  return hits
}

describe('no raw Thai in JSX (must go through tr()/t())', () => {
  it('detector catches raw JSX text and fixed attributes, ignores tr() and comments', () => {
    expect(findRawThai('<span>บันทึก</span>')).toHaveLength(1)
    expect(findRawThai('<input placeholder="พิมพ์ที่นี่" />')).toHaveLength(1)
    expect(findRawThai("<span>{tr('บันทึก')}</span>")).toEqual([])
    expect(findRawThai('{/* คอมเมนต์ไทย */}<b>Save</b>')).toEqual([])
    expect(findRawThai("throw new Error('ต้องอยู่ใน <AudioProvider> เท่านั้น')")).toEqual([])
  })

  it('app sources contain none', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100) // glob ต้องเจอไฟล์จริง ไม่งั้นผ่านแบบว่างเปล่า
    const found = Object.entries(SOURCES).flatMap(([file, src]) => findRawThai(src).map((h) => `${file}: ${h}`))
    expect(found).toEqual([])
  })
})
