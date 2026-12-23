// @vitest-environment jsdom
/*  [launch-run-9 Q1] ภาพแชร์ต้นไม้: ตัวตรวจภาพว่าง · ลองใหม่ 1 ครั้ง · ลำดับการส่ง (แชร์ไฟล์ → ดาวน์โหลด → ล้มเหลว)
    การวาดจริงตรวจด้วย e2e/share-tree.pw.ts (jsdom ไม่มี canvas จริง) */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTreeShareBlob, deliverShareImage, isBlankPixels, type TreeShareInput } from '../shareTreeImage'

const px = (n: number, rgba: [number, number, number, number]) => {
  const a = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) a.set(rgba, i * 4)
  return a
}

describe('isBlankPixels', () => {
  it('all white = blank', () => expect(isBlankPixels(px(1000, [255, 255, 255, 255]))).toBe(true))
  it('all transparent = blank', () => expect(isBlankPixels(px(1000, [0, 0, 0, 0]))).toBe(true))
  it('near-white (246+) also counts as blank', () => expect(isBlankPixels(px(1000, [250, 248, 247, 255]))).toBe(true))
  it('empty data = blank', () => expect(isBlankPixels(new Uint8ClampedArray(0))).toBe(true))
  it('solid sky colour = not blank', () => expect(isBlankPixels(px(1000, [159, 211, 242, 255]))).toBe(false))
  it('mostly transparent but a tree (≥2% content) = not blank', () => {
    const a = px(7000, [0, 0, 0, 0])
    for (let i = 0; i < 7000; i += 20) a.set([43, 66, 27, 255], i * 4) // 5% เขียวเข้ม
    expect(isBlankPixels(a, { step: 1 })).toBe(false)
  })
  it('a few stray pixels (<2%) still blank', () => {
    const a = px(7000, [255, 255, 255, 255])
    for (let i = 0; i < 7000; i += 100) a.set([43, 66, 27, 255], i * 4) // 1%
    expect(isBlankPixels(a, { step: 1 })).toBe(true)
  })
})

const input = { model: {} as TreeShareInput['model'], grassSoilLevel: 1, dryness: 0, bareGround: false, dark: false, caption: 'x' }

describe('createTreeShareBlob retry', () => {
  const realCreate = document.createElement.bind(document)
  afterEach(() => vi.restoreAllMocks())
  const fakeCanvas = () => {
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag !== 'canvas') return realCreate(tag)
      return { width: 0, height: 0, getContext: () => ({}), toBlob: (cb: (b: Blob) => void) => cb(new Blob(['x'], { type: 'image/png' })) }
    }) as typeof document.createElement)
  }
  it('returns the blob when the first image is not blank', async () => {
    fakeCanvas()
    const draw = vi.fn()
    const blob = await createTreeShareBlob(input, { draw, blank: async () => false })
    expect(blob).not.toBeNull()
    expect(draw).toHaveBeenCalledTimes(1)
  })
  it('blank first → retries once → succeeds', async () => {
    fakeCanvas()
    const blank = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const draw = vi.fn()
    expect(await createTreeShareBlob(input, { draw, blank })).not.toBeNull()
    expect(draw).toHaveBeenCalledTimes(2)
  })
  it('blank twice → null (caller tells the user) and no third attempt', async () => {
    fakeCanvas()
    const draw = vi.fn()
    expect(await createTreeShareBlob(input, { draw, blank: async () => true })).toBeNull()
    expect(draw).toHaveBeenCalledTimes(2)
  })
  it('drawing throws twice → null', async () => {
    fakeCanvas()
    expect(await createTreeShareBlob(input, { draw: () => { throw new Error('x') }, blank: async () => false })).toBeNull()
  })
})

describe('deliverShareImage order', () => {
  const blob = new Blob(['x'], { type: 'image/png' })
  const meta = { title: 't', text: 'x', fileName: 'tree.png' }
  afterEach(() => { vi.restoreAllMocks(); delete (navigator as { canShare?: unknown }).canShare; delete (navigator as { share?: unknown }).share })
  const stubDownload = () => {
    const click = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    return click
  }
  it('file share supported → shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { canShare: () => true, share })
    expect(await deliverShareImage(blob, meta)).toBe('shared')
    expect(share.mock.calls[0][0].files[0].name).toBe('tree.png')
  })
  it('user cancels the share sheet → cancelled (not an error, no download)', async () => {
    const click = stubDownload()
    Object.assign(navigator, { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')) })
    expect(await deliverShareImage(blob, meta)).toBe('cancelled')
    expect(click).not.toHaveBeenCalled()
  })
  it('share fails for another reason → falls back to download', async () => {
    const click = stubDownload()
    Object.assign(navigator, { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('x', 'NotAllowedError')) })
    expect(await deliverShareImage(blob, meta)).toBe('downloaded')
    expect(click).toHaveBeenCalledTimes(1)
  })
  it('cannot share files → download', async () => {
    const click = stubDownload()
    Object.assign(navigator, { canShare: () => false, share: vi.fn() })
    expect(await deliverShareImage(blob, meta)).toBe('downloaded')
    expect(click).toHaveBeenCalledTimes(1)
  })
  it('download impossible → failed (never claims success)', async () => {
    URL.createObjectURL = vi.fn(() => { throw new Error('no') })
    expect(await deliverShareImage(blob, meta)).toBe('failed')
  })
})
