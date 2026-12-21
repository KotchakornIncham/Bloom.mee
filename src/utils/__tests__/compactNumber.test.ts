/*  [launch-run-8 P1] ตัวเลขย่อในแถบสถานะ: ตัดลงเสมอ ไม่ปัดขึ้น */
import { describe, expect, it } from 'vitest'
import { formatCompact, formatFull } from '../compactNumber'

describe('formatCompact', () => {
  it.each([
    [0, '0'],
    [12, '12'],
    [999, '999'],
    [1000, '1K'],
    [1234, '1.2K'],
    [1999, '1.9K'],
    [12345, '12.3K'],
    [99999, '99.9K'],
    [100000, '100K'],
    [123456, '123K'],
    [999999, '999K'],
    [1000000, '1M'],
    [1234567, '1.2M'],
    [12345678, '12.3M'],
    [999999999, '999M'],
    [1500000000, '1.5B'],
    [999.9, '999'],
  ])('%d → %s', (n, out) => {
    expect(formatCompact(n)).toBe(out)
  })

  it('never rounds up past the real value', () => {
    for (const n of [1999, 9999, 99999, 999999, 1999999, 9999999]) {
      const s = formatCompact(n)
      const num = parseFloat(s) * (s.endsWith('M') ? 1e6 : s.endsWith('K') ? 1e3 : 1)
      expect(num).toBeLessThanOrEqual(n)
    }
  })

  it('negative values keep the sign and truncate toward zero', () => {
    expect(formatCompact(-5)).toBe('-5')
    expect(formatCompact(-1234)).toBe('-1.2K')
    expect(formatCompact(-1999999)).toBe('-1.9M')
  })

  it('NaN / Infinity show a dash instead of a made-up number', () => {
    expect(formatCompact(NaN)).toBe('–')
    expect(formatCompact(Infinity)).toBe('–')
    expect(formatCompact(-Infinity)).toBe('–')
  })
})

describe('formatFull', () => {
  it('full value with thousands separators', () => {
    expect(formatFull(1234567)).toBe('1,234,567')
    expect(formatFull(12)).toBe('12')
    expect(formatFull(NaN)).toBe('–')
  })
})
