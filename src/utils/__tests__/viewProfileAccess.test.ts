/*  [launch-run-9 Q3] เงื่อนไขปุ่ม "ดูโปรไฟล์" บนต้นไม้คนอื่น + สิทธิ์เปิดโปรไฟล์ */
import { describe, expect, it } from 'vitest'
import { resolveProfileAccess, shouldShowViewProfile } from '../viewProfileAccess'

describe('shouldShowViewProfile', () => {
  it('another user\'s tree → show', () => expect(shouldShowViewProfile({ id: 'p1' }, 'me')).toBe(true))
  it('own tree (same id) → hide', () => expect(shouldShowViewProfile({ id: 'me' }, 'me')).toBe(false))
  it('not visiting anyone → hide', () => {
    expect(shouldShowViewProfile(null, 'me')).toBe(false)
    expect(shouldShowViewProfile(undefined, 'me')).toBe(false)
  })
  it('visited player without an id → hide', () => {
    expect(shouldShowViewProfile({ id: '' }, 'me')).toBe(false)
    expect(shouldShowViewProfile({ id: '  ' }, 'me')).toBe(false)
    expect(shouldShowViewProfile({ id: null }, 'me')).toBe(false)
  })
})

describe('resolveProfileAccess', () => {
  it('public profile → open', async () => expect(await resolveProfileAccess('p1', async () => ({ blocked: false }))).toBe('open'))
  it('private or blocked → denied', async () => expect(await resolveProfileAccess('p1', async () => ({ blocked: true }))).toBe('denied'))
  it('not found / network error → denied, never throws', async () => {
    expect(await resolveProfileAccess('ghost', async () => { throw new Error('404') })).toBe('denied')
  })
  it('malformed answer → denied (safe default)', async () => {
    expect(await resolveProfileAccess('p1', async () => null)).toBe('denied')
    expect(await resolveProfileAccess('p1', async () => ({}) as { blocked: boolean })).toBe('denied')
  })
})
