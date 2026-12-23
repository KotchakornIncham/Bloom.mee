import { describe, expect, it } from 'vitest'
import { toActivityItems } from '../adapters'
import { isKnownActivityType } from '../../../types'

// [launch-run-10 R2] ชนิดแจ้งเตือนที่หน้าเว็บไม่รู้จักต้องถูกข้าม ไม่ใช่ทำหน้าแรกพัง
const raw = (type: string, extra: Record<string, unknown> = {}) => ({
  id: `e-${type}`, type, postId: null, createdAt: '2026-12-23T01:00:00.000Z',
  actor: { id: 'u2', username: 'mint', avatarUrl: null }, postExcerpt: null, ...extra,
})

describe('activity types', () => {
  it('keeps the new follow / follow-back / water types', () => {
    const items = toActivityItems([raw('FOLLOWED_YOU'), raw('FOLLOWED_BACK'), raw('WATERED_YOUR_TREE')])
    expect(items.map((i) => i.type)).toEqual(['FOLLOWED_YOU', 'FOLLOWED_BACK', 'WATERED_YOUR_TREE'])
    expect(items[0]).toMatchObject({ actorId: 'u2', actorName: 'mint', postId: null, excerpt: null })
  })

  it('skips types this build does not know, keeps the rest', () => {
    const items = toActivityItems([raw('SOMETHING_FROM_THE_FUTURE'), raw('LIKE_POST', { postId: 'p1', postExcerpt: 'hi' }), raw(''), { ...raw('X'), type: 42 }])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ type: 'LIKE_POST', postId: 'p1', excerpt: 'hi' })
  })

  it('isKnownActivityType', () => {
    expect(isKnownActivityType('WATERED_YOUR_TREE')).toBe(true)
    expect(isKnownActivityType('NEW_FOLLOWER')).toBe(true)
    expect(isKnownActivityType('LEVEL_UP')).toBe(false)
    expect(isKnownActivityType(undefined)).toBe(false)
  })
})
