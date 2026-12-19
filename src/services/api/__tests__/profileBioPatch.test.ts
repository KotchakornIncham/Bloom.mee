/*  [launch-run-4 H3] PATCH /users/me: การลบ bio ต้องถูกส่งไป backend (เดิม null/'' ถูกตัดทิ้งเงียบๆ) */
import { describe, expect, it } from 'vitest'
import { toProfilePatchBody } from '../adapters'

describe('toProfilePatchBody — bio', () => {
  it('sends the bio text', () => {
    expect(toProfilePatchBody({ bio: 'hello' })).toEqual({ bio: 'hello' })
  })
  it('clearing the bio sends "" (accepted by old and new backend), not nothing', () => {
    expect(toProfilePatchBody({ bio: null })).toEqual({ bio: '' })
    expect(toProfilePatchBody({ bio: '' })).toEqual({ bio: '' })
  })
  it('leaves bio out when the patch does not touch it', () => {
    expect(toProfilePatchBody({ username: 'bob' })).toEqual({ username: 'bob' })
  })
  it('other null fields are still dropped (backend schemas are .optional())', () => {
    expect(toProfilePatchBody({ avatarUrl: null, height: null })).toEqual({})
  })
})
