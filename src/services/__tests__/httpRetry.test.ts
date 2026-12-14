// @vitest-environment jsdom
/*============================================================================*\
  httpRetry.test.ts — [3.1] เซิร์ฟเวอร์ตื่นช้า/ล้ม: http.ts ลองใหม่อัตโนมัติ 3 ครั้ง (หน่วงเพิ่มขึ้น)
  เฉพาะกรณีที่ปลอดภัย และแจ้งสถานะให้ ServerWakeBanner (serverWake store)
\*============================================================================*/
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let statuses: number[] = []
let calls = 0

beforeEach(() => {
  vi.resetModules()
  calls = 0
  vi.stubGlobal('fetch', vi.fn(async () => {
    const status = statuses[Math.min(calls, statuses.length - 1)]
    calls += 1
    if (status === 0) throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(status < 400 ? { ok: true } : { error: { code: 'X' } }), { status })
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function load() {
  const http = await import('../http')
  const { serverWake } = await import('../serverWake')
  return { ...http, serverWake }
}

describe('http retry + server wake state', () => {
  it('GET: 503 → 503 → 200 succeeds after retrying, and the banner goes back to idle', async () => {
    statuses = [503, 503, 200]
    const { http, serverWake } = await load()
    const seen: string[] = []
    serverWake.subscribe(() => seen.push(serverWake.getStatus()))
    await expect(http.get('/x')).resolves.toEqual({ ok: true })
    expect(calls).toBe(3)
    expect(seen).toContain('waking')
    expect(serverWake.getStatus()).toBe('idle')
  })

  it('GET: network down every time → 4 attempts (1 + 3 retries) then failed + friendly error', async () => {
    statuses = [0]
    const { http, serverWake, ApiError } = await load()
    const error = await http.get('/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as InstanceType<typeof ApiError>).userMessage).toMatch(/เชื่อมต่อ/)
    expect(calls).toBe(4)
    expect(serverWake.getStatus()).toBe('failed')
  })

  it('POST is NOT retried on a network error (it may have reached the server: no double purchase)', async () => {
    statuses = [0]
    const { http } = await load()
    await http.post('/shop/x/purchase').catch(() => undefined)
    expect(calls).toBe(1)
  })

  it('POST IS retried on 502/503 (gateway answered: request never processed)', async () => {
    statuses = [502, 200]
    const { http } = await load()
    await expect(http.post('/auth/login', { username: 'a', password: 'b' })).resolves.toEqual({ ok: true })
    expect(calls).toBe(2)
  })

  it('does not retry 4xx / 500', async () => {
    for (const s of [400, 401, 404, 409, 500]) {
      vi.resetModules()
      calls = 0
      statuses = [s]
      const { http } = await load()
      await http.get('/x').catch(() => undefined)
      expect(calls).toBe(1)
    }
  })

  it('backoff delays grow and there are exactly 3 of them', async () => {
    const { RETRY_DELAYS_MS } = await load()
    expect(RETRY_DELAYS_MS).toHaveLength(3)
    expect(RETRY_DELAYS_MS[0]).toBeLessThan(RETRY_DELAYS_MS[1])
    expect(RETRY_DELAYS_MS[1]).toBeLessThan(RETRY_DELAYS_MS[2])
  })

  it('isRetryable policy', async () => {
    const { isRetryable } = await load()
    expect(isRetryable('GET', 0)).toBe(true)
    expect(isRetryable('GET', 408)).toBe(true)
    expect(isRetryable('GET', 504)).toBe(true)
    expect(isRetryable('POST', 0)).toBe(false)
    expect(isRetryable('POST', 408)).toBe(false)
    expect(isRetryable('PATCH', 503)).toBe(true)
    expect(isRetryable('DELETE', 500)).toBe(false)
  })
})
