/*  [launch-run-7 M4] อารมณ์ของวันนี้ = รายการล่าสุดตาม createdAt ไม่ขึ้นกับลำดับในรายการ (backend ส่งใหม่สุดก่อน) */
import { describe, expect, it } from 'vitest'
import { getTodaysMoodEntry } from '../moodToday'
import type { MoodEntryData } from '../../types'

const now = Date.now()
const mk = (id: string, msAgo: number) => ({ id, userId: 'u1', category: 'NEUTRAL', mood: 'CALM', note: null, createdAt: new Date(now - msAgo).toISOString() }) as unknown as MoodEntryData

describe('getTodaysMoodEntry', () => {
  it('returns null when there is no entry today', () => {
    expect(getTodaysMoodEntry([])).toBeNull()
    expect(getTodaysMoodEntry([mk('old', 3 * 86_400_000)])).toBeNull()
  })
  it('newest-first list (backend order) → the latest entry', () => {
    expect(getTodaysMoodEntry([mk('b', 1_000), mk('a', 60_000)])?.id).toBe('b')
  })
  it('oldest-first list with an appended new entry → still the latest', () => {
    expect(getTodaysMoodEntry([mk('a', 60_000), mk('b', 1_000)])?.id).toBe('b')
    expect(getTodaysMoodEntry([mk('b', 2_000), mk('a', 60_000), mk('c', 500)])?.id).toBe('c')
  })
})
