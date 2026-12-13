/*============================================================================*\
  keysParity.test.ts — [launch 3.7] พจนานุกรม th/en ต้องมีคีย์ชุดเดียวกันทุกคีย์ (รันใน npm test)
  ────────────────────────────────────────────────────────────────────────────
  นอกจากคีย์ตรงกัน ยังตรวจ: ไม่มีค่าว่างฝั่งไทย, ตัวแทนค่า {ชื่อ} ที่ tv() ใช้ต้องมีครบทั้งสองภาษา
  (ขาด {n} ในภาษาหนึ่ง = ตัวเลขหายจากหน้าจอเงียบๆ)
\*============================================================================*/
import { describe, expect, it } from 'vitest'
import { th } from '../th'
import { en } from '../en'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('i18n th/en parity', () => {
  const thKeys = Object.keys(th).sort()
  const enKeys = Object.keys(en).sort()

  it('every Thai key has an English translation', () => {
    expect(thKeys.filter((k) => !(k in en))).toEqual([])
  })

  it('English has no keys that Thai lacks', () => {
    expect(enKeys.filter((k) => !(k in th))).toEqual([])
  })

  it('no empty Thai strings', () => {
    expect(thKeys.filter((k) => (th as Record<string, string>)[k].trim() === '')).toEqual([])
  })

  it('{placeholders} match between languages', () => {
    const mismatched = thKeys.filter((k) => {
      const a = placeholders((th as Record<string, string>)[k])
      const b = placeholders((en as Record<string, string>)[k] ?? '')
      return JSON.stringify(a) !== JSON.stringify(b)
    })
    expect(mismatched).toEqual([])
  })
})
