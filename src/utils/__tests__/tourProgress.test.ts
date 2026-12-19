// @vitest-environment jsdom
/*  [launch-run-3 งาน B] ทัวร์ต้องจำแยกตาม userId และไม่ขึ้นซ้ำบนเครื่องใหม่สำหรับบัญชีที่ใช้งานมาแล้ว
    · บัญชีทดสอบ (เดโม) ยังเห็นทัวร์เสมอ · ปุ่ม "ดูวิธีใช้งานอีกครั้ง" ต้องเล่นใหม่ได้แม้บัญชีเข้าข่าย */
import { beforeEach, describe, expect, it } from 'vitest'
import { accountHasSeenTours, hasSeenTour, markTourSeen, resetTours } from '../tourProgress'
import { endTesterSession, startTesterSession } from '../testerSession'

const NEW_ACCOUNT = { exp: 0, level: 1, streak: 0, createdAt: new Date().toISOString() }
const USED_ACCOUNT = { exp: 40, level: 1, streak: 0, createdAt: new Date().toISOString() }
const OLD_ACCOUNT = { exp: 0, level: 1, streak: 0, createdAt: new Date(Date.now() - 3 * 86_400_000).toISOString() }

describe('tourProgress', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); endTesterSession() })

  it('remembers per user id (same browser, another account still sees the tour)', () => {
    markTourSeen('u1', 'home')
    expect(hasSeenTour('u1', 'home', NEW_ACCOUNT)).toBe(true)
    expect(hasSeenTour('u1', 'shop', NEW_ACCOUNT)).toBe(false)
    expect(hasSeenTour('u2', 'home', NEW_ACCOUNT)).toBe(false)
  })

  it('new device: a brand-new account still gets the tour', () => {
    expect(hasSeenTour('u1', 'home', NEW_ACCOUNT)).toBe(false)
  })

  it('new device: an account with progress or older than 24h does not get the tour again', () => {
    expect(hasSeenTour('u1', 'home', USED_ACCOUNT)).toBe(true)
    expect(hasSeenTour('u1', 'home', OLD_ACCOUNT)).toBe(true)
    expect(hasSeenTour('u1', 'home', { ...NEW_ACCOUNT, streak: 1 })).toBe(true)
  })

  it('uses tourCompletedAt from the backend when present (feature detect)', () => {
    expect(accountHasSeenTours({ ...NEW_ACCOUNT, tourCompletedAt: '2026-12-01T00:00:00.000Z' })).toBe(true)
    expect(accountHasSeenTours({ ...NEW_ACCOUNT, tourCompletedAt: null })).toBe(false)
  })

  it('local record wins over the account rule once this device has one', () => {
    markTourSeen('u1', 'home')
    expect(hasSeenTour('u1', 'shop', USED_ACCOUNT)).toBe(false)
  })

  it('replay from settings brings tours back even for a returning account', () => {
    expect(hasSeenTour('u1', 'home', USED_ACCOUNT)).toBe(true)
    resetTours('u1')
    expect(hasSeenTour('u1', 'home', USED_ACCOUNT)).toBe(false)
  })

  it('demo (tester) session always shows tours', () => {
    startTesterSession()
    expect(hasSeenTour('acct-tester', 'home', USED_ACCOUNT)).toBe(false)
    endTesterSession()
  })
})
