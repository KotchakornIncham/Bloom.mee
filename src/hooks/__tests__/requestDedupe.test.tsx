// @vitest-environment jsdom
/*  [launch-run-2 งาน C] ลดคำขอซ้ำ:
    1) GET /users/me ที่ถูกเรียกพร้อมกันหลายจุด (query me + getCachedMe) ต้องออกไปแค่คำขอเดียว
    2) GET /activity/recent poll ทุก 30 วิ และห่างเป็น 60 วิเมื่อไม่มีข่าวใหม่ติดกัน 4 รอบ */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_API_MODE', 'live')
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.localStorage.setItem('bloom:auth-token', 'token-a')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('GET /users/me de-duplication', () => {
  it('concurrent getMe/getCachedMe calls share one request, then the cache serves later calls', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ id: 'u1', username: 'alice', email: 'a@x.com' }))
    vi.stubGlobal('fetch', fetchMock)
    const user = await import('../../services/api/user.api')
    const [a, b, c] = await Promise.all([user.getMe(), user.getCachedMe(), user.getCachedMe()])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(a.id).toBe('u1')
    expect(b.id).toBe('u1')
    expect(c.id).toBe('u1')
    await user.getCachedMe()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // query `me` ตั้งใจดึงใหม่ได้ (refetch) — ไม่ซ้อนกันแต่ไม่ถูกแคชกลืน
    await user.getMe()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('a different token never reuses the in-flight request of the previous account', async () => {
    let resolveFirst: (r: Response) => void = () => {}
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>((r) => { resolveFirst = r }))
      .mockImplementationOnce(async () => jsonResponse({ id: 'u2', username: 'bob' }))
    vi.stubGlobal('fetch', fetchMock)
    const user = await import('../../services/api/user.api')
    const first = user.getMe()
    window.localStorage.setItem('bloom:auth-token', 'token-b')
    const second = await user.getMe()
    expect(second.id).toBe('u2')
    resolveFirst(jsonResponse({ id: 'u1', username: 'alice' }))
    await first
    expect((await user.getCachedMe()).id).toBe('u2') // คำตอบของบัญชีเก่าไม่เขียนทับแคชบัญชีใหม่
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('progress feed polling', () => {
  it('polls every 30s and backs off to 60s after 4 empty polls', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(async () => jsonResponse([]))
    vi.stubGlobal('fetch', fetchMock)
    const { useProgressFeed, PROGRESS_FEED_POLL_MS, PROGRESS_FEED_IDLE_POLL_MS } = await import('../useProgressFeed')
    expect(PROGRESS_FEED_POLL_MS).toBe(30_000)
    expect(PROGRESS_FEED_IDLE_POLL_MS).toBe(60_000)
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    renderHook(() => useProgressFeed(true, 'me'), { wrapper })

    const recentCalls = () => (fetchMock.mock.calls as unknown[][]).filter((c) => String(c[0]).includes('/activity/recent')).length
    await vi.advanceTimersByTimeAsync(0)
    expect(recentCalls()).toBe(1) // ทันทีที่เปิด
    await vi.advanceTimersByTimeAsync(3 * 30_000)
    expect(recentCalls()).toBe(4) // 4 รอบว่างติดกัน → ห่างขึ้น
    await vi.advanceTimersByTimeAsync(30_000)
    expect(recentCalls()).toBe(4)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(recentCalls()).toBe(5)
    // 2 นาทีเต็มตั้งแต่เปิด: เดิม (ทุก 15 วิ) = 9 คำขอ
    expect(recentCalls()).toBeLessThanOrEqual(5)
  })
})
