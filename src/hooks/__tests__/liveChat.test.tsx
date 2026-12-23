// @vitest-environment jsdom
/*  [launch-run-4 H4] แชทเรียลไทม์ด้วย polling
    - poller: ช่วงปกติ / ถอยเวลาเมื่อ 429/5xx / หยุดเมื่อแท็บซ่อน / เริ่มทันทีเมื่อกลับมา / ไม่ยิงซ้อน
    - mergeMessages: ไม่ซ้ำ id ไม่สลับลำดับ แทนข้อความ optimistic ด้วยของจริง
    - useLiveThread: เปิดห้องแล้วดึงข้อความ, polling ใช้ ?after=<id ล่าสุด>, ส่งแล้วขึ้นทันทีแล้วจับคู่ของจริง */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { ApiError } from '../../services/http'
import { startPoller } from '../../utils/poller'
import { decodePostShare, encodePostShare, type ServerMessage } from '../../services/api/message.api'

const fetchThread = vi.fn()
const postMessage = vi.fn()
vi.mock('../../services/api/message.api', async (orig) => {
  const real = await orig<typeof import('../../services/api/message.api')>()
  return { ...real, fetchThread: (...a: unknown[]) => fetchThread(...a), postMessage: (...a: unknown[]) => postMessage(...a) }
})

import { mergeMessages, isUnread, useLiveThread, THREAD_POLL_MS, type LiveChatMessage } from '../useLiveChat'

const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') })
  document.dispatchEvent(new Event('visibilitychange'))
}
const flush = async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve() }

describe('startPoller', () => {
  beforeEach(() => { vi.useFakeTimers(); setHidden(false) })
  afterEach(() => { vi.useRealTimers(); setHidden(false) })

  it('runs at once, then every intervalMs', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    const p = startPoller({ run, intervalMs: 4000 })
    await flush()
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4000)
    expect(run).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(4000)
    expect(run).toHaveBeenCalledTimes(3)
    p.stop()
    await vi.advanceTimersByTimeAsync(20000)
    expect(run).toHaveBeenCalledTimes(3)
  })

  it('backs off exponentially on 429/5xx and resets after a success', async () => {
    const run = vi.fn()
      .mockRejectedValueOnce(new ApiError(429, 'x'))
      .mockRejectedValueOnce(new ApiError(503, 'x'))
      .mockResolvedValue(undefined)
    const p = startPoller({ run, intervalMs: 4000, maxBackoffMs: 60000 })
    await flush()
    expect(p.currentDelay()).toBe(8000)
    await vi.advanceTimersByTimeAsync(8000)
    expect(p.currentDelay()).toBe(16000)
    await vi.advanceTimersByTimeAsync(16000)
    expect(run).toHaveBeenCalledTimes(3)
    expect(p.currentDelay()).toBe(4000)
    p.stop()
  })

  it('does not back off on a 403', async () => {
    const run = vi.fn().mockRejectedValue(new ApiError(403, 'x'))
    const p = startPoller({ run, intervalMs: 4000 })
    await flush()
    expect(p.currentDelay()).toBe(4000)
    p.stop()
  })

  it('pauses while the tab is hidden and fetches at once when it comes back', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    const p = startPoller({ run, intervalMs: 4000 })
    await flush()
    setHidden(true)
    await vi.advanceTimersByTimeAsync(60000)
    expect(run).toHaveBeenCalledTimes(1)
    setHidden(false)
    await flush()
    expect(run).toHaveBeenCalledTimes(2)
    p.stop()
  })

  it('never overlaps a slow request', async () => {
    let release: () => void = () => {}
    const run = vi.fn(() => new Promise<void>((r) => { release = r }))
    const p = startPoller({ run, intervalMs: 1000 })
    await flush()
    await vi.advanceTimersByTimeAsync(10000)
    p.now()
    expect(run).toHaveBeenCalledTimes(1)
    release()
    await flush()
    await vi.advanceTimersByTimeAsync(1000)
    expect(run).toHaveBeenCalledTimes(2)
    p.stop()
  })
})

describe('poller quiet backoff (launch-run-11)', () => {
  beforeEach(() => { vi.useFakeTimers(); setHidden(false) })
  afterEach(() => { vi.useRealTimers(); setHidden(false) })

  it('stretches the interval after N quiet polls and snaps back on news or now()', async () => {
    let news = false
    const run = vi.fn(async () => { const n = news; news = false; return n })
    const p = startPoller({ run, intervalMs: 3000, quietSteps: [[3, 5000]] })
    await flush()
    await vi.advanceTimersByTimeAsync(3000 * 2)
    expect(run).toHaveBeenCalledTimes(3)
    expect(p.currentDelay()).toBe(5000)
    news = true
    await vi.advanceTimersByTimeAsync(5000)
    expect(p.currentDelay()).toBe(3000)
    for (let i = 0; i < 3; i += 1) await vi.advanceTimersByTimeAsync(3000)
    expect(p.currentDelay()).toBe(5000)
    p.now()
    await flush()
    expect(p.currentDelay()).toBe(3000)
    p.stop()
  })

  it('a run that returns nothing (old callers) never counts as quiet', async () => {
    const run = vi.fn().mockResolvedValue(undefined)
    const p = startPoller({ run, intervalMs: 3000, quietSteps: [[1, 9000]] })
    await flush()
    await vi.advanceTimersByTimeAsync(9000)
    expect(p.currentDelay()).toBe(3000)
    p.stop()
  })

  it('chat list delay: failures back off, quiet stretches 20 → 40 → 60 s', async () => {
    const { listPollDelay, THREAD_QUIET_STEPS } = await import('../useLiveChat')
    expect(listPollDelay(0, 0)).toBe(20000)
    expect(listPollDelay(0, 3)).toBe(40000)
    expect(listPollDelay(0, 9)).toBe(60000)
    expect(listPollDelay(2, 9)).toBe(80000)
    expect(listPollDelay(5, 0)).toBe(120000)
    // ห้องแชทเงียบสุดยังไม่เกิน 6 วิ (เกณฑ์ "เห็นข้อความภายใน 6 วิ")
    expect(Math.max(...THREAD_QUIET_STEPS.map(([, ms]) => ms))).toBeLessThanOrEqual(6000)
  })
})

