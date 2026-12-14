/*  คอมเมนต์ของเจ้าของโพสต์ไม่ระบุตัวตน: backend ส่ง userId/author = null (bloom-me-project 6a101a1)
    หน้าเว็บต้องแสดง "ไม่ระบุตัวตน" และไม่มี userId ให้กดไปโปรไฟล์ */
import { describe, expect, it } from 'vitest'
import { toCommentData } from '../adapters'

const me = { id: 'me-1', username: 'mint' }

describe('toCommentData with a hidden (anonymous) author', () => {
  it('null userId/author → "ไม่ระบุตัวตน" and empty userId', () => {
    const c = toCommentData({ id: 'c1', userId: null, author: null, content: 'hi', createdAt: '2026-12-13T00:00:00Z' }, me)
    expect(c.authorName).toBe('ไม่ระบุตัวตน')
    expect(c.userId).toBe('')
  })

  it('normal commenters are unchanged', () => {
    const c = toCommentData({ id: 'c2', userId: 'u9', author: { username: 'pim', avatarUrl: null }, content: 'x', createdAt: '' }, me)
    expect(c.authorName).toBe('pim')
    expect(c.userId).toBe('u9')
  })

  it('my own comment without author falls back to my username', () => {
    const c = toCommentData({ id: 'c3', userId: 'me-1', content: 'x', createdAt: '' }, me)
    expect(c.authorName).toBe('mint')
  })
})
