// @vitest-environment jsdom
// launch-run-4 H7 — ระดับเสียง 0 ต้องเงียบจริง ทันที (รวมเสียงที่กำลังเล่น) ไม่ใช่แค่ตั้ง .volume = 0
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

let oscillators = 0
const suspendSpy = vi.fn(() => Promise.resolve())
class FakeAudioContext {
  state = 'running'
  currentTime = 0
  sampleRate = 44100
  destination = {}
  createOscillator() {
    oscillators++
    return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n, start() {}, stop() {} }
  }
  createGain() {
    return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} }, connect: (n: unknown) => n }
  }
  createBuffer() { return { getChannelData: () => new Float32Array(10) } }
  createBufferSource() { return { buffer: null, connect: (n: unknown) => n, start() {} } }
  createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (n: unknown) => n } }
  resume() { this.state = 'running'; return Promise.resolve() }
  suspend() { this.state = 'suspended'; return suspendSpy() }
}

let playSpy: ReturnType<typeof vi.fn>
let pauseSpy: ReturnType<typeof vi.fn>
type AudioModule = typeof import('../audioPlayer')
type UiModule = typeof import('../uiSounds')
let audio: AudioModule
let ui: UiModule

beforeAll(async () => {
  vi.stubGlobal('AudioContext', FakeAudioContext)
  audio = await import('../audioPlayer')
  ui = await import('../uiSounds')
})

beforeEach(() => {
  oscillators = 0
  suspendSpy.mockClear()
  playSpy = vi.fn(function (this: HTMLMediaElement) {
    Object.defineProperty(this, 'paused', { value: false, configurable: true })
    return Promise.resolve()
  })
  pauseSpy = vi.fn(function (this: HTMLMediaElement) {
    Object.defineProperty(this, 'paused', { value: true, configurable: true })
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(playSpy as never)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pauseSpy as never)
  audio.applySfxLevel(80)
})

afterEach(() => {
  vi.restoreAllMocks()
  audio.stopLoopingSfx('FIRE_CRACKLE')
  audio.applySfxLevel(80)
})

describe('volume 0 really silences sound effects (H7)', () => {
  it('playSfx with volume 0 does not start any <audio> (iOS ignores .volume)', () => {
    audio.playSfx('REWARD_CLAIM', { volume: 0, enabled: true })
    audio.playSfx('WATER_DROP', { volume: 0 * 0.5, enabled: true })
    expect(playSpy).not.toHaveBeenCalled()
  })

  it('a positive volume still plays', () => {
    audio.playSfx('REWARD_CLAIM', { volume: 40, enabled: true })
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('sfx level 0 blocks synthesized sounds that ignore the slider (click/pop/chime/keypress)', () => {
    audio.applySfxLevel(0)
    ui.uiSounds.click()
    ui.uiSounds.pop()
    ui.uiSounds.chime()
    audio.uiSounds.click(true)
    audio.uiSounds.pop(true)
    audio.uiSounds.keypress(true, 70)
    expect(oscillators).toBe(0)
    audio.applySfxLevel(50)
    ui.uiSounds.click()
    expect(oscillators).toBe(1)
  })

  it('global click / any playSfx is blocked at sfx level 0 even when the caller passes a volume', () => {
    audio.applySfxLevel(0)
    audio.playSfx('CLICK', { volume: 80, enabled: true })
    audio.playSfx('QUEST_SUCCESS', { volume: 80, enabled: true })
    expect(playSpy).not.toHaveBeenCalled()
  })

  it('moving the slider to 0 stops a loop that is already playing, and resumes it when raised again', () => {
    ui.uiSounds.click() // synth AudioContext exists and is running
    audio.startLoopingSfx('FIRE_CRACKLE', { volume: 40, enabled: true })
    expect(playSpy).toHaveBeenCalledTimes(1)
    const loop = playSpy.mock.contexts[0] as HTMLAudioElement

    audio.applySfxLevel(0)
    expect(pauseSpy).toHaveBeenCalled()
    expect(loop.paused).toBe(true)
    expect(loop.muted).toBe(true)
    expect(suspendSpy).toHaveBeenCalled() // synth AudioContext suspended too

    audio.applySfxLevel(60)
    expect(loop.muted).toBe(false)
    expect(playSpy).toHaveBeenCalledTimes(2)
  })

  it('a loop stopped by its page while silenced is not resumed later', () => {
    audio.startLoopingSfx('FIRE_CRACKLE', { volume: 40, enabled: true })
    audio.applySfxLevel(0)
    audio.stopLoopingSfx('FIRE_CRACKLE')
    audio.applySfxLevel(60)
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('a loop cannot start while sfx is 0', () => {
    audio.applySfxLevel(0)
    audio.startLoopingSfx('FIRE_CRACKLE', { volume: 40, enabled: true })
    expect(playSpy).not.toHaveBeenCalled()
  })
})