describe('mergeMessages / isUnread / post share encoding', () => {
  const m = (id: string, at: string, extra: Partial<LiveChatMessage> = {}): LiveChatMessage => ({ id, from: 'x', text: id, createdAt: at, ...extra })

  it('dedupes by id and keeps time order', () => {
    const a = [m('1', '2026-01-01T00:00:01Z'), m('2', '2026-01-01T00:00:02Z')]
    const out = mergeMessages(a, [m('2', '2026-01-01T00:00:02Z'), m('3', '2026-01-01T00:00:03Z'), m('0', '2026-01-01T00:00:00Z')])
    expect(out.map((x) => x.id)).toEqual(['0', '1', '2', '3'])
    expect(mergeMessages(a, [m('1', '2026-01-01T00:00:01Z')])).toBe(a) // nothing new = same array (no re-render)
  })

  it('isUnread: last message from the friend, newer than last opened', () => {
    const row = { friend: { id: 'f', username: 'f', avatarUrl: null }, lastMessage: { id: 'm', content: 'hi', senderId: 'f', receiverId: 'me', createdAt: '2026-01-02T00:00:00.000Z' } }
    expect(isUnread(row, {})).toBe(true)
    expect(isUnread(row, { f: '2026-01-02T00:00:00.000Z' })).toBe(false)
    expect(isUnread({ ...row, lastMessage: { ...row.lastMessage, senderId: 'me' } }, {})).toBe(false)
  })

  it('post shares round-trip and plain text is not mistaken for one', () => {
    expect(decodePostShare(encodePostShare('abc-123'))).toBe('abc-123')
    expect(decodePostShare('look at [[post:abc]] this')).toBeNull()
  })
})

describe('useLiveThread', () => {
  const sm = (id: string, at: string, senderId = 'friend', content = id): ServerMessage => ({ id, content, senderId, receiverId: senderId === 'me' ? 'friend' : 'me', createdAt: at })
  beforeEach(() => { vi.useFakeTimers(); setHidden(false); fetchThread.mockReset(); postMessage.mockReset() })
  afterEach(() => vi.useRealTimers())

  it('loads the thread, then polls with ?after=<last id> and appends new messages', async () => {
    fetchThread.mockResolvedValueOnce([sm('a', '2026-01-01T00:00:01.000Z')]).mockResolvedValueOnce([sm('b', '2026-01-01T00:00:05.000Z')]).mockResolvedValue([])
    const { result, unmount } = renderHook(() => useLiveThread('me', 'friend', true))
    await act(flush)
    expect(fetchThread).toHaveBeenNthCalledWith(1, 'friend', undefined)
    expect(result.current.messages.map((x) => x.id)).toEqual(['a'])
    await act(async () => { await vi.advanceTimersByTimeAsync(THREAD_POLL_MS) })
    expect(fetchThread).toHaveBeenNthCalledWith(2, 'friend', 'a')
    expect(result.current.messages.map((x) => x.id)).toEqual(['a', 'b'])
    unmount()
  })

  it('shows a sent message at once (pending), then swaps in the saved one without duplicating it', async () => {
    fetchThread.mockResolvedValueOnce([]).mockResolvedValue([sm('s1', '2026-01-01T00:00:09.000Z', 'me', 'hello')])
    let resolvePost: (v: ServerMessage) => void = () => {}
    postMessage.mockImplementation(() => new Promise<ServerMessage>((r) => { resolvePost = r }))
    const { result, unmount } = renderHook(() => useLiveThread('me', 'friend', true))
    await act(flush)
    let sending: Promise<void> = Promise.resolve()
    act(() => { sending = result.current.send({ text: 'hello' }) })
    expect(result.current.messages).toHaveLength(1)
    expect(result.current.messages[0]).toMatchObject({ from: 'me', text: 'hello', pending: true })
    await act(async () => { resolvePost(sm('s1', '2026-01-01T00:00:09.000Z', 'me', 'hello')); await sending; await flush() })
    await act(async () => { await vi.advanceTimersByTimeAsync(THREAD_POLL_MS) })
    expect(result.current.messages.map((x) => [x.id, x.pending ?? false])).toEqual([['s1', false]])
    unmount()
  })

  it('marks a message as failed when sending fails', async () => {
    fetchThread.mockResolvedValue([])
    postMessage.mockRejectedValue(new ApiError(403, 'no'))
    const { result, unmount } = renderHook(() => useLiveThread('me', 'friend', true))
    await act(flush)
    await act(async () => { await result.current.send({ text: 'x' }).catch(() => {}) })
    expect(result.current.messages[0]).toMatchObject({ failed: true, pending: false })
    unmount()
  })

  it('does nothing when disabled (mock mode)', async () => {
    renderHook(() => useLiveThread('me', 'friend', false))
    await act(flush)
    expect(fetchThread).not.toHaveBeenCalled()
  })
})
