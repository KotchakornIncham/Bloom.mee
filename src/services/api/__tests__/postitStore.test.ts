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
