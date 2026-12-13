// @vitest-environment jsdom
/*  [launch 3.2] นับก้าวด้วยเซนเซอร์ (DeviceMotion) ต้องไม่ถูกเสนอบนเว็บเบราว์เซอร์ */
import { afterEach, describe, expect, it } from 'vitest'
import { canUseSensorSteps } from '../stepTracking'

const w = window as unknown as Record<string, unknown>

afterEach(() => {
  delete w.DeviceMotionEvent
})

describe('canUseSensorSteps', () => {
  it('web browser (not native) → hidden even when DeviceMotion exists', () => {
    w.DeviceMotionEvent = function DeviceMotionEvent() {}
    expect(canUseSensorSteps(false)).toBe(false)
  })

  it('native app with DeviceMotion → allowed', () => {
    w.DeviceMotionEvent = function DeviceMotionEvent() {}
    expect(canUseSensorSteps(true)).toBe(true)
  })

  it('native app without DeviceMotion → not allowed', () => {
    expect(canUseSensorSteps(true)).toBe(false)
  })
})
