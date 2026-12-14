// @vitest-environment jsdom
/*  [launch 3.4] เสียงที่ไฟล์ไม่มี (404) ต้องเงียบ: ไม่โยน error ไม่ยิงขอไฟล์ซ้ำ ไม่ log */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

let created: string[] = []
/** play() แต่ละครั้ง = เบราว์เซอร์ยิงขอไฟล์ใหม่ (404 ซ้ำใน network/console) */
let plays: string[] = []

class FakeAudio {
  src: string
  loop = false
  volume = 1
  currentTime = 0
  onended: (() => void) | null = null
  private listeners: Record<string, (() => void)[]> = {}
  constructor(src: string) {
    this.src = src
    created.push(src)
  }
  addEventListener(type: string, fn: () => void) {
    ;(this.listeners[type] ??= []).push(fn)
  }
  fire(type: string) {
    this.listeners[type]?.forEach((fn) => fn())
  }
  cloneNode() {
    return this
  }
  play() {
    plays.push(this.src)
    // 404 → เบราว์เซอร์ปฏิเสธด้วย NotSupportedError และยิง event 'error'
    this.fire('error')
    return Promise.reject(Object.assign(new Error('no source'), { name: 'NotSupportedError' }))
  }
  pause() {}
}

beforeEach(() => {
  vi.resetModules()
  created = []
  plays = []
  vi.stubGlobal('Audio', FakeAudio)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('missing sound files', () => {
  it('looping sound with a missing file: first try only, then never requested again, no throw, no console', async () => {
    const warn = vi.spyOn(console, 'warn')
    const error = vi.spyOn(console, 'error')
    const { startLoopingSfx } = await import('../audioPlayer')
    expect(() => startLoopingSfx('FIRE_CRACKLE')).not.toThrow()
    await flush()
    startLoopingSfx('FIRE_CRACKLE')
    startLoopingSfx('FIRE_CRACKLE')
    await flush()
    expect(created.filter((s) => s.includes('fire-crackle'))).toHaveLength(1)
    expect(plays.filter((s) => s.includes('fire-crackle'))).toHaveLength(1)
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })

  it('one-shot sound with a missing file is created once, later calls skip it', async () => {
    const { playSfx } = await import('../audioPlayer')
    expect(() => playSfx('TREE_GROW')).not.toThrow()
    await flush()
    playSfx('TREE_GROW')
    playSfx('TREE_GROW')
    await flush()
    expect(created.filter((s) => s.includes('tree-grow'))).toHaveLength(1)
    expect(plays.filter((s) => s.includes('tree-grow'))).toHaveLength(1)
  })

  it('autoplay-blocked (NotAllowedError) does NOT mark the file missing', async () => {
    const { isMissingSourceError } = await import('../soundAvailability')
    expect(isMissingSourceError({ name: 'NotAllowedError' })).toBe(false)
    expect(isMissingSourceError({ name: 'NotSupportedError' })).toBe(true)
  })
})

describe('sound files referenced in code exist in public/assets/sounds', () => {
  // ไฟล์ที่รู้อยู่แล้วว่ายังไม่มี (เงียบตอนรันได้เพราะ soundAvailability) — เพิ่มไฟล์แล้วให้ลบออกจากรายการนี้
  const KNOWN_MISSING = new Set(['fire-crackle.mp3'])

  it('every SFX_FILES entry exists (or is listed as known-missing)', async () => {
    const { SFX_FILES } = await import('../audioPlayer')
    const dir = resolve(__dirname, '../../../public/assets/sounds')
    const missing = Object.values(SFX_FILES).filter((f) => !existsSync(resolve(dir, f)) && !KNOWN_MISSING.has(f))
    expect(missing).toEqual([])
  })
})
