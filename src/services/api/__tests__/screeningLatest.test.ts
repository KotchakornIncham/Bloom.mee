// @vitest-environment jsdom
/*============================================================================*\
  screeningLatest.test.ts — GET /screening/me/latest: ผู้ใช้ที่ยังไม่เคยทำแบบคัดกรอง backend ตอบ 404
  ต้องได้ null (ไม่ใช่ error) ส่วน error อื่นยังต้องโยนต่อ
\*============================================================================*/
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let status = 200
let body: unknown = null

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_API_MODE', 'live')
  vi.stubEnv('VITE_API_BASE_URL', '/api')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
  window.localStorage.setItem('bloom:auth-token', 'tkn')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('getLatestScreening (live)', () => {
  it('404 (ยังไม่เคยทำ) → null', async () => {
    status = 404
    body = { error: { code: 'NOT_FOUND', message: 'No screening found' } }
    const mental = await import('../mental.api')
    await expect(mental.getLatestScreening()).resolves.toBeNull()
  })

  it('200 → คืนผลล่าสุด', async () => {
    status = 200
    body = { id: 's1', riskLevel: 'LOW' }
    const mental = await import('../mental.api')
    await expect(mental.getLatestScreening()).resolves.toMatchObject({ id: 's1' })
  })

  it('500 → ยังโยน error', async () => {
    status = 500
    body = { error: { code: 'INTERNAL', message: 'boom' } }
    const mental = await import('../mental.api')
    await expect(mental.getLatestScreening()).rejects.toBeTruthy()
  })
})

/* [launch-run-2 งาน E] เช็คอินอารมณ์มีวันละ 2 รอบ แต่รดน้ำได้วันละครั้ง — รู้แล้วว่าวันนี้รดแล้วต้องไม่ยิงซ้ำ */
describe('waterTree (live) — ไม่ยิงซ้ำในวันที่รดแล้ว', () => {
  const waterCalls = () => (vi.mocked(fetch).mock.calls as unknown[][]).filter((c) => String(c[0]).includes('/tree/water')).length

  it('รดสำเร็จครั้งแรก → ครั้งที่สองวันเดียวกันไม่ยิง request', async () => {
    status = 200
    body = { tree: {}, user: { id: 'u1', level: 1, exp: 15, coins: 0, streak: 1 }, expGained: 15, leveledUp: false }
    const mental = await import('../mental.api')
    expect(mental.hasWateredToday('u1')).toBe(false)
    await expect(mental.waterTree('u1')).resolves.toMatchObject({ expGained: 15 })
    expect(mental.hasWateredToday('u1')).toBe(true)
    await expect(mental.waterTree('u1')).resolves.toBeNull()
    expect(waterCalls()).toBe(1)
  })

  it('ได้ 409 (รดจากอีกเครื่อง) → จำไว้ ครั้งถัดไปไม่ยิง', async () => {
    status = 409
    body = { error: { code: 'ALREADY_WATERED_TODAY', message: 'Already watered today' } }
    const mental = await import('../mental.api')
    await expect(mental.waterTree('u1')).resolves.toBeNull()
    await expect(mental.waterTree('u1')).resolves.toBeNull()
    expect(waterCalls()).toBe(1)
  })

  it('ผู้ใช้คนอื่นในเครื่องเดียวกันยังรดได้', async () => {
    status = 409
    body = { error: { code: 'ALREADY_WATERED_TODAY', message: 'x' } }
    const mental = await import('../mental.api')
    await mental.waterTree('u1')
    expect(mental.hasWateredToday('u2')).toBe(false)
  })

  it('500 → โยน error และไม่จำว่ารดแล้ว', async () => {
    status = 500
    body = { error: { code: 'INTERNAL', message: 'boom' } }
    const mental = await import('../mental.api')
    await expect(mental.waterTree('u1')).rejects.toBeTruthy()
    expect(mental.hasWateredToday('u1')).toBe(false)
  })
})
