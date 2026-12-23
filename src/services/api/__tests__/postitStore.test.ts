// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

// บังคับโหมดจำลอง (ไม่ยิงเครือข่ายไม่ว่า VITE_API_MODE จะเป็นอะไร)
vi.mock('../../http', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../http')>()),
  isMockMode: () => true,
  mockDelay: async () => {},
}))
import { getDb, resetDb, updateDb } from '../../mock/mockDb'
import { createPostIt, deletePostIt, getPostIts, setPostItStored } from '../postit.api'

// [launch-run-10 R1] mock ทำงานเหมือน backend: เก็บ = ตั้ง storedAt (ไม่ลบ) · ติดกลับ = null · ข้อความ/สี/ตำแหน่งอยู่ครบ
describe('postit.api store / re-pin (mock)', () => {
  beforeEach(() => { resetDb(); updateDb((d) => { d.postIts = [] }) })

  it('stores without deleting and re-pins at the same position', async () => {
    const p = await createPostIt({ content: 'hello', color: '#C8E6C9', positionX: 31, positionY: 47 })
    const stored = await setPostItStored(p.id, true)
    expect(stored.storedAt).toEqual(expect.any(String))
    expect(await getPostIts()).toHaveLength(1)
    const again = await setPostItStored(p.id, true)
    expect(again.storedAt).toBe(stored.storedAt)
    const back = await setPostItStored(p.id, false)
    expect(back).toMatchObject({ storedAt: null, content: 'hello', color: '#C8E6C9', positionX: 31, positionY: 47 })
  })

  it('rejects an unknown id', async () => {
    await expect(setPostItStored('nope', true)).rejects.toThrow()
  })

  it('delete removes it for good', async () => {
    const p = await createPostIt({ content: 'x', positionX: 50, positionY: 40 })
    await deletePostIt(p.id)
    expect(getDb().postIts).toHaveLength(0)
  })
})

// [launch-run-11 L0a] เพดาน 50 ใบ (บนต้นไม้ + คลัง) — โหมดทดลองตอบเหมือน backend
describe('postit limit (mock)', () => {
  beforeEach(() => { resetDb(); updateDb((d) => { d.postIts = [] }) })

  it('the 51st create throws a limit error and nothing is removed', async () => {
    const { MAX_POST_ITS, isPostItLimitError } = await import('../postit.api')
    expect(MAX_POST_ITS).toBe(50)
    for (let i = 0; i < 50; i++) await createPostIt({ content: `n${i}`, positionX: 50, positionY: 40 })
    const first = getDb().postIts[0]
    await setPostItStored(first.id, true) // stored ones count too
    const err = await createPostIt({ content: 'too many', positionX: 50, positionY: 40 }).catch((e) => e)
    expect(isPostItLimitError(err)).toBe(true)
    expect(err.code).toBe('POSTIT_LIMIT_REACHED')
    expect(getDb().postIts).toHaveLength(50)
  })

  it('a non-limit error is not mistaken for the limit', async () => {
    const { isPostItLimitError } = await import('../postit.api')
    expect(isPostItLimitError(new Error('network'))).toBe(false)
  })
})
