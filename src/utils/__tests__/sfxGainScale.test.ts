// @vitest-environment jsdom
// launch-run-5 J3 (D4-07 = A) — เสียงสังเคราะห์ตามสไลเดอร์ "เสียงเอฟเฟกต์" ผ่าน GainNode
// ความดังสูงสุดเป็นสัดส่วนกับสไลเดอร์ · ที่ค่าเริ่มต้น (80) = ดังเท่าเดิม · 0 = ไม่สร้างเสียงเลย
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

/** ค่า gain สูงสุดที่ตั้งผ่าน setValueAtTime ของทุก GainNode ที่สร้าง (ไม่นับค่าในชั้นในของ keypress) */
let peaks: number[] = []
let oscillators = 0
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
    const node = {
      gain: {
        _v: 0,
        set value(v: number) { peaks.push(v); this._v = v },
        get value() { return this._v },
        setValueAtTime(v: number) { peaks.push(v) },
        exponentialRampToValueAtTime() {},
        linearRampToValueAtTime() {},
      },
      connect: (n: unknown) => n,
    }
    return node
  }
  createBuffer() { return { getChannelData: () => new Float32Array(10) } }
  createBufferSource() { return { buffer: null, connect: (n: unknown) => n, start() {} } }
  createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (n: unknown) => n } }
  resume() { this.state = 'running'; return Promise.resolve() }
  suspend() { this.state = 'suspended'; return Promise.resolve() }
}

type AudioModule = typeof import('../audioPlayer')
type UiModule = typeof import('../uiSounds')
type GateModule = typeof import('../sfxGate')
let audio: AudioModule
let ui: UiModule
let gate: GateModule

beforeAll(async () => {
  vi.stubGlobal('AudioContext', FakeAudioContext)
  audio = await import('../audioPlayer')
  ui = await import('../uiSounds')
  gate = await import('../sfxGate')
})

afterEach(() => { audio.applySfxLevel(gate.DEFAULT_SFX_VOLUME) })

/** เล่นเสียงหนึ่งครั้งที่ระดับสไลเดอร์ level แล้วคืน gain สูงสุดที่ถูกตั้ง (0 ถ้าไม่มีเสียงเลย) */
function peakAt(level: number, play: () => void): number {
  audio.applySfxLevel(level)
  peaks = []
  play()
  return peaks.length ? Math.max(...peaks) : 0
}

const synths: Array<[string, () => void, number]> = [
  // [ชื่อ, เล่น, ความดังเดิม (ก่อน D4-07) ที่ค่าเริ่มต้น]
  ['uiSounds.click', () => ui.uiSounds.click(), 0.1],
  ['uiSounds.pop', () => ui.uiSounds.pop(), 0.12],
  ['uiSounds.cancel', () => ui.uiSounds.cancel(), 0.08],
  ['audioPlayer.uiSounds.click', () => audio.uiSounds.click(), 0.1],
  ['audioPlayer.uiSounds.pop', () => audio.uiSounds.pop(), 0.15],
  ['audioPlayer.uiSounds.cancel', () => audio.uiSounds.cancel(), 0.1],
]

describe('synth SFX gain follows the sound-effects slider (D4-07)', () => {
  it('the default slider value is 80 and maps to scale 1 (same loudness as before)', () => {
    expect(gate.DEFAULT_SFX_VOLUME).toBe(80)
    audio.applySfxLevel(80)
    expect(gate.sfxGainScale()).toBe(1)
  })

  it.each(synths)('%s: default = old loudness, gain ∝ slider, 0 = silent', (_name, play, oldPeak) => {
    expect(peakAt(80, play)).toBeCloseTo(oldPeak, 6)
    for (const level of [10, 25, 40, 50, 60, 100]) {
      expect(peakAt(level, play)).toBeCloseTo(oldPeak * (level / 80), 6)
    }
    oscillators = 0
    expect(peakAt(0, play)).toBe(0)
    expect(oscillators).toBe(0)
  })

  it('higher slider never gives a quieter sound (monotonic) and never NaN', () => {
    let prev = -1
    for (let level = 0; level <= 100; level += 5) {
      const p = peakAt(level, () => ui.uiSounds.click())
      expect(Number.isNaN(p)).toBe(false)
      expect(p).toBeGreaterThanOrEqual(prev)
      prev = p
    }
  })

  it('typing sound (KEYPRESS) without an explicit volume scales with the slider; with a volume it keeps that volume', () => {
    // ไม่ส่ง volume → 70 × (level/80) → gain ของ out = 0.7 × level/80
    vi.spyOn(performance, 'now').mockReturnValue(1_000_000)
    const noVol = (level: number) => peakAt(level, () => audio.playSfx('KEYPRESS'))
    expect(noVol(80)).toBeCloseTo(0.7, 6)
    vi.spyOn(performance, 'now').mockReturnValue(2_000_000)
    expect(noVol(40)).toBeCloseTo(0.35, 6)
    // ส่ง volume มา (ผู้เรียกใช้ settings.sfxVolume อยู่แล้ว) → ไม่คูณซ้ำ
    vi.spyOn(performance, 'now').mockReturnValue(3_000_000)
    expect(peakAt(40, () => audio.playSfx('KEYPRESS', { volume: 40 }))).toBeCloseTo(0.4, 6)
    vi.restoreAllMocks()
  })

  it('out-of-range slider values are clamped (no gain above 1.25×, no negative gain)', () => {
    audio.applySfxLevel(150)
    expect(gate.sfxGainScale()).toBe(1.25)
    audio.applySfxLevel(Number.NaN)
    expect(gate.sfxGainScale()).toBe(1.25) // NaN → setSfxLevel falls back to 100
  })
})
