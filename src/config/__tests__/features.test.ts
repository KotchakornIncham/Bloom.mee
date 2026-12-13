/*  [launch 3.3] ลิงก์ลืมรหัสผ่านอยู่หลัง VITE_ENABLE_PASSWORD_RESET (ค่าเริ่มต้นปิด) */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPasswordResetEnabled } from '../features'

afterEach(() => vi.unstubAllEnvs())

describe('isPasswordResetEnabled', () => {
  it('is off by default (unset)', () => {
    expect(isPasswordResetEnabled(undefined)).toBe(false)
  })

  it('is on only for "true" (case/space-insensitive)', () => {
    expect(isPasswordResetEnabled('true')).toBe(true)
    expect(isPasswordResetEnabled(' TRUE ')).toBe(true)
    expect(isPasswordResetEnabled('1')).toBe(false)
    expect(isPasswordResetEnabled('false')).toBe(false)
    expect(isPasswordResetEnabled('')).toBe(false)
  })

  it('reads VITE_ENABLE_PASSWORD_RESET by default', () => {
    vi.stubEnv('VITE_ENABLE_PASSWORD_RESET', 'true')
    expect(isPasswordResetEnabled()).toBe(true)
    vi.stubEnv('VITE_ENABLE_PASSWORD_RESET', '')
    expect(isPasswordResetEnabled()).toBe(false)
  })
})
