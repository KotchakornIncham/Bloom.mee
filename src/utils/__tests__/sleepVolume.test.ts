/*  [launch-run-9 Q2] ปุ่มเพิ่ม/ลดเสียงเควสฟื้นฟูหน้าดิน — ขอบ 0 และ 100 · ตัวคูณจากสไลเดอร์กลาง */
import { describe, expect, it } from 'vitest'
import { sleepGain, stepSleepVolume, volumePercent } from '../sleepVolume'
import { DEFAULT_SFX_VOLUME } from '../sfxGate'

describe('stepSleepVolume', () => {
  it('default 0.6 → +1 = 0.7, −1 = 0.5', () => {
    expect(stepSleepVolume(0.6, 1)).toBe(0.7)
    expect(stepSleepVolume(0.6, -1)).toBe(0.5)
  })
  it('never goes below 0 (edge 0)', () => {
    expect(stepSleepVolume(0.1, -1)).toBe(0)
    expect(stepSleepVolume(0, -1)).toBe(0)
    expect(stepSleepVolume(0.04, -1)).toBe(0)
  })
  it('never goes above 1 (edge 100%)', () => {
    expect(stepSleepVolume(0.9, 1)).toBe(1)
    expect(stepSleepVolume(1, 1)).toBe(1)
    expect(stepSleepVolume(0.97, 1)).toBe(1)
  })
  it('snaps slider values (step 0.05) onto 0.1 steps without float drift', () => {
    expect(stepSleepVolume(0.65, 1)).toBe(0.8) // 0.75 → ปัดเป็น 0.8
    let v = 0
    for (let i = 0; i < 10; i++) v = stepSleepVolume(v, 1)
    expect(v).toBe(1)
    for (let i = 0; i < 10; i++) v = stepSleepVolume(v, -1)
    expect(v).toBe(0)
  })
  it('bad input is treated as 0', () => expect(stepSleepVolume(Number.NaN, 1)).toBe(0.1))
})

describe('sleepGain', () => {
  it('default settings slider (80 → ×1) keeps today\'s loudness: 0.6 stays 0.6', () => {
    expect(sleepGain(0.6, DEFAULT_SFX_VOLUME / DEFAULT_SFX_VOLUME)).toBe(0.6)
  })
  it('quest volume 0 = exactly 0 (silent)', () => expect(sleepGain(0, 1.25)).toBe(0))
  it('settings slider 0 = exactly 0 even if quest volume is up', () => expect(sleepGain(1, 0)).toBe(0))
  it('settings slider 40 (×0.5) halves the gain', () => expect(sleepGain(0.6, 0.5)).toBe(0.3))
  it('clamps quest volume to 0–1', () => {
    expect(sleepGain(2, 1)).toBe(1)
    expect(sleepGain(-1, 1)).toBe(0)
  })
})

describe('volumePercent', () => {
  it('shows 0–100', () => {
    expect(volumePercent(0)).toBe(0)
    expect(volumePercent(0.6)).toBe(60)
    expect(volumePercent(1)).toBe(100)
    expect(volumePercent(1.4)).toBe(100)
  })
})
