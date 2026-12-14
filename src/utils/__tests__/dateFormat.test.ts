// @vitest-environment jsdom
/*  [launch-run-2 งาน F3] วันที่: ไทย = พ.ศ., อังกฤษ = ค.ศ., เขตเวลา Asia/Bangkok เสมอ */
import { afterEach, describe, expect, it } from 'vitest'
import { bangkokDay, currentDateLanguage, formatDate } from '../dateFormat'

afterEach(() => window.localStorage.clear())

describe('formatDate', () => {
  it('Thai shows the Buddhist year, English the Gregorian year', () => {
    const d = new Date('2026-12-14T05:00:00Z')
    expect(formatDate(d, 'th', { year: 'numeric' })).toContain('2569')
    expect(formatDate(d, 'en', { year: 'numeric' })).toBe('2026')
    expect(formatDate(d, 'en', { day: 'numeric', month: 'short', year: 'numeric' })).toBe('14 Dec 2026')
  })

  it('uses Bangkok time, not the machine time zone', () => {
    // 2026-12-14 20:30 UTC = 2026-12-15 03:30 in Bangkok
    expect(formatDate('2026-12-14T20:30:00Z', 'en', { day: 'numeric', month: 'short' })).toBe('15 Dec')
    expect(formatDate('2026-12-14T20:30:00Z', 'en', { hour: '2-digit', minute: '2-digit', hour12: false })).toBe('03:30')
  })

  it('a plain YYYY-MM-DD stays on that day', () => {
    expect(formatDate(bangkokDay('2026-01-01'), 'en', { day: 'numeric', month: 'short', year: 'numeric' })).toBe('1 Jan 2026')
  })

  it('returns empty text for an invalid date', () => {
    expect(formatDate('not a date', 'th')).toBe('')
  })

  it('currentDateLanguage follows the stored app language (default Thai)', () => {
    expect(currentDateLanguage()).toBe('th')
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    expect(currentDateLanguage()).toBe('en')
    window.localStorage.setItem('bloom:language', 'garbage')
    expect(currentDateLanguage()).toBe('th')
  })
})
